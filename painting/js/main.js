/* =====================================================================
   Measure the HTML and schedule painting jobs for each section.
   ===================================================================== */
(async () => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], C = PAINT, S = Crew.step, root = document.documentElement;
const qs = new URLSearchParams(location.search);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const download = cv => {
  cv.toBlob(blob => {
    if (!blob) return;
    const a = document.createElement('a');
    a.download = 'yash-painted-by-me.png';
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  });
};

const TUBES = [['Blue', C.blue, C.blueLight, C.blueDeep], ['Yellow', C.yellow, C.yellowLight, C.orange], ['Red', C.red, C.redLight, C.redDeep], ['Green', C.green, '#2FB98A', '#064A37'], ['Rose', C.rose, '#FF6E9C', '#8F1540'], ['Brown', '#8A4B2A', '#B9723F', '#4F2713'], ['Black', '#191A24', '#363848', '#08080C'], ['White', '#FBFBF7', '#FFFFFF', '#E4E7F2']];
$('.tubes').innerHTML = TUBES.map(([n], i) => `<button type="button" aria-label="${n}" aria-pressed="${i === 0}"></button>`).join('');

/* ---- can this browser paint? ---------------------------------------- */
let tube = 0;
$$('.tubes button').forEach((b, i) => {
  b.style.setProperty('--color', TUBES[i][1]);
  b.addEventListener('click', () => {
    tube = i;
    $$('.tubes button').forEach((x, j) => x.setAttribute('aria-pressed', j === i));
  });
});
function flat() {
  root.classList.remove('loading', 'painting');
  root.classList.add('flat', 'interactive');
  const canvas = $('.easel canvas'), ctx = canvas.getContext('2d'), image = new Image();
  function reset() {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  }
  image.onload = reset;
  image.src = PICTURES.front.pencil;
  $('#save').disabled = $('#wipe').disabled = false;
  $('#wipe').onclick = reset;
  $('#save').onclick = () => download(canvas);
  const point = e => {
    const r = canvas.getBoundingClientRect(), scale = canvas.width / r.width;
    return [(e.clientX - r.x) * scale, (e.clientY - r.y) * scale];
  };
  let last;
  const stroke = e => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    const p = point(e);
    ctx.strokeStyle = TUBES[tube][1];
    ctx.lineWidth = +$('#size').value * canvas.width / canvas.clientWidth;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(...p); ctx.stroke();
    last = p;
  };
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId);
    last = point(e); last[0] -= .1; stroke(e);
  };
  canvas.onpointermove = stroke;
}
if (qs.has('flat') || !Paint.init($('#paint')) || !Brushes.init($('#brushes'))) {
  flat(); return;
}
if (qs.has('clean')) document.body.classList.add('clean');
if (qs.has('speed')) Crew.state.speed = Math.max(.25, Math.min(6, +qs.get('speed') || 1));
await Promise.all([
  document.fonts.load('80px "Dela Gothic One"', 'YASH DIVATE'),
  document.fonts.load('18px "Instrument Sans"'),
  Paint.decode('yash', 'paint'),
]);

// Share in-flight and completed loads across resizes and restarts.
const picturesReady = new Map();
function preparePicture(id) {
  if (!picturesReady.has(id)) {
    picturesReady.set(id, false);
    const layers = [Paint.decode(id, 'pencil')];
    if (id !== 'front') layers.push(Paint.decode(id, 'paint'));
    Promise.all(layers).then(() => picturesReady.set(id, true)).catch(error => {
      console.warn('Could not load painting', id, error);
      if (!root.classList.contains('flat')) flat();
    });
  }
  return picturesReady.get(id);
}

