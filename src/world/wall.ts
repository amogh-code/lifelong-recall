import { DUST_F, DUST_V, QUAD, ROCK, STONE_F, STONE_V, WALL } from "./shaders";
import { REACH, type V } from "./spiral";
import { rng } from "./pen";

export interface StoneLook { x: number; y: number; r: number; turn: number; art: number; seed: number; lift: number; alpha: number; glow: number; show: number }
interface Speck { x: number; y: number; vx: number; vy: number; life: number; age: number; size: number; hot: boolean; still: boolean }
type Src = HTMLCanvasElement;

/** Everything drawn with light: rock, carvings, lantern, stones, dust. One pass for the wall, two small ones on top. */
export class Wall {
  gl: WebGL2RenderingContext;
  cam = { x: 0, y: 0, z: 1.5 };
  lamp = { x: 0, y: 0, z: 0.34, pow: 0, flame: 1, color: [1, 0.7, 0.4] as [number, number, number], far: 1 };
  moon = 0; floor = 1e5; /** How much of the buried carving shows through the dust. */ hint = 0; glow: [number, number, number] = [1.0, 0.52, 0.13]; active = -1; walked = 0; time = 0;
  title = { x: 0, y: 0, size: 1, on: 0 }; niche = { x: 0, y: 0, on: 0 };
  /** Four numbers per carving: how much is carved, steady glow, flash, unused. */
  state = new Float32Array(64 * 4);
  specks: Speck[] = []; stones: StoneLook[] = [];
  scale = 1; slow = 0;
  private p: Record<string, { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null }> = {};
  private t: Record<string, WebGLTexture> = {}; private vao: WebGLVertexArrayObject; private sVao: WebGLVertexArrayObject; private dVao: WebGLVertexArrayObject; private sBuf: WebGLBuffer; private dBuf: WebGLBuffer;
  private sData = new Float32Array(16 * 10); private dData = new Float32Array(1600 * 7); private r = rng(7);

