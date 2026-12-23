import { createOrb } from "./orb.js";

const MORPH_END = 0.62;
const REST = { mandalaRotate: 0, mandalaScale: 0.88, ringOpacity: 0.1, coreOpacity: 0.14, glowOpacity: 0.35, glowScale: 1, orbScale: 1, orbOpacity: 1 };
const SPRING = { stiffness: 140, damping: 30, mass: 0.4 };
const START = 0.16;
const params = new URLSearchParams(location.search);
const capture = params.has("capture");
if (capture) {
  document.documentElement.classList.add("capture");
  document.body.classList.add("capture");
  if (params.has("og")) document.body.classList.add("og");
}
const reduced = !capture && matchMedia("(prefers-reduced-motion: reduce)").matches;

const $ = (id) => document.getElementById(id);
const ring = $("ring");
const core = $("core");
const glow = $("glow");
const orbLayer = $("orb");
const host = $("host");
const intro = $("beat-intro");
const build = $("beat-build");
const cue = $("cue");

function map(v, xs, ys) {
  if (v <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) {
    if (v <= xs[i]) return ys[i - 1] + ((v - xs[i - 1]) / (xs[i] - xs[i - 1])) * (ys[i] - ys[i - 1]);
  }
  return ys[ys.length - 1];
}

function apply(flow, spin = 0) {
  const s = reduced ? REST : {
    mandalaRotate: map(flow, [0, 1], [-90, 90]) + spin,
    mandalaScale: map(flow, [0, 0.15, MORPH_END, 1], [1.12, 1.05, 0.46, 0.34]),
    ringOpacity: map(flow, [0, 0.14, 0.4, 0.56], [0, 0.5, 0.16, 0]),
    coreOpacity: map(flow, [0, 0.14, 0.5, 0.68], [0, 0.6, 0.3, 0]),
    orbScale: map(flow, [0, 0.16, MORPH_END, 1], [0.62, 0.68, 1, 1]),
    orbOpacity: map(flow, [0, 0.18, 0.58, 1], [0.18, 0.28, 1, 1]),
    glowOpacity: map(flow, [0, 0.3, MORPH_END, 1], [0, 0.25, 0.85, 0.5]),
    glowScale: map(flow, [0, MORPH_END, 1], [0.5, 1.05, 1]),
  };
  const mandala = `rotate(${s.mandalaRotate.toFixed(3)}deg) scale(${s.mandalaScale.toFixed(4)})`;
  ring.style.transform = mandala;
  core.style.transform = mandala;
  ring.style.opacity = s.ringOpacity.toFixed(4);
  core.style.opacity = s.coreOpacity.toFixed(4);
  glow.style.transform = `scale(${s.glowScale.toFixed(4)})`;
  glow.style.opacity = s.glowOpacity.toFixed(4);
  orbLayer.style.transform = `scale(${s.orbScale.toFixed(4)})`;
  orbLayer.style.opacity = s.orbOpacity.toFixed(4);
}

function show(el, o) {
  el.style.opacity = o.toFixed(4);
  el.style.transform = `translateY(${((1 - o) * 16).toFixed(2)}px)`;
  el.style.visibility = o > 0.001 ? "visible" : "hidden";
  el.style.pointerEvents = o > 0.5 ? "auto" : "none";
}

function copyFor(flow) {
  if (capture) {
    show(intro, 1);
    show(build, 0);
    return;
  }
  show(intro, flow < START + 0.02 ? 1 : map(flow, [0.24, 0.36], [1, 0]));
  show(build, map(flow, [0.46, 0.6], [0, 1]));
  cue.style.opacity = map(flow, [START, START + 0.05], [1, 0]).toFixed(3);
}

const orb = createOrb($("orb-canvas"), { pixelRatio: capture ? Number(params.get("dpr") || 1) : Math.min(devicePixelRatio || 1, 2) });
function sizeOrb() {
  const w = host.clientWidth;
  orb.resize(w, w);
}
sizeOrb();

if (!capture) {
  const top = $("top");
  const solid = () => top.classList.toggle("solid", scrollY > 24);
  addEventListener("scroll", solid, { passive: true });
  solid();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        e.target.classList.add("in");
        io.unobserve(e.target);
      }
    }
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
}

await document.fonts.ready;

if (capture) {
  const LOOP = 8.4;
  const FULL = 0.14;
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const progressAt = (t) => {
    if (t < 0.6) return FULL;
    if (t < 4.0) return FULL + (0.72 - FULL) * ease((t - 0.6) / 3.4);
    if (t < 5.4) return 0.72;
    if (t < 7.8) return 0.72 - (0.72 - FULL) * ease((t - 5.4) / 2.4);
    return FULL;
  };
  window.__hero = {
    loop: LOOP,
    render(t) {
      const time = ((t % LOOP) + LOOP) % LOOP;
      const flow = progressAt(time);
      apply(flow, (360 / 28) * (time / LOOP));
      copyFor(flow);
      orb.render((time / LOOP) * Math.PI * 2, 0, Math.PI * 2);
      return flow;
    },
    ready: true,
  };
} else {
  const story = $("story");
  let target = START;
  let value = 0;
  let velocity = 0;
  let rotation = 0;
  let last = performance.now();
  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(story);
  const measure = () => {
    const range = story.offsetHeight - innerHeight;
    const s = range > 0 ? Math.min(1, Math.max(0, -story.getBoundingClientRect().top / range)) : 0;
    target = START + s * (1 - START);
  };
  addEventListener("scroll", measure, { passive: true });
  addEventListener("resize", () => {
    sizeOrb();
    measure();
  });
  measure();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (visible) {
      if (reduced) {
        value = target;
      } else {
        const steps = 4;
        const h = dt / steps;
        for (let i = 0; i < steps; i++) {
          const force = -SPRING.stiffness * (value - target) - SPRING.damping * velocity;
          velocity += (force / SPRING.mass) * h;
          value += velocity * h;
        }
      }
      apply(value);
      copyFor(value);
      if (!reduced) rotation += dt * 0.15;
      orb.render(reduced ? 0 : now / 1000, rotation);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