let detailed;
/* ---- helpers for writing jobs --------------------------------------- */
const finished = new Set();
const at = (pg, el) => { const r = el.getBoundingClientRect(); return { x: r.left + scrollX - pg.x, y: r.top + scrollY - pg.y, w: r.width, h: r.height }; };
function job(pg, key, y0, y1, o) {
  const t = Crew.add({
    key, pg, top: pg.y + y0, bottom: pg.y + y1,
    detailed: detailed && pg.el.id !== 'hello',
    animate: detailed && pg.el.id !== 'hello',
    ...o,
  });
  t.onDone = () => finished.add(key);
  t.redo = finished.has(key);
  return t;
}
/* back-and-forth strokes that cover a box, split into n pieces of work */
function scrub(b, angle, width, gap, bow = .06, over = .5) {
  const c = Math.cos(angle), s = Math.sin(angle), cx = b.x + b.w / 2, cy = b.y + b.h / 2, L = Math.abs(b.w * c) + Math.abs(b.h * s) + width * over * 2, D = Math.abs(b.w * s) + Math.abs(b.h * c), n = Math.max(1, Math.ceil(D / (width * gap))), out = [];
  for (let i = 0; i <= n; i++) {
    // trim each pass to the box so brushes don't paint thin air
    const d = -D / 2 + D * i / n; let t0 = 1e9, t1 = -1e9;
    for (let k = 0; k <= 60; k++) { const t = -L / 2 + L * k / 60, x = cx + c * t - s * d, y = cy + s * t + c * d; if (x > b.x - width * .5 && x < b.x + b.w + width * .5 && y > b.y - width * .5 && y < b.y + b.h + width * .5) { t0 = Math.min(t0, t); t1 = Math.max(t1, t); } }
    if (t1 - t0 < width * .5) continue; const p = []; for (let k = 0; k <= 4; k++) { const t = t0 + (t1 - t0) * k / 4, w = d + Math.sin(k / 4 * Math.PI) * (t1 - t0) * bow; p.push([cx + c * t - s * w, cy + s * t + c * w]); }
    out.push(i % 2 ? p.reverse() : p);
  }
  return out;
}
const split = (a, n) => { const out = Array.from({ length: Math.min(n, a.length) }, () => []); a.forEach((v, i) => out[Math.min(out.length - 1, Math.floor(i / a.length * out.length))].push(v)); return out; };

/* painted headings: a mask with the exact letterforms, then real strokes under it */
function headings(pg, list) {
  const m = document.createElement('canvas').getContext('2d', { willReadFrequently: false }), boxes = list.map(h => at(pg, h.el));
  const x0 = Math.min(...boxes.map(b => b.x)) - 20, y0 = Math.min(...boxes.map(b => b.y)) - 20, x1 = Math.max(...boxes.map(b => b.x + b.w)) + 20, y1 = Math.max(...boxes.map(b => b.y + b.h)) + 20, k = Math.min(2, 4000 / (x1 - x0));
  m.canvas.width = (x1 - x0) * k; m.canvas.height = (y1 - y0) * k; m.scale(k, k); m.translate(-x0, -y0); m.fillStyle = '#fff'; pg.maskRect = [x0, y0, x1 - x0, y1 - y0];
  const tasks = [];
  list.forEach((h, hi) => {
    const cs = getComputedStyle(h.el), node = h.el.firstChild, text = node.data, size = parseFloat(cs.fontSize); m.font = `${size}px "Dela Gothic One"`; m.textBaseline = 'alphabetic';
    const fm = m.measureText('H'), cap = fm.actualBoundingBoxAscent, first = document.createRange(); let gy0 = 1e9, gy1 = 0;
    [...text].forEach((ch, i) => {
      if (ch === ' ') return; const need = (typeof h.needs === 'function' ? h.needs(i) : h.needs) || []; first.setStart(node, i); first.setEnd(node, i + 1); const r = first.getBoundingClientRect(), x = r.left + scrollX - pg.x, base = r.top + scrollY - pg.y + (r.height - fm.fontBoundingBoxAscent - fm.fontBoundingBoxDescent) / 2 + fm.fontBoundingBoxAscent;
      m.fillText(ch, x, base); const g = m.measureText(ch), gx = x - g.actualBoundingBoxLeft, gw = g.actualBoundingBoxLeft + g.actualBoundingBoxRight, gy = base - g.actualBoundingBoxAscent, gh = g.actualBoundingBoxAscent + g.actualBoundingBoxDescent; gy0 = Math.min(gy0, gy); gy1 = Math.max(gy1, gy + gh);
      const cols = typeof h.colors === 'function' ? h.colors(i, text.length) : h.colors, w = cap * .47;
      tasks.push(job(pg, `${pg.el.id}-h${hi}-${i}`, gy, gy + gh, { x: pg.x + gx, order: h.order ?? 1, needs: need, steps: LETTERS[ch].map(st => S.stroke(pg, st.pts.map(([a, b]) => [gx + a * gw, gy + b * gh]), { width: w, c: cols, smooth: st.smooth, masked: true, body: 1.15, dry: .06, rag: .05 }, cap * 6.6 + 480)) }));
    });
    // the pencil lines a sign painter rules first
    const b = boxes[hi], ln = y => [[b.x - 26, y + 1], [b.x + b.w * .5, y - 1], [b.x + b.w + 30, y]];
    const rule = job(pg, `${pg.el.id}-r${hi}`, gy0, gy1, { kind: 'pencil', order: 0, needs: (typeof h.needs === 'function' ? [] : h.needs) || [], x: pg.x + b.x, steps: [ln(gy0), ln(gy1).reverse()].map(p => S.stroke(pg, p, { width: 2.4, c: [h.rule || C.graphite], body: .02, dry: .5, rag: .2, alpha: h.rule ? .5 : .55 }, 3600)) });
    tasks.slice(-[...text].filter(c => c !== ' ').length).forEach(t => t.needs = [...t.needs, rule]);
  });
  pg.mask = Paint.maskFrom(m.canvas); return tasks;
}
// Desktop brushes uncover the corresponding HTML while painting.
function washes(pg, elements, color, { tag = '', needs, order = 3 }) {
  elements.forEach((el, i) => {
    const b = at(pg, el);
    el.classList.add('wash');
    el.style.removeProperty('--w');
    job(pg, pg.el.id + '-w-' + tag + i, b.y, b.y + b.h, {
      order, needs, x: pg.x + b.x, steps: [S.wash(el, color)],
    });
  });
}

