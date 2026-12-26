// Inside Kibori's glide controller. Wheel, touch and GSAP use the same timeline.
const stops = [0, ...chapters.map((_, i) => i * (DWELL + MOVE) + DWELL * 0.80), SPAN];
let settleTimer, lastStop = 0, touched = false;

function go(chapter, focus = true) {
  clearTimeout(settleTimer);
  settleTimer = 0;
  stopGlide();
  closeMenu();
  const target = Math.max(0, Math.min(9, chapter + 1));
  const end = stops[target];
  const cursor = { u: scrollProgress() * SPAN, smoke: 0 };
  const distance = Math.abs(end - cursor.u);
  const finish = () => {
    lastStop = target;
    S.glideTo = S.glideHide = -1;
    setVeil(0);
    scrollTo(0, yFor(end));
    paint();
    glide = null;
    if (focus) {
      const heading = target === 0 ? lockupEl.querySelector("h1")
        : target === 9 ? footEl.querySelector("h2") : chapters[target - 1].querySelector("h2");
      heading.focus({ preventScroll: true });
    }
  };
  if (target === 9 && lastStop !== 9) sheet.scrollTop = 0;
  if (S.reduced || distance < 0.003) return finish();

  glide = gsap.timeline({
    onUpdate() {
      setVeil(cursor.smoke);
      scrollTo(0, yFor(cursor.u));
    },
    onComplete: finish,
  });
  if (distance > 2.55) {
    // Hide intervening stations under the original smoke veil.
    const dir = Math.sign(end - cursor.u);
    if (target > 0 && target < 9) { S.glideTo = target - 1; S.glideHide = S.glideTo - dir; }
    const approach = end - dir * (target === 0 ? 0.55 : target === 9 ? 1.15 : dir > 0 ? 1.83 : 0.99);
    glide.to(cursor, { smoke: 1, duration: .19, ease: "power2.in" })
      .set(cursor, { u: approach })
      .to(cursor, { smoke: 0, duration: .29, ease: "power1.out" })
      .to(cursor, { u: end, duration: .65, ease: "power1.inOut" }, "<");
  } else {
    glide.to(cursor, { u: end, duration: Math.min(.8, .25 + distance * .27), ease: "power2.inOut" });
  }
}

function restore() {
  // A glide already projects its destination against the live viewport.
  // Mobile browser bars also resize while a swipe is still settling.
  if (glide || touched || settleTimer) return;
  scrollTo(0, yFor(stops[lastStop]));
  wake();
}
function settle() {
  settleTimer = 0;
  if (glide || touched || document.hidden) return;
  const u = scrollProgress() * SPAN;
  let closest = 0;
  for (let i = 1; i < stops.length; i++) {
    if (Math.abs(stops[i] - u) < Math.abs(stops[closest] - u)) closest = i;
  }
  const delta = u - stops[lastStop];
  if (closest === lastStop && Math.abs(delta) > Math.min(.095, 70 / innerHeight)) closest += Math.sign(delta);
  if (Math.abs(stops[closest] - u) < 0.003) { lastStop = closest; return; }
  go(closest - 1, false);
}
function scheduleSettle() {
  clearTimeout(settleTimer);
  if (!glide) settleTimer = setTimeout(settle, 155);
}
addEventListener("scroll", () => { wake(); scheduleSettle(); }, {passive:true});
addEventListener("touchstart", () => { touched = true; }, {passive:true});
for (const event of ["touchend", "touchcancel"]) {
  addEventListener(event, () => { touched = false; scheduleSettle(); }, {passive:true});
}
document.addEventListener("click", event => {
  const link = event.target.closest("[data-go]");
  if (!link) return;
  event.preventDefault();
  const dest = link.dataset.go;
  go(dest === "top" ? -1 : dest === "contact" ? 8 : Number(dest));
});
