/* =====================================================================
   Desktop uses the full set of painting tools. Mobile prepares static
   layers on approach. Both use one brush for the final sunset details.
   ===================================================================== */
(() => {
const { Stroke } = Paint;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
const HANDLES = [['#B3201A', '#17161A'], ['#17161A', '#FFC20E'], ['#0B6B50', '#F4F2EA'], ['#D9A05B', '#B3201A'], ['#1C2FA8', '#FFC20E'], ['#E9E4D6', '#17161A'], ['#7A2A16', '#E5B24A'], ['#E8A300', '#17161A']];

const tasks = [], agents = [];
const state = { speed: 1, still: false, activity: 0, press: 0 };

/* ---- steps ---------------------------------------------------------- */
const step = {
  wash: (el, color) => ({ wash: el, color }),
  // one brush stroke
  stroke: (pg, pts, o, speed) => ({ pg, make: () => new Stroke(pg, pts, o), speed, color: o.c ? o.c[0] : '#888888', width: o.width, press: o.press ?? 1 }),
  // carry on with a stroke that several tasks share
  part: (pg, holder, to, speed, color, width) => ({ pg, make: holder, to, speed, color, width, press: 1 }),
};

function add(o) {
  const t = Object.assign({ kind: 'brush', needs: [], order: 0, steps: [], done: false, busy: false }, o);
  tasks.push(t); return t;
}
function complete(t) { t.done = true; t.busy = false; t.onDone && t.onDone(); }

/* do the whole task at once: used after a resize, for reduced motion, and for anything scrolled past */
function instant(t) {
  if (t.done) return;
  // A fast scroll can reach a picture before its textures have decoded.
  if (t.prepare && !t.prepare()) return;
  for (const n of t.needs) {
    instant(n);
    if (!n.done) return;
  }
  if (t.run) { t.run(); return complete(t); }
  for (const s of t.steps) {
    if (s.wash) { washTo(s.wash, 1); continue; }
    const k = s.live = s.live || s.make(); k.paintTo(s.to ? s.to * k.len : k.len);
  }
  agents.forEach(a => a.task === t && a.drop());
  complete(t);
}
function washTo(el, progress) {
  if (progress < 1) el.style.setProperty('--w', (progress * 118).toFixed(1));
  else {
    el.classList.remove('wash');
    el.style.removeProperty('--w');
  }
}

/* ---- one brush ------------------------------------------------------ */
let made = 0;
class Agent {
  constructor(kind) {
    const i = made++, h = HANDLES[(i * 5 + 1) % HANDLES.length];
    this.i = i; this.want = kind; this.kind = kind === 'brush' ? (i % 3 === 1 ? 'round' : 'flat') : kind;
    this.handle = kind === 'pencil' ? '#FFC20E' : kind === 'wide' ? '#D9A668' : h[0]; this.tip = kind === 'pencil' ? '#E98E9C' : kind === 'wide' ? '#B3201A' : h[1];
    this.hair = kind === 'wide' ? '#E6D3AE' : ['#C08F55', '#8A5A30', '#E0C48E'][i % 3];
    this.paint = ['#1C2FD0', '#FFC20E', '#E5391B', '#0B7F5C'][i % 4]; this.load = .6;
    this.size = kind === 'pencil' ? 11 : kind === 'wide' ? 150 : 34; this.len = this.length(this.size);
    this.az = -.9 + (i % 5 - 2) * .09; this.az0 = this.az; this.tilt = .7; this.roll = .4; this.z = 60;
    this.bx = this.by = this.vx = this.vy = 0; this.home(); this.x = this.hx; this.y = this.hy + scrollY; this.state = 'idle'; this.wait = -1;
  }
  length(s) { return this.want === 'pencil' ? 210 : this.want === 'wide' ? clamp(s * 2.5, 260, 760) : clamp(120 + s * 2.35, 165, 640); }
  /* parked just off screen, spread around the edges */
  home() {
    const w = innerWidth, h = innerHeight, f = (this.i * .618 + .2) % 1, side = this.want === 'wide' ? 0 : this.i % 4;
    [this.hx, this.hy] = side === 0 ? [this.want === 'wide' ? -900 : -520, h * (.3 + f * .6)] : side === 1 ? [w + 140, h * f] : side === 2 ? [w * f, -170] : [w * f, h + 640];
  }
  take(t) { this.task = t; t.busy = true; this.n = -1; this.next(true); }
  /* the work got finished or wiped without this brush, so let go of it */
  drop() { this.task = this.s = this.k = null; this.state = 'idle'; this.wait = -1; }
  next(first) {
    const s = this.task.steps[++this.n];
    if (!s) { const t = this.task; this.task = this.s = null; this.state = 'idle'; this.wait = .02; complete(t); return; }
    this.s = s; let to;
    if (s.wash) {
      const r = s.wash.getBoundingClientRect(); this.box = { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; to = this.washAt(0);
      this.newSize = clamp(r.height * .5, 20, 46); this.dur = clamp(r.width / 1100, .3, .75) * (1 + clamp(r.height / 500, 0, .5));
    } else {
      this.k = s.live = s.live || s.make(); this.u = this.k.u; this.end = s.to ? s.to * this.k.len : this.k.len;
      const p = this.k.at(this.u); to = { x: p.x + s.pg.x, y: p.y + s.pg.y }; this.newSize = this.want === 'pencil' ? 11 : clamp(s.width * .84, 9, 330);
    }
    const d = Math.hypot(to.x - this.x, to.y - this.y);
    this.from = { x: this.x, y: this.y, z: this.z, size: this.size }; this.to = to; this.t = 0;
    // Keep the original stroke speeds, trimming travel between assignments.
    this.fly = this.task.detailed
      ? (first ? clamp(d / 2100, .18, .51) : clamp(d / 3700, .025, .34))
      : (first ? clamp(d / 2400, .16, .36) : clamp(d / 3800, .025, .11));
    this.arc = first ? 90 + this.size * .5 : clamp(d * .35, 6, 80); this.bulge = (this.i % 2 ? 1 : -1) * d * (first ? .16 : .08);
    this.newPaint = s.color; this.state = 'fly';
  }
  washAt(f) { const b = this.box; return { x: b.x + b.w * f, y: b.y + b.h * (.5 + .42 * Math.sin(f * 17)) }; }
  get parked() { return this.state === 'idle' && this.wait < -.48; }
  update(dt, rate) {
    if (this.parked) { this.x = this.hx; this.y = this.hy + scrollY; return; }
    const px = this.x, py = this.y; let press = 0;
    if (this.state === 'fly') {
      this.t += dt * rate / this.fly; const t = clamp(this.t, 0, 1), e = ease(t), a = this.from, b = this.to;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, k = Math.sin(e * Math.PI) * this.bulge;
      this.x = a.x + dx * e - dy / d * k; this.y = a.y + dy * e + dx / d * k; this.z = a.z * (1 - e) + Math.sin(e * Math.PI) * this.arc;
      this.size = a.size + (this.newSize - a.size) * Math.min(1, e * 1.4); if (t > .3) { this.paint = this.newPaint; this.load = .72; }
      if (t >= 1) { this.state = 'work'; this.f = 0; this.z = 0; }
    } else if (this.state === 'work') {
      press = 1; state.press += this.want === 'wide' ? 3 : 1;
      if (this.s.wash) {
        this.f += dt * rate / this.dur; const p = this.washAt(clamp(this.f, 0, 1)); this.x = p.x; this.y = p.y; washTo(this.s.wash, clamp(this.f, 0, 1)); this.z = 3; press = .6;
        if (this.f >= 1) this.next();
      } else {
        const L = this.end, w = this.k.o.width, slow = clamp(Math.min(this.u + w * .25, L - this.u + w * .2) / (w * .9), .32, 1);
        this.u = Math.min(L, this.u + this.s.speed * slow * dt * rate); this.k.paintTo(this.u);
        const p = this.k.at(this.u); this.x = p.x + this.s.pg.x; this.y = p.y + this.s.pg.y; this.load = .74 - .4 * this.u / this.k.len; press = this.s.press;
        if (this.u >= L - .01) this.next();
      }
    } else {
      this.wait -= dt;
      if (this.wait < -.06) { // nothing to do: drift off the page
        const hy = this.hy + scrollY, k = 1 - Math.exp(-dt * 7); this.x += (this.hx - this.x) * k; this.y += (hy - this.y) * k; this.z += (80 - this.z) * k * 2;
      } else { this.z += (34 - this.z) * dt * 5; this.y -= 26 * dt; }
    }
    // lean, twist and bristle bend follow the motion
    const ix = 1 / Math.max(dt, .004), k = 1 - Math.exp(-dt * 16); this.vx += ((this.x - px) * ix - this.vx) * k; this.vy += ((this.y - py) * ix - this.vy) * k;
    const v = Math.hypot(this.vx, this.vy), B = this.len * .2 * press * clamp(v / 700, .15, 1);
    this.bx += ((v > 5 ? this.vx / v * B : 0) - this.bx) * k; this.by += ((v > 5 ? this.vy / v * B : 0) - this.by) * k;
    this.len += (this.length(this.size) - this.len) * Math.min(1, dt * 14);
    this.az += (this.az0 + clamp(this.vx / 2600, -.32, .32) - this.az) * k * .5; this.tilt += ((press ? .82 : .52) - this.tilt) * k * .5;
    if (v > 60 && press) { let r = Math.atan2(this.vy, this.vx), d = ((r - this.roll) % Math.PI + Math.PI * 1.5) % Math.PI - Math.PI / 2; this.roll += d * k * .7; }
  }
  get seen() { const y = this.y - scrollY; return !this.parked && this.x > -820 && this.x < innerWidth + 130 && y > -160 && y < innerHeight + 620; }
}

/* ---- every frame ---------------------------------------------------- */
function update(dt) {
  const top = scrollY, vh = innerHeight, bottom = top + vh;
  state.press = 0;
  const open = [];
  for (const t of tasks) {
    if (t.done) continue;
    if (!t.busy && (t.pg.y + t.pg.h < top || (top === 0 && t.pg.y >= bottom))) continue;
    // Decode desktop project textures and the easel one viewport ahead.
    if (t.prepare && (t.top > bottom + vh || !t.prepare())) continue;
    if (!t.animate) {
      if (t.top < bottom + vh * .4 || t.pg.el.id === 'home') instant(t);
      continue;
    }
    if (t.top >= bottom && !t.busy && !t.wanted) continue;
    if (state.still || t.bottom < top || (t.top >= bottom && t.busy && !t.wanted)) {
      instant(t);
      continue;
    }
    if (t.busy) continue;
    if (!t.needs.every(n => n.done)) {
      // Some full-width background passes extend beyond the screen.
      for (const n of t.needs) n.wanted = true;
      continue;
    }
    if (t.run) instant(t);
    else open.push(t);
  }
  open.sort((a, b) => a.order - b.order || a.top - b.top);
  for (const t of open) {
    let best, distance = Infinity;
    for (const a of agents) {
      if (a.task || a.wait > 0 || a.want !== t.kind || (t.agent != null && a.i !== t.agent)) continue;
      const d = t.detailed ? Math.hypot(a.x - (t.x ?? innerWidth / 2), a.y - t.top) : 0;
      if (d < distance) { best = a; distance = d; }
    }
    if (best) best.take(t);
  }
  for (const a of agents) a.update(dt, state.speed);
  state.activity += (Math.min(1, state.press / 6) - state.activity) * Math.min(1, dt * 10);
}

window.Crew = {
  tasks, agents, state, step, add, instant, update, Agent,
  hire(kind, n) { for (let i = 0; i < n; i++) agents.push(new Agent(kind)); },
  reset(keep) {
    const retained = tasks.filter(t => t.pg === keep);
    tasks.length = 0;
    tasks.push(...retained);
    agents.length = 0;
    made = 0;
  },
  waiting: () => tasks.some(t => !t.done && t.top < scrollY + innerHeight * .8 && t.bottom > scrollY),
  progress: () => [tasks.filter(t => t.done).length, tasks.length],
};
})();
