/** Every sound is made here, nothing is recorded: grit, stone on stone, sparks, a low hum when a carving wakes. */
let ac: AudioContext | undefined, out: GainNode, noise: AudioBuffer, rubGain: GainNode, rubBand: BiquadFilterNode, humGain: GainNode, humOsc: OscillatorNode;
/** Off until someone asks for it. */
export let on = localStorage.getItem("wall.sound") === "on";
export function toggle() { on = !on; try { localStorage.setItem("wall.sound", on ? "on" : "off"); } catch { /* private window */ } if (ac) out.gain.setTargetAtTime(on ? 0.7 : 0, ac.currentTime, 0.05); if (on) wake(); return on; }
export function wake() {
  if (ac) { if (ac.state === "suspended") void ac.resume(); return; } if (!on || !("AudioContext" in window)) return;
  ac = new AudioContext(); out = ac.createGain(); out.gain.value = 0.7; const c = ac.createDynamicsCompressor(); out.connect(c).connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; rubBand = ac.createBiquadFilter(); rubBand.type = "bandpass"; rubBand.frequency.value = 1400; rubBand.Q.value = 0.7; rubGain = ac.createGain(); rubGain.gain.value = 0; s.connect(rubBand).connect(rubGain).connect(out); s.start();
  humOsc = ac.createOscillator(); humOsc.type = "sawtooth"; humOsc.frequency.value = 55; const lp = ac.createBiquadFilter(); lp.frequency.value = 320; humGain = ac.createGain(); humGain.gain.value = 0; humOsc.connect(lp).connect(humGain).connect(out); humOsc.start();
}
export function rub(speed: number) { if (!ac) return; rubGain.gain.setTargetAtTime(Math.min(0.22, speed * 0.05), ac.currentTime, 0.04); rubBand.frequency.setTargetAtTime(900 + Math.min(2600, speed * 500), ac.currentTime, 0.05); }
export function hum(level: number) { if (!ac) return; humGain.gain.setTargetAtTime(level * 0.12, ac.currentTime, 0.06); humOsc.frequency.setTargetAtTime(50 + 60 * level, ac.currentTime, 0.1); }
function burst(f: number, q: number, dur: number, gain: number, type: BiquadFilterType = "bandpass", when = 0) { if (!ac) return; const t = ac.currentTime + when, s = ac.createBufferSource(); s.buffer = noise; const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = ac.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.02); }
function tone(f: number, dur: number, gain: number, when = 0, type: OscillatorType = "sine", soft = 0.005) { if (!ac) return; const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + soft); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05); }
export function knock(force: number) { const v = Math.min(1, force); if (v < 0.05) return; burst(700 + 500 * Math.random(), 5, 0.07, 0.5 * v); tone(150 + 60 * Math.random(), 0.12, 0.35 * v); }
export function strike() { burst(4200, 1.2, 0.09, 0.5, "highpass"); burst(2300, 9, 0.12, 0.6); }
/** Each moment has its own note, climbing a five-note scale through the acts. */
export function bloom(i: number) { const scale = [0, 3, 5, 7, 10], f = 98 * 2 ** ((scale[i % 5] + 12 * (Math.floor(i / 5) % 3)) / 12); tone(f, 2.6, 0.22, 0, "triangle", 0.06); tone(f * 1.5, 2.2, 0.09, 0.08, "sine", 0.1); tone(f * 2, 1.8, 0.07, 0.16, "sine", 0.1); burst(500, 0.6, 0.5, 0.08, "lowpass"); }
export function settle() { burst(180, 1, 0.3, 0.9, "lowpass"); tone(62, 0.4, 0.5); }
export function out_() { burst(900, 0.5, 0.7, 0.16, "lowpass"); }
