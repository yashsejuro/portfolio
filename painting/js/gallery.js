// All cards remain ordinary links without scripting. A larger view works with
// taps and the keyboard, even when the painting engine is unavailable.
(() => {
  const viewer = document.querySelector('#viewer');
  const preview = viewer.querySelector('.preview');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pieces = [...document.querySelectorAll('.piece')];

  function stop(piece) {
    piece.classList.remove('playing');
    piece.querySelector('video')?.pause();
  }

  for (const piece of pieces) {
    const shot = piece.querySelector('.shot');
    const video = shot.querySelector('video');
    const title = piece.querySelector('h3').textContent;
    let waiting = false;
    function showDetail() {
      if (reduced.matches || viewer.open || waiting) return;
      waiting = true;
      // Visitors may move onto a card before the brushes are finished.
      const reveal = async () => {
        if (!waiting) return;
        if (!document.documentElement.classList.contains('flat') &&
            !piece.querySelector('.cap').classList.contains('washed')) {
          requestAnimationFrame(reveal);
          return;
        }
        if (video) {
          video.currentTime = 0;
          try { await video.play(); } catch { return; }
        }
        if (waiting && !viewer.open) piece.classList.add('playing');
      };
      reveal();
    }
    function leave() { waiting = false; stop(piece); }
    shot.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') showDetail(); });
    shot.addEventListener('pointerleave', leave);
    shot.addEventListener('focus', () => { if (shot.matches(':focus-visible')) showDetail(); });
    shot.addEventListener('blur', leave);

    shot.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !viewer.showModal) return;
      e.preventDefault();
      leave();
      viewer.querySelector('h2').textContent = title;
      const image = shot.querySelector('img');
      if (video) {
        const full = document.createElement('video');
        full.controls = full.playsInline = true;
        full.poster = image.src;
        full.src = shot.href;
        preview.replaceChildren(full);
        full.play().catch(() => {}); // Native controls remain available.
      } else {
        const full = new Image();
        const next = document.createElement('button');
        const detail = shot.querySelector('.detail');
        let second = false;
        next.className = 'link';
        next.type = 'button';
        const applyUpdate = () => {
          full.src = second ? detail.src : image.src;
          full.alt = title + (second ? ' detail' : ' overview');
          next.textContent = second ? 'Show overview' : 'Show detail';
        };
        next.onclick = () => {
          second = !second;
          if (window.Enhance?.swapPreview) window.Enhance.swapPreview(full, applyUpdate);
          else applyUpdate();
        };
        applyUpdate();
        preview.replaceChildren(full, next);
      }
      viewer.showModal();
    });
  }
  const closeDialog = () => {
    if (!window.Enhance?.closeViewer?.(viewer)) viewer.close();
  };
  viewer.querySelector('#close').onclick = closeDialog;
  viewer.addEventListener('click', e => {
    if (e.target !== viewer) return;
    const r = viewer.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeDialog();
  });
  viewer.addEventListener('close', () => {
    preview.querySelector('video')?.pause();
    preview.replaceChildren();
  });
})();