  constructor(public canvas: HTMLCanvasElement, public artSize: number) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" }); if (!gl) throw new Error("no webgl2"); this.gl = gl;
    this.p.rock = this.program(QUAD, ROCK); this.p.wall = this.program(QUAD, WALL); this.p.stone = this.program(STONE_V, STONE_F); this.p.dust = this.program(DUST_V, DUST_F);
    this.vao = gl.createVertexArray()!; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    // rock, baked once
    const S = 1024; this.t.rock = this.tex(gl.TEXTURE_2D, gl.REPEAT, true); gl.texStorage2D(gl.TEXTURE_2D, 11, gl.RGBA8, S, S);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.t.rock, 0);
    gl.viewport(0, 0, S, S); gl.useProgram(this.p.rock.p); gl.uniform1f(this.p.rock.u("uSize"), S); gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.bindTexture(gl.TEXTURE_2D, this.t.rock); gl.generateMipmap(gl.TEXTURE_2D);
    this.t.art = this.tex(gl.TEXTURE_2D_ARRAY, gl.CLAMP_TO_EDGE, true); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(artSize) + 1, gl.RGBA8, artSize, artSize, 49);
    this.t.title = this.tex(gl.TEXTURE_2D, gl.CLAMP_TO_EDGE, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.generateMipmap(gl.TEXTURE_2D);
    this.t.path = this.tex(gl.TEXTURE_2D, gl.CLAMP_TO_EDGE, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.generateMipmap(gl.TEXTURE_2D);
    this.t.mask = this.tex(gl.TEXTURE_2D, gl.CLAMP_TO_EDGE, false); this.setMask(new Uint8Array(1), 1);
    this.t.state = this.tex(gl.TEXTURE_2D, gl.CLAMP_TO_EDGE, false, true); this.t.cells = this.tex(gl.TEXTURE_2D, gl.CLAMP_TO_EDGE, false, true); this.setCells([]);
    this.sBuf = gl.createBuffer()!; this.sVao = gl.createVertexArray()!; gl.bindVertexArray(this.sVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.sBuf); gl.bufferData(gl.ARRAY_BUFFER, this.sData.byteLength, gl.DYNAMIC_DRAW);
    [[0, 4, 0], [1, 4, 16], [2, 2, 32]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o); gl.vertexAttribDivisor(i, 1); });
    this.dBuf = gl.createBuffer()!; this.dVao = gl.createVertexArray()!; gl.bindVertexArray(this.dVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.dBuf); gl.bufferData(gl.ARRAY_BUFFER, this.dData.byteLength, gl.DYNAMIC_DRAW);
    [[0, 4, 0], [1, 3, 16]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, o); }); gl.bindVertexArray(null);
  }
  private program(v: string, f: string) {
    const gl = this.gl, p = gl.createProgram()!; for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const h = gl.createShader(t)!; gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h) ?? "shader"); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? "link"); const c = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (n: string) => { if (!c.has(n)) c.set(n, gl.getUniformLocation(p, n)); return c.get(n)!; } };
  }
  private tex(kind: number, wrap: number, mips: boolean, nearest = false) {
    const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(kind, t); gl.texParameteri(kind, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(kind, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, nearest ? gl.NEAREST : gl.LINEAR); gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, nearest ? gl.NEAREST : mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); return t;
  }
  /** Put one carving on the wall, with its smaller copies. */
  setArt(i: number, c: Src) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.t.art); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, c.width, c.width, 1, gl.RGBA, gl.UNSIGNED_BYTE, c);
    let from = c, n = c.width, level = 1; while (n > 1) { n >>= 1; const d = document.createElement("canvas"); d.width = d.height = n; const g = d.getContext("2d")!; g.imageSmoothingQuality = "high"; g.drawImage(from, 0, 0, n, n); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, level++, 0, 0, i, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); from = d; }
  }
  private whole(t: WebGLTexture, c: Src) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); }
  setTitle(c: Src) { this.whole(this.t.title, c); }
  setPath(c: Src) { this.whole(this.t.path, c); }
  setMask(m: Uint8Array, n: number) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.t.mask); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, m); }
  setCells(cells: V[]) { const gl = this.gl, n = REACH * 2 + 1, d = new Int16Array(n * n).fill(-1); cells.forEach((c, i) => { d[(c.y + REACH) * n + c.x + REACH] = i; }); gl.bindTexture(gl.TEXTURE_2D, this.t.cells); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16I, n, n, 0, gl.RED_INTEGER, gl.SHORT, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); }

  speck(x: number, y: number, n: number, o: { spread?: number; speed?: number; hot?: boolean; still?: boolean; size?: number; life?: number; vx?: number; vy?: number } = {}) {
    const R = this.r; for (let i = 0; i < n && this.specks.length < 1500; i++) { const a = R() * 6.283, s = (o.speed ?? 0.2) * R(), d = (o.spread ?? 0.03) * Math.sqrt(R()), b = R() * 6.283; this.specks.push({ x: x + d * Math.cos(b), y: y + d * Math.sin(b), vx: Math.cos(a) * s + (o.vx ?? 0), vy: Math.sin(a) * s + (o.vy ?? 0), life: (o.life ?? 1.1) * (0.5 + R()), age: 0, size: (o.size ?? 0.007) * (0.4 + 1.2 * R()), hot: !!o.hot, still: !!o.still }); }
  }
  resize(w: number, h: number, dpr: number) { const s = Math.min(dpr, 1.6) * this.scale, W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s)); if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; } }

  draw(dt: number) {
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height, l = this.lamp; this.time += dt;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.t.state); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 64, 1, 0, gl.RGBA, gl.FLOAT, this.state);
    const w = this.p.wall; gl.useProgram(w.p);
    ([["uState", "state"], ["uRock", "rock"], ["uPath", "path"], ["uMask", "mask"], ["uTitle", "title"], ["uCells", "cells"]] as const).forEach(([u, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.t[t]); gl.uniform1i(w.u(u), i); });
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.t.art); gl.uniform1i(w.u("uArt"), 6);
    gl.uniform2f(w.u("uRes"), W, H); gl.uniform3f(w.u("uCam"), this.cam.x, this.cam.y, this.cam.z); gl.uniform3f(w.u("uLamp"), l.x, l.y, l.z * Math.sqrt(l.far)); gl.uniform3fv(w.u("uLampCol"), l.color);
    gl.uniform1f(w.u("uPow"), l.pow); gl.uniform1f(w.u("uFar"), l.far); gl.uniform1f(w.u("uFlame"), l.flame * Math.min(1, l.pow)); gl.uniform1f(w.u("uTime"), this.time); gl.uniform1f(w.u("uMoon"), this.moon); gl.uniform1f(w.u("uArtSize"), this.artSize); gl.uniform1f(w.u("uWalked"), this.walked);
    gl.uniform1i(w.u("uActive"), this.active); gl.uniform4f(w.u("uTitleBox"), this.title.x, this.title.y, this.title.size, this.title.on); gl.uniform3fv(w.u("uGlow"), this.glow); gl.uniform3f(w.u("uNiche"), this.niche.x, this.niche.y, this.niche.on);
    gl.uniform1f(w.u("uFloor"), this.floor); gl.uniform1f(w.u("uHint"), this.hint); gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const n = Math.min(16, this.stones.length); if (n) {
      this.stones.slice(0, n).forEach((s, i) => this.sData.set([s.x, s.y, s.r, s.turn, s.art, s.seed, s.lift, s.alpha, s.glow, s.show], i * 10));
      const q = this.p.stone; gl.useProgram(q.p); gl.uniform1i(q.u("uArt"), 6); gl.uniform1i(q.u("uRock"), 1); gl.uniform2f(q.u("uRes"), W, H); gl.uniform3f(q.u("uCam"), this.cam.x, this.cam.y, this.cam.z); gl.uniform3f(q.u("uLamp"), l.x, l.y, l.z + 0.12); gl.uniform3fv(q.u("uLampCol"), l.color); gl.uniform3fv(q.u("uGlow"), this.glow); gl.uniform1f(q.u("uPow"), l.pow); gl.uniform1f(q.u("uMoon"), this.moon); gl.uniform1f(q.u("uFar"), l.far);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.sBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.sData, 0, n * 10); gl.bindVertexArray(this.sVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    }
    let m = 0; this.specks = this.specks.filter((s) => { s.age += dt; if (s.age > s.life) return false; if (!s.still) { s.vy += (s.hot ? 0.9 : 0.75) * dt; s.vx *= 1 - 1.4 * dt; s.vy *= 1 - 1.1 * dt; } s.x += s.vx * dt; s.y += s.vy * dt; const u = s.age / s.life, a = Math.min(1, u * 8) * (1 - u) ** (s.hot ? 0.7 : 1.2); this.dData.set(s.hot ? [s.x, s.y, s.size, a, 1.5, 0.7, 0.25] : [s.x, s.y, s.size, a * (s.still ? 0.5 : 0.8), 0.82, 0.62, 0.45], m++ * 7); return true; });
    if (m) { const d = this.p.dust; gl.useProgram(d.p); gl.uniform2f(d.u("uRes"), W, H); gl.uniform3f(d.u("uCam"), this.cam.x, this.cam.y, this.cam.z); gl.uniform3f(d.u("uLamp"), l.x, l.y, l.z); gl.uniform1f(d.u("uPow"), l.pow + this.moon * 0.15); gl.uniform1f(d.u("uFar"), l.far); gl.bindBuffer(gl.ARRAY_BUFFER, this.dBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.dData, 0, m * 7); gl.bindVertexArray(this.dVao); gl.drawArrays(gl.POINTS, 0, m); }
    gl.bindVertexArray(null);
  }
}
