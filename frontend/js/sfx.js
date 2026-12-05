// Small synthesized UI sounds (Web Audio). No audio files needed.

let ctx = null;
let master = null;
let enabled = true;
let lastMove = 0;

function audio() {
  if (!enabled) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone({ freq, type = "sine", dur = 0.2, vol = 0.05, delay = 0, attack = 0.004, to = null, filter = null }) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + delay;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node = osc;
  if (filter) {
    const f = a.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = filter;
    osc.connect(f);
    node = f;
  }
  node.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function noise({ dur = 0.3, vol = 0.04, delay = 0, freq = 800, q = 0.8, type = "bandpass" }) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + delay;
  const buffer = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = a.createBufferSource();
  src.buffer = buffer;
  const f = a.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const gain = a.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(gain).connect(master);
  src.start(t);
}

export const sfx = {
  setEnabled(v) { enabled = v; },
  unlock() { audio(); },
  move() {
    const now = performance.now();
    if (now - lastMove < 45) return;
    lastMove = now;
    tone({ freq: 2100, type: "triangle", dur: 0.05, vol: 0.018 });
    tone({ freq: 1400, type: "sine", dur: 0.06, vol: 0.012, delay: 0.008 });
  },
  select() {
    tone({ freq: 880, type: "triangle", dur: 0.12, vol: 0.035 });
    tone({ freq: 1320, type: "sine", dur: 0.22, vol: 0.025, delay: 0.04 });
  },
  back() {
    tone({ freq: 620, type: "triangle", dur: 0.1, vol: 0.03, to: 420 });
  },
  open() {
    noise({ dur: 0.35, vol: 0.05, freq: 1200, q: 0.6 });
    tone({ freq: 440, dur: 0.3, vol: 0.02, delay: 0.02 });
  },
  tab() {
    noise({ dur: 0.18, vol: 0.035, freq: 2400, q: 1.2 });
    tone({ freq: 1046, type: "triangle", dur: 0.09, vol: 0.02 });
  },
  press() {
    tone({ freq: 55, dur: 2.4, vol: 0.12, attack: 0.02, filter: 400 });
    tone({ freq: 110, dur: 1.8, vol: 0.05, attack: 0.02 });
    [1318, 1760, 2637].forEach((f, i) => tone({ freq: f, dur: 1.6, vol: 0.012, delay: 0.08 + i * 0.06, attack: 0.05 }));
    noise({ dur: 1.4, vol: 0.05, freq: 300, q: 0.4, type: "lowpass" });
  },
  conquer() {
    [196, 293.66, 392, 587.33].forEach((f, i) => tone({ freq: f, type: "sine", dur: 3, vol: 0.05, delay: i * 0.03, attack: 0.03 }));
    [1567.98, 2349.32].forEach((f, i) => tone({ freq: f, dur: 2.2, vol: 0.012, delay: 0.25 + i * 0.12, attack: 0.1 }));
    noise({ dur: 2, vol: 0.03, freq: 5000, q: 0.3, delay: 0.1 });
  },
  forsaken() {
    tone({ freq: 70, dur: 2.2, vol: 0.14, to: 38, attack: 0.01, filter: 300 });
    noise({ dur: 0.9, vol: 0.08, freq: 160, q: 0.5, type: "lowpass" });
    tone({ freq: 233, type: "sawtooth", dur: 1.6, vol: 0.012, delay: 0.1, filter: 600 });
  },
  rune() {
    for (let i = 0; i < 6; i++) tone({ freq: 1800 + i * 160, type: "triangle", dur: 0.08, vol: 0.012, delay: i * 0.05 });
  },
  error() {
    tone({ freq: 180, type: "square", dur: 0.18, vol: 0.02, filter: 900 });
    tone({ freq: 150, type: "square", dur: 0.22, vol: 0.02, delay: 0.1, filter: 900 });
  },
};