/* prime a white canvas, sketch on it, paint over the sketch */
function framed(pg, id, el, frame, needs, tag) {
  const f = at(pg, frame), b = at(pg, el), rect = [b.x, b.y, b.w, b.h], y0 = f.y, y1 = f.y + f.h, o = { x: pg.x + f.x, order: 2 };
  const shade = job(pg, tag + '-shadow', y0, y1, { needs, run: () => Paint.shadow(pg, f.x + 4, f.y + 14, f.w, f.h, 30, .5) });
  shade.prepare = () => preparePicture(id);
  const prime = split(scrub(f, 0, Math.min(120, f.h / 4), .62, 0, .2), 2).map((p, i) => job(pg, `${tag}-prime${i}`, y0, y1, { ...o, order: 1, needs: [shade], steps: p.map(q => S.stroke(pg, q, { width: Math.min(120, f.h / 4), c: [C.white, '#FFFFFF', '#EEF0F6'], clip: [f.x, f.y, f.w, f.h], body: .2, dry: 0, rag: .1 }, 3600)) }));
  const sketch = split(scrub(b, .5, 90, .62), 2).map((p, i) => job(pg, `${tag}-pencil${i}`, y0, y1, { ...o, kind: 'pencil', needs: prime, steps: p.map(q => S.stroke(pg, q, { mode: 2, src: [id, 'pencil'], rect, width: 110, c: [C.graphite], alpha: .85, clip: rect }, 3400)) }));
  return { f, b, rect, sketch, prime, o, y0, y1 };
}
function picture(pg, id, el, frame, needs) {
  const { b, rect, sketch, o, y0, y1 } = framed(pg, id, el, frame, needs, id), W = Math.max(46, b.w / 8);
  const rough = split(scrub(b, -.42, W, .6), 3).map((p, i) => job(pg, `${id}-rough${i}`, y0, y1, { ...o, needs: sketch, steps: p.map(q => S.stroke(pg, q, { mode: 1, src: [id, 'paint'], rect, lod: 4.6, width: W, clip: rect, clipRag: 9, body: 1, dry: .3, rag: .2, c: ['#8890B8'] }, 3300)) }));
  return split(scrub(b, .16, W * .62, .56, .03), 3).map((p, i) => job(pg, `${id}-fine${i}`, y0, y1, { ...o, needs: rough, steps: p.map(q => S.stroke(pg, q, { mode: 1, src: [id, 'paint'], rect, lod: .2, width: W * .62, clip: rect, clipRag: 9, body: .3, dry: .0, rag: .12, c: ['#F4F0E0'] }, 3600)) }));
}
/* a hake brush floods a whole section, two passes at a time */
function flood(pg, c, o = {}) {
  const W = Math.max(150, Math.min(270, pg.w * .19)), n = Math.ceil((pg.h - W * .3) / (W * .72)), rows = []; let prev = [];
  for (let i = 0; i <= n; i++) { const y = Math.min(pg.h - (o.toEdge ? 0 : W * .6), W * .62 + i * W * .72), a = [[-W * .5, y], [pg.w * .3, y + W * .05], [pg.w * .7, y - W * .05], [pg.w + W * .5, y]]; rows.push(i % 2 ? a.reverse() : a); }
  const out = []; split(rows, Math.ceil(rows.length / 2)).forEach((p, i) => { const y0 = p[0][0][1] - W, t = job(pg, `${pg.el.id}-flood${i}`, Math.max(0, y0), p[p.length - 1][0][1], { kind: 'wide', order: 0, needs: prev, steps: p.map(q => S.stroke(pg, q, { width: W, c, body: .5, dry: .08, rag: .13 }, pg.w * 2.5 + 900)) }); prev = [t]; out.push(t); });
  return y => { const k = out.findIndex(t => t.bottom - pg.y > y + 40); return [out[k < 0 ? out.length - 1 : k]]; };
}

