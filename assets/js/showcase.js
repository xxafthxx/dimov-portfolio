// Case-study showcase behaviour: reveals, the perspective stage, pinned page scrolls, galleries and the video facade.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  // Reveals
  const rise = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('visible'); rise.unobserve(e.target); }
  }), { threshold: .12 });
  document.querySelectorAll('.cs-rise').forEach(el => rise.observe(el));

  // Scroll-linked pieces
  const stages = [...document.querySelectorAll('.cs-stage')].map(el => ({ el, parts: el.querySelectorAll('.cs-browser, .cs-phone') }));
  const pins = [...document.querySelectorAll('.cs-pin')].map(el => ({
    el,
    meter: el.querySelector('.cs-pin-meter'),
    layers: [...el.querySelectorAll('.cs-pin-window > *, .cs-phone-screen > *')],
  }));

  function frame() {
    const vh = innerHeight;
    stages.forEach(({ el, parts }) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      const p = reduce ? 1 : clamp((vh - r.top) / (vh * .75));
      parts.forEach(part => part.style.setProperty('--p', p.toFixed(3)));
    });
    pins.forEach(({ el, meter, layers }) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 2) return;
      const sticky = el.firstElementChild;
      const travel = Math.max(1, r.height - sticky.offsetHeight);
      const p = clamp((96 - r.top) / travel);
      meter?.style.setProperty('--p', p.toFixed(3));
      layers.forEach(layer => {
        const win = layer.parentElement.clientHeight;
        if (!win) return;
        const dist = Math.max(0, layer.offsetHeight - win);
        layer.style.transform = `translate3d(0,${(-p * dist).toFixed(1)}px,0)`;
      });
    });
    queued = false;
  }
  let queued = false;
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
  if (stages.length || pins.length) {
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue, { passive: true });
    addEventListener('load', queue);
    document.querySelectorAll('.cs-pin img, .cs-stage img').forEach(img => img.complete || img.addEventListener('load', queue));
    frame();
  }

  // Galleries: arrows, progress and mouse drag
  document.querySelectorAll('.cs-gallery').forEach(gallery => {
    const track = gallery.querySelector('.cs-track');
    const prev = gallery.querySelector('[data-cs-prev]');
    const next = gallery.querySelector('[data-cs-next]');
    const bar = gallery.querySelector('.cs-progress');
    const step = () => (track.querySelector('.cs-slide')?.getBoundingClientRect().width || 400) + 26;
    const update = () => {
      const max = track.scrollWidth - track.clientWidth;
      const g = max > 0 ? track.scrollLeft / max : 1;
      bar?.style.setProperty('--g', Math.max(.06, g).toFixed(3));
      if (prev) prev.disabled = track.scrollLeft < 4;
      if (next) next.disabled = track.scrollLeft > max - 4;
    };
    prev?.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: reduce ? 'auto' : 'smooth' }));
    next?.addEventListener('click', () => track.scrollBy({ left: step(), behavior: reduce ? 'auto' : 'smooth' }));
    track.addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update, { passive: true });
    update();

    let down = false, startX = 0, startLeft = 0, moved = false;
    track.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      down = true; moved = false; startX = e.clientX; startLeft = track.scrollLeft;
    });
    addEventListener('pointermove', e => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 6) { moved = true; track.classList.add('dragging'); }
      if (moved) track.scrollLeft = startLeft - dx;
    });
    addEventListener('pointerup', () => {
      if (!down) return;
      down = false;
      if (moved) {
        track.classList.remove('dragging');
        const s = step();
        track.scrollTo({ left: Math.round(track.scrollLeft / s) * s, behavior: reduce ? 'auto' : 'smooth' });
      }
    });
    // A drag must not also open the lightbox on the screenshot under the pointer.
    track.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  });

  // Video facade: the YouTube player (privacy-enhanced domain) loads only when asked for
  document.querySelectorAll('.cs-video[data-youtube]').forEach(box => {
    const btn = box.querySelector('button');
    btn?.addEventListener('click', () => {
      const id = box.dataset.youtube;
      const frame = document.createElement('iframe');
      frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
      frame.title = box.dataset.title || 'Video';
      frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      frame.allowFullscreen = true;
      box.appendChild(frame);
      box.classList.add('playing');
      btn.remove();
    });
  });
})();
