// Ambient particle layer: drifting motes of light, a gathering vortex for the oracle,
// and bursts when a journey is conquered.

const canvas = document.getElementById("fx");
const ctx = canvas.getContext("2d");

let w = 0, h = 0, dpr = 1;
let enabled = true;
let running = false;
let target = null; // {x, y} when gathering
const motes = [];
const sparks = [];

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  w = canvas.width = Math.floor(innerWidth * dpr);
  h = canvas.height = Math.floor(innerHeight * dpr);
}

function mote(initial) {
  return {
    x: Math.random() * w,
    y: initial ? Math.random() * h : h + Math.random() * 60 * dpr,
    r: (0.5 + Math.random() * 1.6) * dpr,
    vx: 0,
    vy: -(0.12 + Math.random() * 0.45) * dpr,
    phase: Math.random() * Math.PI * 2,
    drift: 0.004 + Math.random() * 0.01,
    life: initial ? Math.random() * 400 : 0,
    max: 500 + Math.random() * 700,
    hue: 36 + Math.random() * 14,
  };
}

function glow(x, y, r, hue, a, light = 72) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 6);
  g.addColorStop(0, `hsla(${hue}, 90%, ${light}%, ${a})`);
  g.addColorStop(0.25, `hsla(${hue}, 80%, ${light - 12}%, ${a * 0.3})`);
  g.addColorStop(1, `hsla(${hue}, 80%, 50%, 0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 6, 0, Math.PI * 2);
  ctx.fill();
}

function frame() {
  if (!running) return;
  requestAnimationFrame(frame);
  if (document.hidden) return;

  ctx.clearRect(0, 0, w, h);
  ctx.globalCompositeOperation = "lighter";

  for (let i = 0; i < motes.length; i++) {
    const p = motes[i];
    p.life++;
    p.phase += p.drift;

    if (target) {
      const tx = target.x * dpr, ty = target.y * dpr;
      const dx = tx - p.x, dy = ty - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      // spiral inward
      p.vx += (dx / dist) * 0.09 * dpr + (-dy / dist) * 0.05 * dpr;
      p.vy += (dy / dist) * 0.09 * dpr + (dx / dist) * 0.05 * dpr;
      p.vx *= 0.96;
      p.vy *= 0.96;
      if (dist < 14 * dpr) Object.assign(p, mote(false), { x: Math.random() * w, y: Math.random() < 0.5 ? -10 : h + 10 });
    } else {
      p.vx *= 0.94;
      p.vy += (-(0.12 + p.r / dpr * 0.18) * dpr - p.vy) * 0.02;
    }

    p.x += p.vx + Math.sin(p.phase) * 0.25 * dpr;
    p.y += p.vy;

    const fade = Math.min(1, p.life / 90) * Math.max(0, 1 - p.life / p.max);
    const flicker = 0.65 + Math.sin(p.life * 0.09 + i) * 0.35;
    glow(p.x, p.y, p.r, p.hue, fade * flicker * (target ? 1 : 0.8));

    if (!target && (p.life > p.max || p.y < -30)) motes[i] = mote(false);
  }

  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.life++;
    s.vx *= 0.97;
    s.vy = s.vy * 0.97 - 0.02 * dpr;
    s.x += s.vx;
    s.y += s.vy;
    const a = Math.max(0, 1 - s.life / s.max);
    glow(s.x, s.y, s.r, s.hue, a, 78);
    if (s.life >= s.max) sparks.splice(i, 1);
  }
}

export const fx = {
  start() {
    resize();
    addEventListener("resize", resize);
    const count = innerWidth < 720 ? 28 : 56;
    for (let i = 0; i < count; i++) motes.push(mote(true));
    this.setEnabled(enabled);
  },
  setEnabled(v) {
    enabled = v;
    canvas.style.opacity = v ? "1" : "0";
    if (v && !running) {
      running = true;
      requestAnimationFrame(frame);
    } else if (!v) {
      running = false;
      ctx.clearRect(0, 0, w, h);
    }
  },
  gather(x, y) { target = { x, y }; },
  release() {
    target = null;
    motes.forEach((p) => { p.vx *= 0.3; p.vy *= 0.3; });
  },
  burst(x, y, count = 70, hue = 42) {
    if (!enabled) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (1 + Math.random() * 5) * dpr;
      sparks.push({
        x: x * dpr, y: y * dpr,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.5 * dpr,
        r: (0.8 + Math.random() * 1.8) * dpr,
        life: 0, max: 60 + Math.random() * 80,
        hue: hue + Math.random() * 12,
      });
    }
  },
};