/* ---- the sections --------------------------------------------------- */
function hero() {
  const el = $('#home'), pg = new Paint.Painting(el, C.canvas), s = at(pg, $('.sun')), cx = s.x + s.w / 2, cy = s.y + s.h / 2, R = s.w / 2, W = R * .27;
  const spiral = [], turns = (R - W * .45) / (W * .66); for (let i = 0; i <= turns * 26; i++) { const a = i / 26 * 6.283 - 1.9, r = i / 26 * W * .66; spiral.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  for (let i = 1; i <= 20; i++) { const a = turns * 6.283 - 1.9 + i / 26 * 6.283; spiral.push([cx + Math.cos(a) * (R - W * .45), cy + Math.sin(a) * (R - W * .45)]); }
  const sun = job(pg, 'sun', s.y, s.y + s.h, { x: cx, order: 0, steps: [S.stroke(pg, spiral, { width: W, c: [C.yellow, C.yellowLight, C.orange], body: 1.5, dry: .03, rag: .14 }, R * 17)] });
  const rays = [], N = 26; for (let i = 0; i < N; i++) { const a = i / N * 6.283 - 1.6, r0 = R * 1.08, r1 = R * (i % 2 ? 1.24 : 1.4), xm = cx + Math.cos(a) * R * 1.24, ym = cy + Math.sin(a) * R * 1.24; if ($$('h1 .paint', el).some(q => { const l = at(pg, q); return xm > l.x - 20 && xm < l.x + l.w + 20 && ym > l.y - 4 && ym < l.y + l.h * 1.04; })) continue; const pb = at(pg, $('.portrait')); if (ym > pb.y + pb.h * .6 && xm > pb.x && xm < pb.x + pb.w) continue; rays.push([[cx + Math.cos(a) * r0, cy + Math.sin(a) * r0], [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1]]); }
  const beams = split(rays, 3).map((p, i) => job(pg, `rays${i}`, s.y, s.y + s.h, { x: cx, needs: [sun], order: 2, steps: p.map((q, j) => S.stroke(pg, q, { width: R * .072, c: j % 3 ? [C.yellow, C.yellowLight, C.orange] : [C.orange, C.yellow, C.redLight], body: 1.5, dry: .3, rag: .3 }, 900)) }));
  const [firstName, lastName] = $$('.paint', el), blue = [C.blue, C.blueLight, C.blueDeep];
  const letters = headings(pg, [{ el: firstName, colors: blue, order: 0, needs: i => i >= 3 ? [sun] : [] }, { el: lastName, colors: blue, order: 0, needs: i => i < 2 ? [sun] : [] }]);
  if (detailed) {
    desktopPortrait(pg, [sun, ...beams, ...letters]);
    washes(pg, $$('.hero-left p, .hero-right p', el), C.blue, { order: 1, needs: [sun] });
    return;
  }

  // On phones only the portrait needs moving brushes.
  const b = at(pg, $('.portrait')), rect = [b.x, b.y, b.w, b.h];
  const width = b.w / 7;
  const paths = scrub(b, -.32, width, .6, .03);
  const paint = {
    src: ['yash', 'paint'], rect, mode: 1, width, lod: 0, body: .13, dry: 0, rag: .1,
    clip: rect, clipRag: 12, fade: [b.y + b.h * .66, b.y + b.h * .94], c: ['#B0714A'],
  };
  job(pg, 'portrait-base', b.y, b.y + b.h, {
    run: () => Paint.box(pg, ...rect, {
      ...paint, mode: 6, body: 0, rag: 0, fade: [b.y + b.h * .61, b.y + b.h * .8],
    }),
  });
  split(paths, SITE.brushes).forEach((group, i) => {
    job(pg, 'portrait-' + i, b.y, b.y + b.h, {
      animate: true, x: group[0][0][0],
      steps: group.map(path => S.stroke(pg, path, paint, b.w * 7)),
    });
  });
}
function desktopPortrait(pg, needs) {
  // the portrait sits on top of both
  const b = at(pg, $('.portrait')), rect = [b.x, b.y, b.w, b.h], fade = [b.y + b.h * .70, b.y + b.h * .99], clip = [b.x - 4, b.y - 20, b.w + 8, b.h + 40], y0 = b.y, y1 = b.y + b.h;
  const base = { src: ['yash', 'paint'], rect, mode: 1, clip, clipRag: 44 }, P = (key, paths, o, speed, needs, order = 1, n = 3) => split(paths, n).map((p, i) => job(pg, key + i, y0, y1, { x: b.x, needs, order, kind: o.mode === 2 ? 'pencil' : 'brush', steps: p.map(q => S.stroke(pg, q, { ...base, ...o }, speed)) }));
  const line = P('p-line', scrub(b, .55, 120, .6), { mode: 2, src: ['yash', 'pencil'], width: 150, c: ['#22222A'], alpha: .92, fade }, 9000, needs, 0, 3);
  for (const task of line) task.prepare = () => preparePicture('yash');
  const block = P('p-block', scrub(b, -.7, 96, .55), { width: 96, lod: 5, body: 1.1, dry: .22, rag: .22, fade, c: ['#8A5236'] }, 5200, line, 0, 5);
  const form = P('p-form', scrub(b, .35, 50, .56), { width: 50, lod: 2.4, body: .8, dry: .22, rag: .18, fade: [fade[0] - b.h * .03, fade[1] - b.h * .06], c: ['#B0714A'] }, 4700, block, 0, 6);
  P('p-fine', scrub({ ...b, h: b.h * .9 }, -.5, 34, .54), { width: 34, lod: 0, body: .24, dry: 0, rag: .1, fade: [fade[0] - b.h * .05, fade[1] - b.h * .09], c: ['#C98A5E'] }, 4800, form, 0, 9);
}

function work() {
  const el = $('#work'), pg = new Paint.Painting(el, detailed ? C.canvas : C.blue);
  const wet = flood(pg, [C.blue, '#2A44EE', '#1424A8']);
  headings(pg, $$('.paint', el).map(h => ({
    el: h, colors: [C.white, '#FFFFFF', '#FFE489'], needs: wet(at(pg, h).y + at(pg, h).h), rule: '#A9B6FF',
  })));
  if (!detailed) return;
  for (const piece of $$('.piece', el)) {
    const b = at(pg, piece), id = piece.dataset.id;
    const fine = picture(pg, id, $('.shot', piece), piece, wet(b.y + b.h * .7));
    washes(pg, [$('.cap', piece)], C.blue, { tag: id, needs: [fine[0]] });
  }
  washes(pg, $$('.work-top p', el), C.yellow, { tag: 'top', needs: wet(at(pg, $('.work-top', el)).y + 200) });
  $$('.apps h3, .apps li', el).forEach((item, i) => {
    const b = at(pg, item);
    washes(pg, [item], C.yellow, { tag: 'app' + i, needs: wet(b.y + b.h) });
  });
}
function story() {
  const el = $('#story'), pg = new Paint.Painting(el, C.canvas), hs = $$('.paint', el);
  headings(pg, hs.map(h => ({ el: h, colors: [C.red, C.redLight, C.redDeep] })));
  const rows = $$('.year', el).map(y => at(pg, y)), H = rows[0].h, w = pg.w, gap = rows.length > 1 ? rows[1].y - rows[0].y : 240, pts = [], R = gap / 2, far = Math.max(R * .55, w * .04);
  rows.forEach((r, i) => {
    const y = r.y + H / 2, dir = i % 2 ? -1 : 1, a = dir > 0 ? far + R * .4 : w - far - R * .4, b = w - a, n = Math.max(6, Math.min(24, Math.round(Math.abs(b - a) / 26))), gapX = Math.abs(b - a) / n;
    // keep the points evenly spaced, or the curve kinks where the spacing jumps
    if (!i) for (let x = -H; x < a - gapX * .5; x += gapX) pts.push([x, y]);
    for (let k = 0; k <= n; k++) { const q = k / n; pts.push([a + (b - a) * q, y + Math.sin(q * 10 + i) * H * .035 * Math.sin(q * Math.PI)]); }
    if (i < rows.length - 1) for (let k = 1; k < 16; k++) { const t = k / 16 * Math.PI; pts.push([b + dir * Math.sin(t) * R * .62, y + R * (1 - Math.cos(t))]); }
    else for (let x = gapX; x < far + R + H + gapX; x += gapX) pts.push([b + dir * x, y]);
  });
  let line; const make = () => line = line || new Paint.Stroke(pg, pts, { mode: 3, width: H * 1.02, body: 1.25, dry: 0, rag: .1, pal: [C.blue, C.green, C.red, C.rose, C.violet, C.blue], c: [C.blue] });
  const L = make().len, per = rows.map((r, i) => i === rows.length - 1 ? 1 : ((r.y - rows[0].y) / gap * (w - 2 * far + R * 1.6) + w - far * .5) / L); let prev = [];
  const cols = [C.blue, C.green, C.red, C.rose, C.violet];
  const items = $$('li', el);
  rows.forEach((r, i) => {
    const start = detailed ? (i ? rows[i - 1].y : r.y) : r.y - H;
    const t = job(pg, 'story-band' + i, start, r.y + H, {
      animate: true, agent: detailed ? undefined : 0, needs: prev, x: i % 2 ? pg.w : 0,
      steps: [S.part(pg, make, Math.min(1, per[i]), 2300, cols[i], H * 1.02)],
    });
    prev = [t];
    if (detailed) washes(pg, $$('.year, .tale', items[i]), cols[i], { tag: 'y' + i, order: 1, needs: prev });
  });
}
let easel;
function play() {
  const el = $('#paint-me'), pg = new Paint.Painting(el, C.canvas), wet = flood(pg, [C.yellow, '#FFD02E', '#FFAE12'], { toEdge: true }), hs = $$('.paint', el), all = wet(1e9);
  headings(pg, hs.map(h => ({ el: h, colors: [C.blue, C.blueLight, C.blueDeep], needs: wet(at(pg, h).y + at(pg, h).h) })));
  if (detailed) washes(pg, $$('.play-side > p, .play-acts', el), C.blue, { needs: all });
  const box = $('.easel', el);
  easel = { pg, ...framed(pg, 'front', box, box, all, 'easel') };
  $$('.tubes button', el).forEach((b, i) => { const r = at(pg, b), cx = r.x + r.w / 2, cy = r.y + r.h / 2, q = r.w / 62, p = []; for (let k = 0; k < 34; k++) p.push([cx + Math.cos(k * .42) * k * .52 * q, cy + Math.sin(k * .42) * k * .52 * q]); job(pg, `tube${i}`, r.y, r.y + r.h, { x: r.x + pg.x, order: 2, needs: all, steps: [S.stroke(pg, p, { width: 23 * q, c: TUBES[i].slice(1), body: 2.1, dry: 0, rag: .16 }, 420)] }); });
}
function hello() {
  const el = $('#hello'), pg = new Paint.Painting(el, C.yellow);
  const labels = $$('h2 .paint, .hello-foot > *', el).map(e => at(pg, e));
  const accents = [];
  // Generate the sunset only on approach. Its layers share one static background.
  const sky = job(pg, 'sunset', 0, pg.h, {
    run() {
      const plan = sunsetPlan(pg.w, pg.h);
      const details = plan.top.filter(q => !q.pts.some(([x,y]) => labels.some(b =>
        x > b.x - 26 && x < b.x + b.w + 26 && y > b.y - 14 && y < b.y + b.h + 14)));
      const highlights = details.filter(q => q.pts[0][1] < plan.sun.y && q.o.width < plan.sun.r * .19).slice(0, 4);
      for (const q of [...plan.base.flat(), ...plan.mid, ...details]) {
        if (highlights.includes(q)) {
          accents.push(S.stroke(pg, q.pts, q.o, 480));
        } else {
          const stroke = new Paint.Stroke(pg, q.pts, q.o);
          stroke.paintTo(stroke.len);
        }
      }
    },
  });
  headings(pg, $$('h2 .paint', el).map(h => ({
    el: h, colors: [C.white, '#FFFFFF', '#FFE489'], needs: [sky], rule: '#FFFFFF',
  })));
  job(pg, 'sunset-highlights', pg.h * .35, pg.h * .55, {
    animate: true, needs: [sky], steps: accents, x: pg.w * .73,
  });
}

/* ---- build, and rebuild when the window changes ---------------------- */
let width = 0, introStart = 0;
function build(replay = false) {
  width = root.clientWidth;
  // A replay must leave the visitor's painting and the easel controls intact.
  const nextDetailed = !SITE.mobile.matches;
  const keep = replay && detailed === nextDetailed && easel.sketch.every(t => t.done) ? easel.pg : null;
  if (keep) Crew.tasks.filter(t => t.pg === keep).forEach(Crew.instant);
  if (detailed !== nextDetailed) finished.clear();
  detailed = nextDetailed;
  root.classList.toggle('detailed', detailed);
  for (const el of $$('.wash')) {
    if (keep?.el.contains(el)) continue;
    el.classList.remove('wash');
    el.style.removeProperty('--w');
  }
  live = null;
  Paint.clear(keep);
  Crew.reset(keep);
  Paint.resize();
  Brushes.resize();
  hero();
  work();
  story();
  if (!keep) play();
  hello();
  if (detailed) {
    Crew.hire('wide', 1);
    Crew.hire('pencil', 3);
  }
  Crew.hire('brush', SITE.brushes);
  Crew.tasks.filter(t => t.redo).forEach(Crew.instant);
  Crew.update(0);
  Paint.render();
  header();
  introStart = !detailed && scrollY < $('#home').offsetHeight ? performance.now() : 0;
}
let timer;
function scheduleBuild() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (root.clientWidth !== width || detailed === SITE.mobile.matches || innerWidth > 820) build();
  }, 220);
}
addEventListener('resize', scheduleBuild);
SITE.mobile.addEventListener('change', scheduleBuild);
for (const cv of [$('#paint'), $('#brushes')]) {
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); flat(); }, {once:true});
}

