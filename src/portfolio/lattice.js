// The original panel opening, strip dimensions and miter cuts (Kibori 5b).
// Project the actual faces into a cached canvas. No image assets or 3D library.
const lattice = document.querySelector("#lattice");
const strips = buildKumiko(4.55 - 2 * .115, 3.05 - 2 * .115, .360, .021, .068);

function projectLattice() {
  const width = lattice.clientWidth, height = lattice.clientHeight;
  const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(3400000 / (width * height)));
  lattice.width = Math.round(width * ratio);
  lattice.height = Math.round(height * ratio);
  const ctx = lattice.getContext("2d");
  ctx.scale(ratio, ratio);
  const scale = Math.max(width / 3.06, height / 1.95);
  const perspective = (p, z = 0) => {
    const depth = 5 - p.x * .30 - p.y * .06 - z;
    return [width / 2 + scale * (.94 * p.x - .34 * z) * 5 / depth,
            height / 2 - scale * (p.y - .08 * p.x + .12 * z) * 5 / depth];
  };
  const path = points => {
    ctx.beginPath();
    for (const [x,y] of points) ctx.lineTo(x,y);
    ctx.closePath();
  };
  const face = (points, fill, edge) => {
    path(points);
    ctx.fillStyle = fill;
    ctx.fill();
    if (edge) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = .65;
      ctx.stroke();
    }
  };
  // Backlight and the original distinction between structural members and
  // thin spokes. Render backs, cut edges, and front faces in separate passes.
  const paper = ctx.createLinearGradient(0, 0, width * .35, height);
  paper.addColorStop(0, "#db7335");
  paper.addColorStop(.45, "#ffd58b");
  paper.addColorStop(.65, "#f7ab5c");
  paper.addColorStop(1, "#b45c28");
  ctx.fillStyle = paper;
  ctx.fillRect(0,0,width,height);
  const parts = strips.map(({poly, u, structural}, i) => {
    const back = poly.map(p => perspective(p, -.034));
    const front = poly.map(p => perspective(p, .034));
    const seed = (Math.imul(i + 1,2654435761) >>> 0) / 4294967295;
    return {front,back,u,seed,structural};
  }).filter(({front}) => front.some(([x,y]) => x >= -scale*.45 && y >= -scale*.45 &&
    x <= width+scale*.45 && y <= height+scale*.45));
  ctx.shadowBlur = 11 * ratio;
  ctx.shadowColor = "#431401db";
  for (const {back} of parts) face(back, "#421900");
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  for (const {back,front} of parts) {
    for (let j = 0; j < front.length; j++) {
      const k = (j + 1) % front.length;
      const [x,y] = front[j], [x1,y1] = front[k];
      const dx = x1 - x, dy = y1 - y;
      if (dx*(back[j][1]-y) - dy*(back[j][0]-x) < 0) continue;
      const t = Math.hypot(dx,dy) || 1;
      const bright = .5 + .5 * (dx*.72 - dy*.68)/t;
      const light = ctx.createLinearGradient(x,y,...back[j]);
      light.addColorStop(0, `hsl(24 70% ${13 + 12 * bright}%)`);
      light.addColorStop(1, `hsl(29 85% ${28 + 29 * bright}%)`);
      face([front[j],front[k],back[k],back[j]],light,"#8e431750");
    }
  }
  for (const {front,u,seed,structural} of parts) {
    const l = (structural ? 9 : 12) + 5 * seed + 3 * u.y;
    face(front, `hsl(24 54% ${l}%)`, "#150805dd");
    for (let i=0;i<front.length;i++) {
      const [x,y] = front[i], [a,b] = front[(i+1)%front.length];
      if (a - x < (b-y)*.36) continue;
      ctx.strokeStyle = "rgba(255,184,101,.41)";
      ctx.lineWidth = .7; ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(a,b); ctx.stroke();
    }
  }
  // Fine paper grain, drawn once per size with the source sheet's PRNG.
  const image = ctx.getImageData(0,0,lattice.width,lattice.height);
  let seed = 0x9e3779b9;
  for (let i=0; i<image.data.length; i+=4) {
    seed = (Math.imul(seed,1664525)+1013904223) | 0;
    const grain = ((seed >>> 24) - 128) / 9;
    image.data[i] += grain; image.data[i+1] += grain; image.data[i+2] += grain;
  }
  ctx.putImageData(image,0,0);
}
