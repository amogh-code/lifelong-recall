export const QUAD = `#version 300 es
void main(){ vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 0., 1.); }`;

/** Baked once: a tile of sandstone. rg = slope, b = height, a = how dark the desert varnish is. */
export const ROCK = `#version 300 es
precision highp float; out vec4 o; uniform float uSize;
vec2 h2(vec2 p, float n){ p = mod(p, n); vec3 a = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973)); a += dot(a, a.yzx + 33.33); return fract((a.xx + a.yz) * a.zy); }
float gn(vec2 p, float n){ vec2 i = floor(p), f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.);
  #define G(a) dot(h2(i + a, n) * 2. - 1., f - a)
  return mix(mix(G(vec2(0,0)), G(vec2(1,0)), u.x), mix(G(vec2(0,1)), G(vec2(1,1)), u.x), u.y); }
float fbm(vec2 p, float n){ float s = 0., a = .5; for(int i = 0; i < 6; i++){ s += a * gn(p, n); p *= 2.; n *= 2.; a *= .52; } return s; }
float crack(vec2 p, float n){ vec2 i = floor(p), f = fract(p); float a = 9., b = 9.;
  for(int y = -1; y < 2; y++) for(int x = -1; x < 2; x++){ vec2 g = vec2(x, y), r = g + h2(i + g, n) - f; float d = dot(r, r); if(d < a){ b = a; a = d; } else b = min(b, d); }
  return sqrt(b) - sqrt(a); }
float height(vec2 u){ vec2 w = vec2(fbm(u * 4. + 3., 4.), fbm(u * 4. + 11., 4.));
  float h = fbm(u * 3. + w * .5, 3.) * 1.1 + fbm(u * 14., 14.) * .28 + gn(u * 96., 96.) * .05;
  h += .10 * smoothstep(.1, .5, gn(vec2(u.x * 2., u.y * 9.) + w, 18.));                          // bedding layers
  h -= .34 * (1. - smoothstep(0., .045, crack(u * 3. + w * 1.1, 3.))) * smoothstep(-.12, .22, w.x);
  h -= .22 * smoothstep(.34, .6, gn(u * 34., 34.));                                             // pits
  return h; }
void main(){ vec2 u = gl_FragCoord.xy / uSize; float e = 1.2 / uSize, h = height(u);
  vec2 g = vec2(height(u + vec2(e, 0.)) - h, height(u + vec2(0., e)) - h) / e;
  o = vec4(clamp(g * .022 + .5, 0., 1.), clamp(h * .5 + .5, 0., 1.), clamp(.5 + 1.1 * fbm(u * 5. + 7., 5.) + .4 * fbm(u * 21., 21.), 0., 1.)); }`;

