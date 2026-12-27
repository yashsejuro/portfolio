import gsap from 'gsap';

const root = document.documentElement;
const mm = gsap.matchMedia();

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function setupViewer(viewer) {
  if (!viewer) return {};
  let closing = false;

  const openTween = () => {
    gsap.killTweensOf(viewer);
    gsap.fromTo(
      viewer,
      { opacity: 0, scale: 0.96, y: 12 },
      { opacity: 1, scale: 1, y: 0, duration: 0.28, ease: 'power3.out', clearProps: 'transform,opacity' }
    );
  };

  const closeViewer = target => {
    if (target !== viewer || !viewer.open || closing) return false;
    closing = true;
    gsap.killTweensOf(viewer);
    gsap.to(viewer, {
      opacity: 0,
      scale: 0.97,
      y: 8,
      duration: 0.18,
      ease: 'power2.in',
      onComplete: () => {
        viewer.close();
        gsap.set(viewer, { clearProps: 'transform,opacity' });
        closing = false;
      },
    });
    return true;
  };

  const swapPreview = (image, applyUpdate) => {
    if (!image) {
      applyUpdate();
      return;
    }
    gsap.killTweensOf(image);
    gsap.to(image, {
      opacity: 0,
      duration: 0.12,
      ease: 'power1.out',
      onComplete: () => {
        applyUpdate();
        const reveal = () => gsap.to(image, { opacity: 1, duration: 0.22, ease: 'power2.out', clearProps: 'opacity' });
        if (typeof image.decode === 'function') image.decode().catch(() => {}).finally(reveal);
        else reveal();
      },
    });
  };

  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.attributeName === 'open' && viewer.open) openTween();
    }
  });
  observer.observe(viewer, { attributes: true, attributeFilter: ['open'] });

  const onCancel = event => {
    if (!closing) {
      event.preventDefault();
      closeViewer(viewer);
    }
  };
  const onClose = () => {
    closing = false;
    gsap.killTweensOf(viewer);
    gsap.set(viewer, { clearProps: 'transform,opacity' });
  };
  viewer.addEventListener('cancel', onCancel);
  viewer.addEventListener('close', onClose);

  return {
    closeViewer,
    swapPreview,
    cleanup: () => {
      observer.disconnect();
      viewer.removeEventListener('cancel', onCancel);
      viewer.removeEventListener('close', onClose);
    },
  };
}

function setupControls() {
  const cleanups = [];
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

  if (finePointer) {
    for (const button of document.querySelectorAll('.button')) {
      button.style.transition = 'background .2s';
      const moveX = gsap.quickTo(button, 'x', { duration: 0.28, ease: 'power3.out' });
      const moveY = gsap.quickTo(button, 'y', { duration: 0.28, ease: 'power3.out' });

      const onMove = event => {
        const rect = button.getBoundingClientRect();
        const dx = (event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
        const dy = (event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
        moveX(clamp(dx * 5, -5, 5));
        moveY(clamp(dy * 4, -4, 4));
      };
      const onLeave = () => {
        moveX(0);
        moveY(0);
        gsap.to(button, { scale: 1, duration: 0.25, ease: 'power2.out', clearProps: 'scale' });
      };
      const onDown = () => gsap.to(button, { scale: 0.96, duration: 0.12, ease: 'power2.out' });
      const onUp = () => gsap.to(button, { scale: 1, duration: 0.28, ease: 'back.out(2)', clearProps: 'scale' });

      button.addEventListener('pointermove', onMove);
      button.addEventListener('pointerleave', onLeave);
      button.addEventListener('pointerdown', onDown);
      button.addEventListener('pointerup', onUp);

      cleanups.push(() => {
        button.removeEventListener('pointermove', onMove);
        button.removeEventListener('pointerleave', onLeave);
        button.removeEventListener('pointerdown', onDown);
        button.removeEventListener('pointerup', onUp);
        button.style.removeProperty('transition');
        gsap.set(button, { clearProps: 'transform' });
      });
    }
  }

  const tubes = document.querySelector('.tubes');
  if (tubes) {
    const onTubeClick = event => {
      const button = event.target.closest('button');
      if (!button) return;
      gsap.fromTo(button, { scale: 0.88 }, { scale: 1, duration: 0.32, ease: 'back.out(2.4)', clearProps: 'transform' });
    };
    tubes.addEventListener('click', onTubeClick);
    cleanups.push(() => tubes.removeEventListener('click', onTubeClick));
  }

  const tray = document.querySelector('.tray');
  if (tray) {
    const onTrayClick = event => {
      const button = event.target.closest('button');
      if (!button) return;
      gsap.fromTo(button, { scale: 0.92 }, { scale: 1, duration: 0.24, ease: 'power2.out', clearProps: 'transform' });
    };
    tray.addEventListener('click', onTrayClick);
    cleanups.push(() => tray.removeEventListener('click', onTrayClick));
  }

  return () => cleanups.forEach(fn => fn());
}

function setupFlatFallback() {
  let activated = false;
  let io;

  const activate = () => {
    if (activated || !root.classList.contains('flat') || !root.classList.contains('interactive')) return;
    activated = true;

    const heroItems = document.querySelectorAll('.hero .sun, .hero .portrait, .hero-left, .hero-right');
    gsap.from(heroItems, {
      opacity: 0,
      y: 16,
      duration: 0.45,
      stagger: 0.06,
      ease: 'power3.out',
      clearProps: 'transform,opacity',
    });

    const targets = [...document.querySelectorAll('.piece, .apps li, .story li, .hello-foot')];
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(
        entries => {
          const entering = [];
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            io.unobserve(entry.target);
            entering.push(entry.target);
          }
          if (entering.length) {
            gsap.from(entering, {
              opacity: 0,
              y: 18,
              duration: 0.45,
              stagger: 0.06,
              ease: 'power2.out',
              clearProps: 'transform,opacity',
            });
          }
        },
        { threshold: 0.1 }
      );
      for (const el of targets) {
        if (el.getBoundingClientRect().top > innerHeight * 0.95) io.observe(el);
      }
    }
  };

  const observer = new MutationObserver(activate);
  observer.observe(root, { attributes: true, attributeFilter: ['class'] });
  activate();

  return () => {
    observer.disconnect();
    io?.disconnect();
  };
}

mm.add('(prefers-reduced-motion: no-preference)', () => {
  const viewerApi = setupViewer(document.querySelector('#viewer'));
  const cleanupControls = setupControls();
  const cleanupFlat = setupFlatFallback();

  window.Enhance = {
    closeViewer: viewerApi.closeViewer,
    swapPreview: viewerApi.swapPreview,
  };

  return () => {
    delete window.Enhance;
    viewerApi.cleanup?.();
    cleanupControls();
    cleanupFlat();
  };
});
