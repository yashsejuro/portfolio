const select = selector => document.querySelector(selector);
const stage = select("#stage"), flame = select("#gl"), stepper = select(".steps");
const menu = select(".menu"), sheet = select(".paper-scroll");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const compact = matchMedia("(max-width: 820px)");
const navigation = createNavigation();
let active = -2, previousFrame = 0, pendingFrame = 0, renderFire;
let resizeTimer, intro;
S.chromeK = S.reveal = 1;
const sculpture = createCodeSculpture(select("#code-sculpture"));

function showChapter(i) {
  active = i;
  document.body.dataset.active = i;
  const inChapter = i >= 0 && i < chapters.length;
  const home = i === -1;
  lockupEl.inert = cue.inert = !home;
  volEl.inert = i === 8;
  cue.hidden = !home;
  stepper.hidden = !inChapter;
  indexEl.hidden = i === 8;

  chapters.forEach((chapter, n) => {
    chapter.inert = n !== i;
    if (n === i) indexRows[n].setAttribute("aria-current","location");
    else indexRows[n].removeAttribute("aria-current");
  });
  document.querySelectorAll(".nav a").forEach(link => {
    if (+link.dataset.go === (i >= 2 && i <= 5 ? 2 : i)) link.setAttribute("aria-current","location");
    else link.removeAttribute("aria-current");
  });
  if (inChapter) select("#position").textContent = "0" + (i + 1) + " / 08";
}

function paint(now = performance.now()) {
  const dt = Math.min(.12, Math.max(.001, (now - previousFrame) / 1000));
  previousFrame = now;
  if (document.hidden) return;
  VW = innerWidth;
  VH = innerHeight;
  const sp = S.sp = scrollProgress();
  const TV = travel(sp);
  const current = TV.foot > .5 ? 8 : TV.u < .32 ? -1 : TV.live;
  if (current !== active) showChapter(current);
  // Let the sweep carry the backlight over to the next reading side.
  const right = TV.i % 2 ? TV.fe : 1 - TV.fe;
  const intensity = S.reduced ? Number(current !== -1) : sstep(.04,.41,TV.u);
  sculpture.update(intensity, S.reduced);
  stage.style.setProperty("--chapter", intensity.toFixed(3));
  stage.style.setProperty("--lit-side", (20 + 60 * (S.reduced ? Number(current % 2 === 0) : right)).toFixed(2) + "%");
  const edge = renderChrome(TV, sp, now / 1000, dt);
  revealRelief(TV, TV.f ? edge.front : 0, S.reduced);
  flame.hidden = !edge.fire || S.reduced;
  if (!flame.hidden) {
    renderFire ??= createFire(flame);
    renderFire(edge.front, edge.direction, now / 1000);
  }
  const shift = S.reduced ? 0 : sp * 100;
  lattice.style.transform = `translate3d(0,${-shift}px,0) scale(${1 + shift * .0018})`;
  if (!S.reduced && (!flame.hidden || TV.foot > .04)) wake();
}
function wake() {
  if (pendingFrame || document.hidden) return;
  pendingFrame = requestAnimationFrame(time => { pendingFrame = 0; paint(time); });
}

function closeMenu() {
  bar.classList.remove("open");
  menu.setAttribute("aria-expanded", "false");
}
menu.addEventListener("click", () => {
  if (bar.classList.contains("open")) return closeMenu();
  bar.classList.add("open");
  menu.setAttribute("aria-expanded","true");
  if (!S.reduced) gsap.fromTo(".nav a", {y: 5, opacity: .35},
    {y: 0, opacity: 1, duration: .22, stagger: .025, overwrite: true, clearProps:"transform,opacity"});
  select(".nav a").focus({preventScroll:true});
});
document.addEventListener("pointerdown", e => { if (!bar.contains(e.target)) closeMenu(); });
bar.addEventListener("focusout", e => { if (!bar.contains(e.relatedTarget)) closeMenu(); });
compact.addEventListener("change", closeMenu);
select("#prev").onclick = () => navigation.go(active - 1);
select("#next").onclick = () => navigation.go(active + 1);
document.addEventListener("keydown", event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const key = event.key;
  if (bar.classList.contains("open")) {
    if (key === "Escape") { closeMenu(); menu.focus(); }
    return;
  }
  if (active === 8) {
    // Keep the sheet's own scrolling available on short screens.
    if (key === "End" || key === "ArrowRight") {
      event.preventDefault();
      if (key === "End") sheet.scrollTop = sheet.scrollHeight;
      return;
    }
    if (key === "ArrowDown" || key === "PageDown" ||
       (sheet.scrollTop > 0 && (key === "ArrowUp" || key === "PageUp"))) return;
  }
  const targets = {Home:-1, End:8, PageDown:active+1, PageUp:active-1,
    ArrowDown:active+1, ArrowUp:active-1, ArrowRight:active+1, ArrowLeft:active-1};
  if (Object.hasOwn(targets, key)) {
    event.preventDefault();
    navigation.go(targets[key]);
  }
});

function remeasure() {
  lockupEl._w0 = -1;
  chapUI.forEach(ui => { ui._gk = null; });
  buildCopy();
  sculpture.resize();
  wake();
}
addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  navigation.restore();
  resizeTimer = setTimeout(() => { projectLattice(); if (waveTile) projectRelief(); remeasure(); }, 140);
});
document.addEventListener("visibilitychange", wake);
sheet.addEventListener("scroll", wake, {passive:true});
document.fonts.ready.then(remeasure);
reduced.addEventListener("change", () => {
  S.reduced = reduced.matches;
  intro?.progress(1);
  navigation.go(active, false);
  wake();
});

sculpture.resize();
paint();
projectLattice();
function prepareChapters() {
  if (!("requestIdleCallback" in window)) return;
  requestIdleCallback(() => {
    if (document.hidden) return;
    if (!waveTile) projectRelief();
    if (!S.reduced) renderFire ??= createFire(flame);
  });
}
if (!S.reduced && active === -1) {
  intro = gsap.timeline({defaults:{ease:"power3.out"}, onComplete:prepareChapters});
  intro.from(".lk-mark", {clipPath:"inset(0 100% 0 0)", duration:.76, clearProps:"clipPath"})
    .from(".byline, .lk-line, .intro, .cta", {y:9, opacity:0, stagger:.06, duration:.52, clearProps:"transform,opacity"}, .09)
    .from(sculpture.pose, {press:1, duration:1, ease:"power2.inOut", onUpdate:sculpture.draw}, 0)
    .from("#code-sculpture", {y:16, duration:1.1, clearProps:"transform"},0);
} else prepareChapters();
document.body.dataset.ready = "true";