export const WALL = `#version 300 es
precision highp float; precision highp sampler2DArray; out vec4 o;
uniform vec2 uRes; uniform vec3 uCam; uniform vec3 uLamp; uniform vec3 uLampCol; uniform float uPow, uTime, uMoon, uArtSize, uWalked, uFlame, uFar;
uniform sampler2D uRock, uPath, uState, uMask, uTitle; uniform sampler2DArray uArt; uniform highp isampler2D uCells; uniform int uActive; uniform vec4 uTitleBox; uniform vec3 uGlow; uniform vec3 uNiche; uniform float uFloor, uHint;
const float PANEL = .82; const float REACH = 4.;
float hash(vec2 p){ vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
vec3 tone(vec3 c){ return (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); }
void main(){
  vec2 f = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y), p = uCam.xy + (f - .5 * uRes) / uRes.y * uCam.z;
  float px = uCam.z / uRes.y;
  // the rock itself, at two sizes so it never looks tiled
  float rl = log2(max(1., px * 1024. * .42));
  vec4 r1 = textureLod(uRock, p * .42 + .13, rl), r2 = textureLod(uRock, p.yx * 1.37 + .4, rl + 1.7);
  vec2 slope = (r1.xy - .5) * 1.25 + (r2.yx - .5) * .75; float bump = r1.z + .3 * r2.z, stain = clamp(r1.a * .65 + r2.a * .35, 0., 1.);
  vec2 peck = ((r2.yx - .5) * .5 + (textureLod(uRock, p * 4.3, max(0., rl + 3.3)).xy - .5)) * .016;         // chipped by hand, so no edge is clean
  // which carving is under this pixel
  ivec2 cell = ivec2(floor(p + .5)); vec2 q = p - vec2(cell), uv = q / PANEL + .5; int id = -1;
  if(all(lessThanEqual(abs(cell), ivec2(REACH)))) id = texelFetch(uCells, cell + int(REACH), 0).r;
  float groove = 0., soft = 0., glow = 0., paint = 0., dust = 1.; vec2 gs = vec2(0.); vec4 st = vec4(0.);
  if(id >= 0 && all(greaterThan(uv, vec2(0.))) && all(lessThan(uv, vec2(1.)))){
    st = texelFetch(uState, ivec2(id, 0), 0); float lod = max(0., log2(px * uArtSize / PANEL)), e = max(1.4, exp2(lod)) / uArtSize; vec3 k = vec3(uv + peck, id);
    vec4 a = textureLod(uArt, k, lod); float rub = id == uActive ? texture(uMask, uv).r : 0.;
    float vis = max(rub, smoothstep(0., .05, st.r * 1.06 - a.g) * step(.001, st.r)); if(id == uActive) vis = max(vis, uHint);
    groove = a.r; paint = a.b * vis; vec2 g = vec2(textureLod(uArt, k + vec3(e, 0., 0.), lod).r - a.r, textureLod(uArt, k + vec3(0., e, 0.), lod).r - a.r);
    gs = g * vis * (e < .003 ? 1. : .75); groove *= vis; soft = (textureLod(uArt, k, 4.6).r + .8 * textureLod(uArt, k, 6.).r) * min(vis + .3 * st.r, 1.); vec2 ew = min(uv, 1. - uv); float win = smoothstep(0., .11, min(ew.x, ew.y)); soft *= win; dust = 1. - max(rub, st.r) * smoothstep(0., .2, min(ew.x, ew.y) + (r1.z - .5) * .12);
    glow = st.g;
  }
  if(uTitleBox.w > 0.){ vec2 t = (p - uTitleBox.xy) / uTitleBox.z + .5; if(all(greaterThan(t, vec2(0.))) && all(lessThan(t, vec2(1.)))){ t += peck; float l = max(0., log2(px * 1024. / uTitleBox.z)), e = 1.6 / 1024.; float a = textureLod(uTitle, t, l).r; float m = texture(uMask, t - peck).r;
    groove = a * uTitleBox.w; gs = vec2(textureLod(uTitle, t + vec2(e, 0.), l).r - a, textureLod(uTitle, t + vec2(0., e), l).r - a) * uTitleBox.w; soft = (textureLod(uTitle, t, 4.6).r + .6 * textureLod(uTitle, t, 6.).r) * uTitleBox.w; dust = 1. - m * smoothstep(0., .1, min(min(t.x, 1. - t.x), min(t.y, 1. - t.y))); glow = .8 * m; st.b = 0.; paint = 0.; } }
  // the trail pecked between carvings
  vec2 tuv = p / (REACH * 2. + 1.) + .5; float trail = 0.;
  if(id >= 0 || uWalked > 0.){ vec4 t = texture(uPath, tuv); float seen = smoothstep(0., .012, uWalked - t.g); trail = t.r * seen; float te = 1. / 2048.; gs += vec2(texture(uPath, tuv + vec2(te, 0.)).r - t.r, texture(uPath, tuv + vec2(0., te)).r - t.r) * seen; groove = max(groove, trail * .8); }
  float h = bump * .35 - groove * .6; groove *= .72 + .4 * smoothstep(.2, .8, r2.z); vec2 nxy = -slope * 2.1 + gs * 3.4;
  // a socket waiting for its stone
  float sock = 0., rim = 0.; if(uNiche.z > 0.){ vec2 d = p - uNiche.xy + peck * 2.2; float r = length(d), R = .30 + .009 * sin(atan(d.y, d.x) * 3. + 1.); sock = smoothstep(R + .008, R - .02, r) * uNiche.z; rim = smoothstep(.026, 0., abs(r - R)) * uNiche.z; nxy += normalize(d + 1e-4) * rim * -2.6 * smoothstep(R + .03, R - .05, r); h -= sock * .8; }
  vec3 n = normalize(vec3(nxy, 1.));
  vec3 L = vec3(uLamp.xy - p, uLamp.z - h * .06); float d2 = dot(L, L); L *= inversesqrt(d2);
  // short shadow test toward the lamp
  float sh = 1.; if(id >= 0 && st.r + dust < 1.99 || uTitleBox.w > 0.){ vec2 s = L.xy * .011; vec2 su = uv + s / PANEL; float hs = uTitleBox.w > 0. ? textureLod(uTitle, (p + s - uTitleBox.xy) / uTitleBox.z + .5, 0.).r * uTitleBox.w : (all(greaterThan(su, vec2(0.))) && all(lessThan(su, vec2(1.))) ? textureLod(uArt, vec3(su, id), 0.).r : 0.); sh = 1. - .62 * clamp(groove - hs, 0., 1.) * clamp(length(L.xy) * 1.5, 0., 1.); }
  float falloff = uPow / (1. + d2 * 7. / uFar + d2 * d2 * 9. / (uFar * uFar)), nl = max(0., dot(n, L));
  float broad = nl * .8 + .2 * max(0., dot(normalize(vec3(nxy * .4, 1.)), L));
  vec3 varnish = mix(vec3(.115, .066, .045), vec3(.40, .215, .125), smoothstep(.25, .85, stain)); varnish = mix(varnish, vec3(.30, .235, .19), dust * .42 * smoothstep(.2, .9, bump));
  vec3 pale = mix(vec3(.80, .56, .36), vec3(.95, .76, .54), stain); vec3 alb = mix(varnish, vec3(.46, .10, .035) * (.7 + .6 * stain), paint * .78); alb = mix(alb, pale, smoothstep(.08, .62, groove)); alb *= 1. - .75 * sock;
  float ao = 1. - .4 * smoothstep(.55, 1., groove) - .25 * (1. - smoothstep(.2, .5, bump));
  vec3 lampc = uLampCol * falloff; vec3 col = alb * lampc * broad * sh * ao * 3.1;
  vec3 H = normalize(L + vec3(0., 0., 1.)); col += lampc * pow(max(0., dot(n, H)), 26.) * .07 * sh * (1. - groove);
  col += alb * vec3(.10, .14, .26) * uMoon * (.45 + .55 * max(0., dot(n, normalize(vec3(-.4, -.7, .6))))) * ao;
  float pulse = 1. + .05 * sin(uTime * 1.7 + float(id) * 2.1); vec3 gold = uGlow;
  col += gold * glow * pulse * (smoothstep(.12, .8, groove) * (.35 + .75 * r2.z) * 1.1 + soft * .42) + mix(gold, vec3(1.), .5) * st.b * (groove * 2.2 + soft * 1.2);
  col += uGlow * rim * (.22 + .10 * sin(uTime * 2.4)) + gold * trail * .10 * uMoon;
  // the ledge the stones land on
  if(uFloor < 1e4){ float y = p.y - uFloor - (r1.z - .5) * .03; float lip = smoothstep(.0, .012, y) * smoothstep(.06, .012, y); col *= 1. - .82 * smoothstep(.03, .08, y); col += lip * (lampc * .30 + vec3(.035, .045, .075) * uMoon) * (.5 + r2.z); }
  // the flame you carry
  vec2 fp = (p - uLamp.xy) / uCam.z; float fd = length(fp); col += uLampCol * uFlame * (.75 * exp(-fd * fd * 2600.) + .22 * exp(-fd * 34.));
  vec2 v = f / uRes - .5; col *= 1. - .75 * dot(v, v);
  col = tone(col * 1.15); col = pow(col, vec3(1. / 2.2)); col += (hash(gl_FragCoord.xy + fract(uTime) * 91.) - .5) * .022; o = vec4(col, 1.);
}`;