let skipped = false;
function setMotion() {
  const reduced = motion.matches && !qs.has('motion');
  Crew.state.still = reduced || skipped;
  root.classList.toggle('still', reduced);
  $('#skip-animation').hidden = skipped;
  if (Crew.state.still) tour = false;
}
function skip() {
  skipped = true;
  setMotion();
  Crew.update(0);
  Paint.render();
  Brushes.draw([]);
  $('#again').focus({ preventScroll: true });
}
function again() {
  skipped = false;
  tour = false;
  setMotion();
  finished.clear();
  scrollTo({ top: 0, behavior: 'instant' });
  build(true);
}

/* ---- your turn ------------------------------------------------------- */
const mine = new Crew.Agent('brush'); Object.assign(mine, { kind: 'flat', handle: '#B3201A', tip: '#17161A', on: false, z: 26 });
let live = null, trail = [];
const box = $('.easel'), local = e => [e.pageX - easel.pg.x, e.pageY - easel.pg.y], brushW = () => +$('#size').value * Math.min(1, innerWidth / 900 + .3);
box.addEventListener('pointerenter', e => { mine.on = true; mine.x = e.pageX; mine.y = e.pageY; });
box.addEventListener('pointerleave', () => { if (!live) mine.on = false; });
box.addEventListener('pointerdown', e => {
  if (live || !easel || !easel.sketch.every(task => task.done)) return; box.setPointerCapture(e.pointerId); mine.on = true; trail = [local(e)]; mine.tx = e.pageX; mine.ty = e.pageY;
  live = new Paint.Stroke(easel.pg, [trail[0], [trail[0][0] + .5, trail[0][1]]], { width: brushW(), c: TUBES[tube].slice(1), body: 1.35, dry: 0, rag: .16, clip: easel.rect, live: true });
});
box.addEventListener('pointermove', e => {
  mine.tx = e.pageX; mine.ty = e.pageY; if (!live) return;
  for (const q of [...(e.getCoalescedEvents?.() || []), e]) { const p = local(q), l = trail[trail.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 5) trail.push([l[0] + (p[0] - l[0]) * .75, l[1] + (p[1] - l[1]) * .75]); }
});
const lift = e => {
  if (live) {
    const end = local(e);
    if (trail.length < 2 && Math.hypot(end[0] - trail[0][0], end[1] - trail[0][1]) < 2) {
      const half = live.o.width * .22;
      trail = [[end[0] - half,end[1]], [end[0] + half, end[1]]];
    } else trail.push(end);
    const u = live.u;
    live.setPath(trail.length > 3 ? Paint.curve(trail) : trail);
    live.u = Math.min(u, live.len);
    live.paintTo(live.len);
  }
  live = null; if (e.pointerType === 'touch') mine.on = false; }; box.addEventListener('pointerup', lift); box.addEventListener('pointercancel', lift);
