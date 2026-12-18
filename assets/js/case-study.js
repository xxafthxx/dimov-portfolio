const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(pointer:fine)').matches;

const reveals = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('visible');
    reveals.unobserve(entry.target);
  });
}, { threshold: .12 });
document.querySelectorAll('.case-reveal').forEach(el => reveals.observe(el));

const progress = document.querySelector('.case-progress i');
let queued = false;
function onScrollFrame(){
  const max = Math.max(document.documentElement.scrollHeight - innerHeight, 1);
  progress?.style.setProperty('transform', `scaleX(${Math.min(scrollY / max, 1)})`);
  queued = false;
}
addEventListener('scroll', () => {
  if (!queued){ queued = true; requestAnimationFrame(onScrollFrame); }
}, {passive:true});
onScrollFrame();

const navLinks = [...document.querySelectorAll('.chapter-nav a')];
const chapters = [...document.querySelectorAll('.case-chapter[id]')];
if (chapters.length) {
  const chapterObserver = new IntersectionObserver(entries => {
    const visible = entries.filter(e => e.isIntersecting).sort((a,b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (!visible) return;
    navLinks.forEach(link => link.classList.toggle('active', link.getAttribute('href') === `#${visible.target.id}`));
  }, { rootMargin:'-25% 0px -58% 0px', threshold:[0,.2,.5] });
  chapters.forEach(ch => chapterObserver.observe(ch));
}

if (!reduceMotion && finePointer) {
  const art = document.querySelector('.case-hero-art');
  const browser = document.querySelector('.case-browser');
  if (art && browser) {
    art.addEventListener('pointermove', event => {
      const rect = art.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - .5;
      const y = (event.clientY - rect.top) / rect.height - .5;
      browser.style.transform = `rotateY(${-5 + x * 8}deg) rotateX(${2 - y * 6}deg) rotateZ(1deg) translate3d(${x * 10}px,${y * 8}px,18px)`;
    });
    art.addEventListener('pointerleave', () => browser.style.transform = '');
  }
}

// 2fit real-screen motion: subtle depth in the hero and scroll drift for screenshot layers.
const fitStage = document.querySelector('[data-fit-stage]');
if (fitStage && !reduceMotion && finePointer) {
  const fitDepthLayers = [...fitStage.querySelectorAll('[data-fit-depth]')];
  fitStage.addEventListener('pointermove', event => {
    const rect = fitStage.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width - .5;
    const ny = (event.clientY - rect.top) / rect.height - .5;
    fitDepthLayers.forEach(layer => {
      const depth = Number(layer.dataset.fitDepth || 1);
      layer.style.setProperty('--fit-x', `${nx * 18 * depth}px`);
      layer.style.setProperty('--fit-y', `${ny * 13 * depth}px`);
    });
  });
  fitStage.addEventListener('pointerleave', () => {
    fitDepthLayers.forEach(layer => {
      layer.style.setProperty('--fit-x', '0px');
      layer.style.setProperty('--fit-y', '0px');
    });
  });
}

const fitShiftItems = [...document.querySelectorAll('[data-fit-shift]')];
if (fitShiftItems.length && !reduceMotion) {
  let fitShiftQueued = false;
  const updateFitShift = () => {
    const viewportMid = innerHeight * .5;
    fitShiftItems.forEach(el => {
      const rect = el.getBoundingClientRect();
      if (rect.bottom < -150 || rect.top > innerHeight + 150) return;
      const strength = Number(el.dataset.fitShift || .1);
      const itemMid = rect.top + rect.height * .5;
      const offset = Math.max(-1, Math.min(1, (itemMid - viewportMid) / innerHeight));
      el.style.setProperty('--fit-scroll-shift', `${offset * strength * -85}px`);
    });
    fitShiftQueued = false;
  };
  const queueFitShift = () => {
    if (!fitShiftQueued) {
      fitShiftQueued = true;
      requestAnimationFrame(updateFitShift);
    }
  };
  addEventListener('scroll', queueFitShift, {passive:true});
  addEventListener('resize', queueFitShift, {passive:true});
  updateFitShift();
}

// Generic real-screen depth used by the real-screenshot case studies.
document.querySelectorAll('[data-screen-stage]').forEach(stage => {
  if (reduceMotion || !finePointer) return;
  const layers = [...stage.querySelectorAll('[data-screen-depth]')];
  if (!layers.length) return;
  stage.addEventListener('pointermove', event => {
    const rect = stage.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width - .5;
    const ny = (event.clientY - rect.top) / rect.height - .5;
    layers.forEach(layer => {
      const depth = Number(layer.dataset.screenDepth || 1);
      layer.style.setProperty('--screen-x', `${nx * 18 * depth}px`);
      layer.style.setProperty('--screen-y', `${ny * 12 * depth}px`);
    });
  });
  stage.addEventListener('pointerleave', () => {
    layers.forEach(layer => {
      layer.style.setProperty('--screen-x', '0px');
      layer.style.setProperty('--screen-y', '0px');
    });
  });
});

const caseShiftItems = [...document.querySelectorAll('[data-scroll-shift]')];
if (caseShiftItems.length && !reduceMotion) {
  let caseShiftQueued = false;
  const updateCaseShift = () => {
    const viewportMid = innerHeight * .5;
    caseShiftItems.forEach(el => {
      const rect = el.getBoundingClientRect();
      if (rect.bottom < -180 || rect.top > innerHeight + 180) return;
      const strength = Number(el.dataset.scrollShift || .1);
      const itemMid = rect.top + rect.height * .5;
      const distance = Math.max(-1, Math.min(1, (itemMid - viewportMid) / innerHeight));
      el.style.setProperty('--case-scroll-shift', `${distance * strength * -120}px`);
    });
    caseShiftQueued = false;
  };
  const queueCaseShift = () => {
    if (!caseShiftQueued) {
      caseShiftQueued = true;
      requestAnimationFrame(updateCaseShift);
    }
  };
  addEventListener('scroll', queueCaseShift, {passive:true});
  addEventListener('resize', queueCaseShift, {passive:true});
  updateCaseShift();
}