export const STONE_V = `#version 300 es
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aLook; layout(location=2) in vec2 aMore; uniform vec2 uRes; uniform vec3 uCam; out vec2 vQ; out vec2 vW; flat out vec4 vPos, vLook; flat out vec2 vMore;
void main(){ vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vQ = c * 1.7; vec2 w = aPos.xy + vQ * aPos.z; vW = w; vPos = aPos; vLook = aLook; vMore = aMore;
  vec2 s = (w - uCam.xy) / uCam.z * 2.; gl_Position = vec4(s.x * uRes.y / uRes.x, -s.y, 0., 1.); }`;
/** aPos: x, y, radius, turn. aLook: carving, seed, height off the wall, opacity. aMore: glow, how much of the carving shows. */
export const STONE_F = `#version 300 es
precision highp float; precision highp sampler2DArray; in vec2 vQ, vW; flat in vec4 vPos, vLook; flat in vec2 vMore; out vec4 o;
uniform sampler2DArray uArt; uniform sampler2D uRock; uniform vec3 uLamp, uLampCol, uGlow; uniform float uPow, uMoon, uFar;
float edge(vec2 q, float s){ float a = atan(q.y, q.x); return length(q) / (1. + .05 * sin(a * 2. + s) + .035 * sin(a * 3. + s * 2.3) + .018 * sin(a * 7. + s * 5.)); }
void main(){
  float c = cos(vPos.w), s = sin(vPos.w); mat2 R = mat2(c, -s, s, c); vec2 q = R * vQ; float r = edge(q, vLook.y), up = vLook.z;
  vec3 L = vec3(uLamp.xy - vW, uLamp.z); float d2 = dot(L, L); L *= inversesqrt(d2); float fall = uPow / (1. + d2 * 7. / uFar + d2 * d2 * 9. / (uFar * uFar));
  float body = smoothstep(1., .975, r);
  vec2 sq = R * (vQ + L.xy * (.10 + up * .9) - vec2(0., .05)); float shadow = smoothstep(1.12 + up * .4, .8 - up * .3, edge(sq, vLook.y)) * (.72 - .35 * up);
  float dome = pow(clamp(1. - r * r * r, 0., 1.), .5); vec2 nq = q / max(r, .001) * pow(clamp(r, 0., 1.), 3.2) * 1.25; vec2 uv = q * .62 + .5; vec4 rock = texture(uRock, q * .16 + vLook.y); float e = .006;
  vec3 k = vec3(uv, vLook.x); float g = 0.; vec2 gs = vec2(0.); if(r < .95){ g = texture(uArt, k).r; gs = vec2(texture(uArt, k + vec3(e, 0., 0.)).r - g, texture(uArt, k + vec3(0., e, 0.)).r - g); } g *= vMore.y; gs *= vMore.y;
  vec3 n = vec3(nq - (rock.xy - .5) * 1.1 + gs * 2.2, .55 + dome * .5); n.xy = n.xy * R; n = normalize(n); float nl = max(0., dot(n, L));
  vec3 alb = mix(vec3(.30, .20, .145), vec3(.46, .33, .24), rock.a); alb = mix(alb, vec3(.95, .74, .5), smoothstep(.1, .6, g));
  vec3 col = alb * uLampCol * fall * nl * 3.4 + alb * vec3(.2, .26, .42) * uMoon * (.35 + .65 * max(0., dot(n, normalize(vec3(-.4, -.7, .6)))));
  col += uLampCol * fall * pow(max(0., dot(n, normalize(L + vec3(0., 0., 1.)))), 30.) * .16; col += uGlow * vMore.x * (smoothstep(.12, .7, g) * 1.4 + .10 + .25 * smoothstep(.75, 1., r));
  col = (col * (2.51 * col + .03)) / (col * (2.43 * col + .59) + .14); col = pow(col, vec3(1. / 2.2));
  float a = max(body, shadow * (1. - body)); o = vec4(col * body, a) * vLook.w; }`;

export const DUST_V = `#version 300 es
layout(location=0) in vec4 aP; layout(location=1) in vec3 aC; uniform vec2 uRes; uniform vec3 uCam, uLamp; uniform float uPow, uFar; out vec4 vC;
void main(){ vec2 s = (aP.xy - uCam.xy) / uCam.z * 2.; gl_Position = vec4(s.x * uRes.y / uRes.x, -s.y, 0., 1.); vec2 d = aP.xy - uLamp.xy; float d2 = dot(d, d) + .04; gl_PointSize = clamp(aP.z / uCam.z * uRes.y, 1., 40.); vC = vec4(aC, aP.w * mix(min(1.2, uPow / (1. + d2 * 9. / uFar)), 1., step(1.01, aC.r))); }`;
export const DUST_F = `#version 300 es
precision mediump float; in vec4 vC; out vec4 o; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., .1, d) * vC.a; o = vec4(min(vC.rgb, vec3(1.6)) * a, a * .35); }`;