function minePaint(dt) {
  if (!mine.on) return; const px = mine.x, py = mine.y, k = 1 - Math.exp(-dt * 26);
  if (live && trail.length > 1) { const u = live.u; live.setPath(trail.length > 3 ? Paint.curve(trail) : trail); live.u = Math.min(u, live.len); live.paintTo(live.len - live.o.width * .12); }
  mine.x += ((mine.tx ?? mine.x) - mine.x) * k; mine.y += ((mine.ty ?? mine.y) - mine.y) * k; mine.z += ((live ? 0 : 26) - mine.z) * k; mine.size += (Math.max(9, brushW() * .84) - mine.size) * k; mine.len = mine.length(mine.size); mine.paint = TUBES[tube][1]; mine.load = .72;
  const vx = (mine.x - px) / dt, vy = (mine.y - py) / dt; mine.vx += (vx - mine.vx) * .3; mine.vy += (vy - mine.vy) * .3; const v = Math.hypot(mine.vx, mine.vy), B = live ? mine.len * .16 * Math.min(1, v / 500) : 0;
  mine.bx += ((v > 5 ? mine.vx / v * B : 0) - mine.bx) * .3; mine.by += ((v > 5 ? mine.vy / v * B : 0) - mine.by) * .3;
  if (v > 60) { const r = Math.atan2(mine.vy, mine.vx), d = ((r - mine.roll) % Math.PI + Math.PI * 1.5) % Math.PI - Math.PI / 2; mine.roll += d * .25; }
  if (live) Crew.state.press += Math.min(2, v / 400);
}
$('#wipe').addEventListener('click', () => {
  for (const task of [...easel.prime, ...easel.sketch]) {
    task.done = false;
    task.steps.forEach(step => step.live = null);
    finished.delete(task.key);
  }
  easel.sketch.forEach(Crew.instant);
});
$('#save').addEventListener('click', () => {
  if (!easel || !easel.sketch.every(task => task.done)) return;
  const [x,y,w,h] = easel.rect;
  download(Paint.snapshot(easel.pg, x,y,w,h,1400 / w));
});

/* ---- controls --------------------------------------------------------- */
let tour = qs.has('tour');
setMotion();
$('#skip-animation').onclick = skip;
$('#again').onclick = again;
addEventListener('keydown', e => {
  if ($('#viewer').open || e.metaKey || e.ctrlKey || e.altKey || e.target.matches('input')) return;
  const k = e.key.toLowerCase();
  if (k === 'm') Sound.toggle();
  else if (k === 'r') again();
  else if (k === 'h') document.body.classList.toggle('clean');
  else if (k === 't' && !Crew.state.still) tour = !tour;
  else if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen();
});
for (const n of ['wheel', 'touchstart', 'pointerdown']) addEventListener(n, () => tour = false, { passive: true });
addEventListener('pointermove', e => { Paint.lamp.tx = e.clientX / innerWidth; Paint.lamp.ty = e.clientY / innerHeight * .8 - .1; }, { passive: true });

/* the hands-free tour waits for the paint, then moves on */
let ty = 0, tv = 0;
function drive(dt) {
  if (!tour) { ty = scrollY; tv = 0; root.classList.remove('touring'); return; }
  root.classList.add('touring'); const max = root.scrollHeight - innerHeight; if (Math.abs(ty - scrollY) > 4) ty = scrollY;
  const want = Crew.waiting() ? 0 : innerHeight * .62; tv += (want - tv) * (1 - Math.exp(-dt * 3)); ty = Math.min(max, ty + tv * dt); scrollTo(0, ty);
  if (ty >= max - 1 && !Crew.waiting()) tour = false;
}
const bar = $('.bar'), secs = $$('main section'), links = $$('.bar nav a'); let lastY = 0;
function header() {
  const y = scrollY; let cur = secs[0]; for (const s of secs) if (s.offsetTop <= y + 60) cur = s;
  bar.classList.toggle('light', cur.dataset.ink === 'light'); bar.classList.toggle('moved', y > 60); if (Math.abs(y - lastY) > 6) { bar.classList.toggle('away', y > lastY && y > innerHeight * .4); lastY = y; }
  links.forEach(a => a.hash === '#' + cur.id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
}

build();
root.classList.replace('loading', 'painting');
addEventListener('scroll', header, { passive: true });
let last = performance.now();
function frame(t) {
  if (root.classList.contains('flat')) return;
  const dt = Math.min(.05, Math.max(.001, (t - last) / 1000)); last = t;
  // Bound the mobile reveal in wall time even on devices that drop frames.
  if (introStart && (t - introStart) * Crew.state.speed >= 2450) {
    Crew.tasks.filter(task => task.pg.el.id === 'home').forEach(Crew.instant);
    introStart = 0;
  }
  drive(dt); Crew.update(dt); minePaint(dt);
  const disabled = !easel.sketch.every(task => task.done);
  if ($('#save').disabled !== disabled) $('#save').disabled = $('#wipe').disabled = disabled;
  Paint.render();
  const list = Crew.agents.filter(a => !Crew.state.still && a.seen).map(a => ({ ...a, y: a.y - scrollY }));
  if (mine.on) list.push({ ...mine, y: mine.y - scrollY });
  list.sort((a, b) => a.y - b.y); Brushes.draw(list); Sound.update(Crew.state.activity, t / 1000); requestAnimationFrame(frame);
}
motion.addEventListener?.('change', setMotion);
requestAnimationFrame(frame);
window.Studio = { build, again, finished };
})().catch(error => {
  console.warn("Could not initialise the animated canvas", error);
  document.documentElement.className = 'flat';
});
