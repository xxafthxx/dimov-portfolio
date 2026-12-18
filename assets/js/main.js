const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(pointer:fine)').matches;
const toggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('.nav-links');

toggle?.addEventListener('click', () => {
  const isOpen = nav?.classList.toggle('open');
  toggle.setAttribute('aria-expanded', String(Boolean(isOpen)));
});
document.querySelectorAll('.nav-links a').forEach(link => link.addEventListener('click', () => {
  nav?.classList.remove('open');
  toggle?.setAttribute('aria-expanded', 'false');
}));

// Progressive reveals.
const revealObserver = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('visible');
    revealObserver.unobserve(entry.target);
  });
}, { threshold: .11, rootMargin: '0px 0px -4% 0px' });
document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el));

/* ========================================================================
   SELECTED WORK — DISCRETE GESTURE / MOTION CONTROLLER
   ------------------------------------------------------------------------
   Desktop navigation is chapter-based rather than distance-based:
   one intentional wheel/trackpad gesture selects exactly one project.

   A gesture lock absorbs the momentum tail from that same gesture, so a fast
   trackpad swipe cannot accidentally burn through several projects. A new
   gesture is still accepted while the visual transition is running. In that
   case all scene values retarget from their *current rendered state*; there is
   no animation queue and no requirement to finish stale intermediate states.

   The document scrollbar is kept in sync with project anchors so refresh,
   scrollbar dragging, keyboard navigation and entering/leaving the sticky
   section all remain predictable. At the first/last project an additional
   outward gesture is handed back to native page scrolling instead of trapping
   the user inside the work section.
   ======================================================================== */
const progressBar = document.querySelector('.scroll-progress i');
const chapters = [...document.querySelectorAll('.v3-project')];
const projectStack = document.querySelector('.v3-project-stack');
const rail = document.querySelector('.project-rail');
const railCurrent = document.querySelector('.rail-current');
const workLight = document.querySelector('.work-lighting');
const root = document.documentElement;

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const PROJECT_STABLE_PROGRESS = .50;
const PROJECT_IN_PROGRESS = .08;
const PROJECT_OUT_PROGRESS = .94;
const PROJECT_SHIFT = 12;

const projectScenes = chapters.map((chapter, index) => {
  const accent = chapter.dataset.accent || '#b9ff66';
  chapter.style.setProperty('--chapter-accent', accent);
  return {
    chapter,
    index,
    accent,
    layers: [...chapter.querySelectorAll('.media-layer[data-speed]')].map(layer => ({
      element: layer,
      speed: Number(layer.dataset.speed || 0)
    })),
    opacity: index === 0 ? 1 : 0,
    opacityTarget: index === 0 ? 1 : 0,
    shift: 0,
    shiftTarget: 0,
    progress: PROJECT_STABLE_PROGRESS,
    progressTarget: PROJECT_STABLE_PROGRESS,
    rendered: false,
    lastOpacity: NaN,
    lastShift: NaN,
    lastProgress: NaN
  };
});

// Each project gets a cached-color light layer. Opacity follows the same scene
// weight as the project itself, so even a mid-transition retarget blends light
// smoothly without repainting the large blurred element's background color.
const existingLightLayers = workLight
  ? [...workLight.querySelectorAll('.work-lighting-layer')]
  : [];
const workLightLayers = projectScenes.map((scene, index) => {
  let layer = existingLightLayers[index];
  if (!layer && workLight) {
    layer = document.createElement('i');
    layer.className = 'work-lighting-layer';
    workLight.appendChild(layer);
  }
  if (layer) {
    layer.style.backgroundColor = scene.accent;
    layer.style.opacity = index === 0 ? '1' : '0';
  }
  return layer || null;
});

let workMetrics = null;
let stackedMode = false;
let hasMeasuredWork = false;
let targetProjectIndex = 0;
let railPosition = 0;
let railPositionTarget = 0;
let workLightOpacity = 0;
let workLightOpacityTarget = 0;
let lastAccentIndex = -1;
let motionFrame = 0;
let resizeFrame = 0;
let nativeSnapTimer = 0;
let lastFrameTime = performance.now();
let programmaticScrollUntil = 0;

// The stack only needs enough physical scroll range to provide browser-native
// entry/exit and meaningful scrollbar anchors. Project changes themselves are
// driven by gestures, not by consuming 100+vh of wheel distance.
const PROJECT_ANCHOR_VH = 92;
const PROJECT_EXIT_VH = 62;
const MOTION_RATE = 9.2;
const MOTION_EPSILON = .0012;
const SCROLL_SYNC_GRACE_MS = 90;
const NATIVE_SNAP_DELAY_MS = 120;

// Wheel / trackpad gesture detection.
const WHEEL_IDLE_MS = 125;
const WHEEL_TRIGGER_PX = 10;
const MOUSE_PULSE_GAP_MS = 72;
const MOUSE_PULSE_MIN_PX = 64;
const wheelGesture = {
  active: false,
  consumed: false,
  passthrough: false,
  direction: 0,
  accumulated: 0,
  lastEventTime: 0,
  lastTriggerTime: 0,
  endTimer: 0
};

function setStyleNumber(element, property, value, digits = 4) {
  element.style.setProperty(property, Number(value).toFixed(digits));
}

function updateDocumentProgress() {
  const max = Math.max(document.documentElement.scrollHeight - innerHeight, 1);
  progressBar?.style.setProperty('transform', `scaleX(${clamp(scrollY / max)})`);
}

function isInteractiveKeyTarget(target) {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('a,button,input,textarea,select,[contenteditable="true"],[role="button"]'));
}

function normalizeWheelY(event) {
  let value = event.deltaY;
  if (event.deltaMode === 1) value *= 16;
  else if (event.deltaMode === 2) value *= innerHeight;
  return value;
}

function stageIsSticky() {
  if (!stackedMode || !workMetrics) return false;
  return scrollY >= workMetrics.stickyStart - 2 && scrollY <= workMetrics.stickyEnd + 2;
}

function projectAnchor(index) {
  if (!workMetrics) return scrollY;
  return workMetrics.stickyStart + workMetrics.chapterStep * clamp(index, 0, chapters.length - 1);
}

function nearestProjectIndex(y = scrollY) {
  if (!workMetrics || chapters.length <= 1) return 0;
  return clamp(Math.round((y - workMetrics.stickyStart) / workMetrics.chapterStep), 0, chapters.length - 1);
}

function scrollToProjectAnchor(index) {
  if (!workMetrics || !stackedMode) return;
  const top = projectAnchor(index);
  if (Math.abs(scrollY - top) < .75) return;

  programmaticScrollUntil = performance.now() + SCROLL_SYNC_GRACE_MS;

  // The page normally uses smooth anchor scrolling. For the sticky work stage
  // the viewport must move to its bookkeeping anchor instantly; the visible
  // project animation provides the motion and remains completely independent.
  const previousInlineBehavior = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';
  window.scrollTo({ top, left: scrollX, behavior: 'auto' });
  root.style.scrollBehavior = previousInlineBehavior;
}

function scheduleMotion() {
  if (motionFrame || !stackedMode) return;
  lastFrameTime = performance.now();
  motionFrame = requestAnimationFrame(animateWorkScene);
}

function setStableProject(index) {
  const stableIndex = clamp(Math.round(index), 0, Math.max(chapters.length - 1, 0));
  targetProjectIndex = stableIndex;
  railPosition = stableIndex;
  railPositionTarget = stableIndex;

  projectScenes.forEach(scene => {
    const active = scene.index === stableIndex;
    scene.opacity = active ? 1 : 0;
    scene.opacityTarget = scene.opacity;
    scene.shift = 0;
    scene.shiftTarget = 0;
    scene.progress = PROJECT_STABLE_PROGRESS;
    scene.progressTarget = PROJECT_STABLE_PROGRESS;
  });
  renderWorkScene();
}

function setProjectTarget(index, direction = 0, { syncScroll = true } = {}) {
  if (!chapters.length) return false;

  const nextIndex = clamp(Math.round(index), 0, chapters.length - 1);
  const previousTarget = targetProjectIndex;
  if (nextIndex === previousTarget) {
    if (syncScroll) scrollToProjectAnchor(nextIndex);
    return false;
  }

  const moveDirection = direction || Math.sign(nextIndex - previousTarget) || 1;
  targetProjectIndex = nextIndex;
  railPositionTarget = nextIndex;

  projectScenes.forEach(scene => {
    if (scene.index === nextIndex) {
      // Only initialise a fully hidden incoming scene. If it is already on
      // screen because the user reversed/retargeted mid-animation, preserve
      // its exact rendered state and simply give it new targets.
      if (scene.opacity < .008 && scene.opacityTarget < .008) {
        scene.shift = moveDirection > 0 ? PROJECT_SHIFT : -PROJECT_SHIFT;
        scene.progress = moveDirection > 0 ? PROJECT_IN_PROGRESS : PROJECT_OUT_PROGRESS;
      }
      scene.opacityTarget = 1;
      scene.shiftTarget = 0;
      scene.progressTarget = PROJECT_STABLE_PROGRESS;
    } else {
      scene.opacityTarget = 0;
      if (scene.opacity > .001 || scene.opacityTarget > .001 || scene.index === previousTarget) {
        scene.shiftTarget = moveDirection > 0 ? -PROJECT_SHIFT : PROJECT_SHIFT;
        scene.progressTarget = moveDirection > 0 ? PROJECT_OUT_PROGRESS : PROJECT_IN_PROGRESS;
      }
    }
  });

  if (syncScroll) scrollToProjectAnchor(nextIndex);
  scheduleMotion();
  return true;
}

function renderWorkScene() {
  if (!stackedMode || !projectScenes.length) return;

  let strongestIndex = targetProjectIndex;
  let strongestOpacity = -1;

  projectScenes.forEach(scene => {
    const shouldRender = scene.opacity > .001 || scene.opacityTarget > .001;
    if (scene.rendered !== shouldRender) {
      scene.rendered = shouldRender;
      scene.chapter.classList.toggle('is-rendered', shouldRender);
    }

    if (Math.abs(scene.lastOpacity - scene.opacity) > .0001 || Number.isNaN(scene.lastOpacity)) {
      scene.lastOpacity = scene.opacity;
      setStyleNumber(scene.chapter, '--chapter-opacity', scene.opacity);
      if (workLightLayers[scene.index]) {
        workLightLayers[scene.index].style.opacity = scene.opacity.toFixed(4);
      }
    }

    if (Math.abs(scene.lastShift - scene.shift) > .01 || Number.isNaN(scene.lastShift)) {
      scene.lastShift = scene.shift;
      scene.chapter.style.setProperty('--chapter-fade-y', `${scene.shift.toFixed(2)}px`);
    }

    if (Math.abs(scene.lastProgress - scene.progress) > .0005 || Number.isNaN(scene.lastProgress)) {
      scene.lastProgress = scene.progress;
      setStyleNumber(scene.chapter, '--chapter-p', scene.progress, 3);
      if (shouldRender) {
        scene.layers.forEach(({ element, speed }) => {
          const offset = (scene.progress - PROJECT_STABLE_PROGRESS) * speed * 28;
          element.style.setProperty('--layer-offset', `${offset.toFixed(2)}px`);
        });
      }
    }

    if (scene.opacity > strongestOpacity) {
      strongestOpacity = scene.opacity;
      strongestIndex = scene.index;
    }
  });

  projectScenes.forEach(scene => {
    scene.chapter.classList.toggle('is-active', scene.index === strongestIndex);
  });

  if (railCurrent) railCurrent.textContent = String(strongestIndex + 1).padStart(2, '0');
  const railPct = chapters.length > 0 ? ((railPosition + 1) / chapters.length) * 100 : 100;
  rail?.style.setProperty('--rail-progress', `${railPct.toFixed(2)}%`);

  if (strongestIndex !== lastAccentIndex) {
    lastAccentIndex = strongestIndex;
    root.style.setProperty('--active-accent', projectScenes[strongestIndex]?.accent || '#55f98a');
  }

  if (workLight) workLight.style.opacity = workLightOpacity.toFixed(3);
}

function animateWorkScene(now) {
  motionFrame = 0;
  if (!stackedMode) return;

  const dt = Math.min(Math.max((now - lastFrameTime) / 1000, 0), .05);
  lastFrameTime = now;
  const alpha = 1 - Math.exp(-MOTION_RATE * dt);
  let unsettled = false;

  projectScenes.forEach(scene => {
    const opacityDelta = scene.opacityTarget - scene.opacity;
    const shiftDelta = scene.shiftTarget - scene.shift;
    const progressDelta = scene.progressTarget - scene.progress;

    scene.opacity += opacityDelta * alpha;
    scene.shift += shiftDelta * alpha;
    scene.progress += progressDelta * alpha;

    if (Math.abs(scene.opacityTarget - scene.opacity) < MOTION_EPSILON) scene.opacity = scene.opacityTarget;
    else unsettled = true;
    if (Math.abs(scene.shiftTarget - scene.shift) < .015) scene.shift = scene.shiftTarget;
    else unsettled = true;
    if (Math.abs(scene.progressTarget - scene.progress) < MOTION_EPSILON) scene.progress = scene.progressTarget;
    else unsettled = true;
  });

  railPosition += (railPositionTarget - railPosition) * alpha;
  if (Math.abs(railPositionTarget - railPosition) < MOTION_EPSILON) railPosition = railPositionTarget;
  else unsettled = true;

  workLightOpacity += (workLightOpacityTarget - workLightOpacity) * alpha;
  if (Math.abs(workLightOpacityTarget - workLightOpacity) < MOTION_EPSILON) {
    workLightOpacity = workLightOpacityTarget;
  } else {
    unsettled = true;
  }

  renderWorkScene();
  if (unsettled) motionFrame = requestAnimationFrame(animateWorkScene);
}

function updateWorkPresence({ allowScrollRetarget = true } = {}) {
  updateDocumentProgress();
  if (!projectStack || !workMetrics) return;

  const stackTopInViewport = workMetrics.top - scrollY;
  const stackBottomInViewport = stackTopInViewport + workMetrics.height;
  const inWork = stackTopInViewport < innerHeight * .64 && stackBottomInViewport > innerHeight * .34;

  rail?.classList.toggle('show', stackedMode && inWork);
  document.body.classList.toggle('work-active', stackedMode && inWork);

  const nextLightOpacity = stackedMode && inWork ? .20 : 0;
  if (nextLightOpacity !== workLightOpacityTarget) {
    workLightOpacityTarget = nextLightOpacity;
    scheduleMotion();
  }

  if (!stackedMode) return;

  // Native scroll can still happen by dragging the scrollbar, touch-scrolling,
  // browser restoration, or leaving the first/last chapter. Treat that as a
  // direct latest-state request rather than replaying every crossed project.
  const mayRetarget = allowScrollRetarget
    && performance.now() >= programmaticScrollUntil
    && !wheelGesture.active
    && stageIsSticky();

  if (mayRetarget) {
    const nearest = nearestProjectIndex();
    if (nearest !== targetProjectIndex) {
      setProjectTarget(nearest, Math.sign(nearest - targetProjectIndex), { syncScroll: false });
    }
  }
}

function scheduleNativeScrollSnap() {
  clearTimeout(nativeSnapTimer);
  if (!stackedMode || !workMetrics || wheelGesture.active || performance.now() < programmaticScrollUntil) return;

  nativeSnapTimer = setTimeout(() => {
    if (!stageIsSticky() || wheelGesture.active || performance.now() < programmaticScrollUntil) return;

    const firstAnchor = projectAnchor(0);
    const lastAnchor = projectAnchor(chapters.length - 1);
    // Never snap the user back once they deliberately move into the native
    // entry/exit zones. Those zones are what make the sticky section escapable.
    if (scrollY < firstAnchor - 3 || scrollY > lastAnchor + 3) return;

    const nearest = nearestProjectIndex();
    setProjectTarget(nearest, Math.sign(nearest - targetProjectIndex), { syncScroll: false });
    scrollToProjectAnchor(nearest);
  }, NATIVE_SNAP_DELAY_MS);
}

function measureWorkScene() {
  const wasStacked = stackedMode;
  stackedMode = Boolean(projectStack && innerWidth > 920 && !reduceMotion);
  if (!projectStack) return;

  if (!stackedMode) {
    projectStack.style.removeProperty('--project-stack-height');
    resetUnstackedProjects();
    hasMeasuredWork = true;
    return;
  }

  const stackHeightVh = 100 + Math.max(chapters.length - 1, 0) * PROJECT_ANCHOR_VH + PROJECT_EXIT_VH;
  projectStack.style.setProperty('--project-stack-height', `${stackHeightVh}vh`);

  const rect = projectStack.getBoundingClientRect();
  const stickyTop = 72;
  const stickyHeight = Math.max(innerHeight - stickyTop, 1);
  const top = rect.top + scrollY;
  const height = projectStack.offsetHeight;
  const travel = Math.max(height - stickyHeight, 1);
  const stickyStart = top - stickyTop;
  const stickyEnd = stickyStart + travel;
  const exitBuffer = Math.min(innerHeight * (PROJECT_EXIT_VH / 100), travel * .35);
  const usableProjectTravel = Math.max(travel - exitBuffer, 1);
  const chapterStep = chapters.length > 1 ? usableProjectTravel / (chapters.length - 1) : 1;

  workMetrics = {
    top,
    height,
    stickyTop,
    stickyHeight,
    travel,
    stickyStart,
    stickyEnd,
    exitBuffer,
    chapterStep
  };

  const nearest = nearestProjectIndex();
  if (!hasMeasuredWork || !wasStacked) {
    setStableProject(nearest);
  } else if (stageIsSticky()) {
    // Preserve the selected chapter through a resize and move the invisible
    // browser anchor to its newly measured position.
    scrollToProjectAnchor(targetProjectIndex);
  } else {
    setStableProject(nearest);
  }

  hasMeasuredWork = true;
  updateWorkPresence({ allowScrollRetarget: false });
  scheduleMotion();
}

function resetUnstackedProjects() {
  cancelAnimationFrame(motionFrame);
  motionFrame = 0;
  clearTimeout(nativeSnapTimer);

  projectScenes.forEach((scene, index) => {
    scene.rendered = false;
    scene.chapter.classList.remove('is-rendered');
    scene.chapter.classList.toggle('is-active', index === 0);
    scene.chapter.style.setProperty('--chapter-opacity', '1');
    scene.chapter.style.setProperty('--chapter-fade-y', '0px');
    scene.chapter.style.setProperty('--chapter-p', String(PROJECT_STABLE_PROGRESS));
    scene.layers.forEach(({ element }) => element.style.removeProperty('--layer-offset'));
  });
  workLightLayers.forEach(layer => { if (layer) layer.style.opacity = '0'; });
  rail?.classList.remove('show');
  document.body.classList.remove('work-active');
  if (workLight) workLight.style.opacity = '0';
}

function navigateProject(direction, source = 'wheel') {
  if (!stackedMode || !workMetrics || !direction) return false;
  const next = targetProjectIndex + Math.sign(direction);
  if (next < 0 || next >= chapters.length) return false;
  return setProjectTarget(next, Math.sign(direction), { syncScroll: source !== 'native' });
}

function endWheelGesture() {
  wheelGesture.active = false;
  wheelGesture.consumed = false;
  wheelGesture.passthrough = false;
  wheelGesture.direction = 0;
  wheelGesture.accumulated = 0;
  wheelGesture.lastEventTime = 0;
  clearTimeout(wheelGesture.endTimer);
  wheelGesture.endTimer = 0;
}

function armWheelGestureEnd() {
  clearTimeout(wheelGesture.endTimer);
  wheelGesture.endTimer = setTimeout(endWheelGesture, WHEEL_IDLE_MS + 20);
}

function beginLogicalWheelGesture(direction, now) {
  wheelGesture.active = true;
  wheelGesture.consumed = false;
  wheelGesture.passthrough = false;
  wheelGesture.direction = direction;
  wheelGesture.accumulated = 0;
  wheelGesture.lastTriggerTime = 0;
  wheelGesture.lastEventTime = now;
}

function onWheel(event) {
  if (!stackedMode || !workMetrics || event.ctrlKey || event.metaKey) return;

  const deltaY = normalizeWheelY(event);
  const deltaX = event.deltaMode === 1 ? event.deltaX * 16 : event.deltaX;
  if (Math.abs(deltaY) < .1 || Math.abs(deltaX) > Math.abs(deltaY) * 1.2) return;
  if (!stageIsSticky()) return;

  const now = performance.now();
  const previousEventTime = wheelGesture.lastEventTime;
  const eventGap = previousEventTime ? now - previousEventTime : Infinity;
  const direction = Math.sign(deltaY);
  const quietStart = !wheelGesture.active || eventGap > WHEEL_IDLE_MS;

  if (quietStart) {
    beginLogicalWheelGesture(direction, now);
  } else {
    wheelGesture.lastEventTime = now;
  }
  armWheelGestureEnd();

  if (wheelGesture.passthrough) return;

  // Some physical mouse wheels emit one large pulse per notch rather than a
  // continuous momentum stream. A sufficiently separated large pulse is a new
  // intentional step even if it arrives before the generic idle timeout.
  if (wheelGesture.consumed) {
    const looksLikeNewMousePulse = eventGap >= MOUSE_PULSE_GAP_MS
      && Math.abs(deltaY) >= MOUSE_PULSE_MIN_PX;

    if (looksLikeNewMousePulse) {
      wheelGesture.consumed = false;
      wheelGesture.direction = direction;
      wheelGesture.accumulated = 0;
    } else {
      event.preventDefault();
      return;
    }
  }

  if (direction !== wheelGesture.direction) {
    // Direction changes before the gesture triggers should feel immediate, but
    // tiny trackpad oscillations do not inherit accumulated distance.
    wheelGesture.direction = direction;
    wheelGesture.accumulated = 0;
  }

  const atOutwardBoundary = (direction < 0 && targetProjectIndex === 0)
    || (direction > 0 && targetProjectIndex === chapters.length - 1);

  if (atOutwardBoundary) {
    // This fresh gesture belongs to the page, not the project carousel. Keep
    // the whole gesture native so the user leaves the sticky stage naturally.
    wheelGesture.passthrough = true;
    return;
  }

  // While a project gesture is being recognised, never let partial trackpad
  // distance move the document. The stage itself stays visually stationary.
  event.preventDefault();
  wheelGesture.accumulated += deltaY;

  if (Math.abs(wheelGesture.accumulated) < WHEEL_TRIGGER_PX) return;

  if (navigateProject(direction, 'wheel')) {
    wheelGesture.consumed = true;
    wheelGesture.lastTriggerTime = now;
    wheelGesture.accumulated = 0;
  }
}

function onWorkKeyDown(event) {
  if (!stageIsSticky() || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
  if (isInteractiveKeyTarget(event.target)) return;

  let direction = 0;
  if (event.key === 'ArrowDown' || event.key === 'PageDown' || (event.key === ' ' && !event.shiftKey)) direction = 1;
  else if (event.key === 'ArrowUp' || event.key === 'PageUp' || (event.key === ' ' && event.shiftKey)) direction = -1;
  else return;

  const atBoundary = (direction < 0 && targetProjectIndex === 0)
    || (direction > 0 && targetProjectIndex === chapters.length - 1);
  if (atBoundary) return;

  event.preventDefault();
  if (event.repeat) return;
  endWheelGesture();
  navigateProject(direction, 'keyboard');
}

function onScroll() {
  updateWorkPresence();
  scheduleNativeScrollSnap();
}

function onResize() {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(measureWorkScene);
}

addEventListener('wheel', onWheel, { passive: false });
addEventListener('keydown', onWorkKeyDown);
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onResize, { passive: true });
addEventListener('load', measureWorkScene, { once: true });
measureWorkScene();


// Cursor treatment for full project visuals.
if (finePointer && !reduceMotion) {
  const cursor = document.querySelector('.project-cursor');
  let cx = innerWidth / 2, cy = innerHeight / 2, tx = cx, ty = cy;
  let cursorFrame = 0;
  const cursorLoop = () => {
    cursorFrame = 0;
    cx += (tx - cx) * .3;
    cy += (ty - cy) * .3;
    if (cursor) {
      cursor.style.left = `${cx.toFixed(2)}px`;
      cursor.style.top = `${cy.toFixed(2)}px`;
    }
    if (Math.abs(tx - cx) > .12 || Math.abs(ty - cy) > .12) {
      cursorFrame = requestAnimationFrame(cursorLoop);
    }
  };
  addEventListener('pointermove', e => {
    tx = e.clientX;
    ty = e.clientY;
    if (!cursorFrame) cursorFrame = requestAnimationFrame(cursorLoop);
  }, { passive:true });
  // Over a project the "Open case" circle replaces the normal pointer, which is hidden meanwhile.
  document.querySelectorAll('.cursor-target').forEach(target => {
    target.addEventListener('pointerenter', () => {
      if (!cursor || getComputedStyle(cursor).display === 'none') return;
      cursor.classList.add('visible');
      document.documentElement.classList.add('custom-cursor');
    });
    target.addEventListener('pointerleave', () => {
      cursor?.classList.remove('visible');
      document.documentElement.classList.remove('custom-cursor');
    });
  });

  // Hero reacts subtly to pointer position. The type stays readable; only depth shifts.
  const heroTitle = document.querySelector('[data-hero-parallax]');
  const hero = document.querySelector('.v3-hero');
  hero?.addEventListener('pointermove', e => {
    const rect = hero.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - .5;
    const ny = (e.clientY - rect.top) / rect.height - .5;
    heroTitle?.style.setProperty('transform', `translate3d(${nx * 10}px,${ny * 7}px,0)`);
  });
  hero?.addEventListener('pointerleave', () => heroTitle?.style.removeProperty('transform'));

  // Magnetic elements. Each has an invisible field around it (data-magnet-range, 70px by default): inside it the
  // element leans towards the cursor, harder the closer the cursor is, and the pull continues a little past
  // the element's own edge. Movement is eased every frame, so entering and leaving the field glide instead of
  // jumping. Uses the CSS "translate" property, so the element's own hover transforms still work.
  const magnets = [...document.querySelectorAll('.magnetic')].map(el => ({
    el, range: +(el.dataset.magnetRange || 70), pull: +(el.dataset.magnetPull || .28),
    x: 0, y: 0, tx: 0, ty: 0, active: false, engage: 0
  }));
  let mx = -1e4, my = -1e4, magnetFrame = 0, lastTick = 0;
  const magnetTick = (now) => {
    magnetFrame = 0;
    // Same feel at any frame rate: the easing factors below are per 60fps frame.
    const dt = lastTick ? Math.min(64, now - lastTick) / 16.7 : 1;
    lastTick = now;
    const ease = (k) => 1 - Math.pow(1 - k, dt);
    let moving = false;
    for (const m of magnets) {
      const r = m.el.getBoundingClientRect();
      const cx = r.left + r.width / 2 - m.x, cy = r.top + r.height / 2 - m.y; // centre without our own offset
      const dx = mx - cx, dy = my - cy;
      // Distance from the cursor to the element's edge (0 inside it).
      const ex = Math.max(0, Math.abs(dx) - r.width / 2), ey = Math.max(0, Math.abs(dy) - r.height / 2);
      const edge = Math.hypot(ex, ey);
      const inside = edge < m.range;
      if (inside !== m.active) { m.active = inside; m.el.classList.toggle('magnet-on', inside); }
      // Full pull at the edge, fading to nothing at the outer border of the field.
      const strength = inside ? Math.pow(1 - edge / m.range, 1.4) : 0;
      // "engage" fades the pull in slowly when the cursor arrives (and out when it leaves), so the first
      // movement starts gently instead of snapping towards the cursor.
      m.engage += ((inside ? 1 : 0) - m.engage) * ease(inside ? .045 : .07);
      m.tx = dx * m.pull * strength * m.engage;
      m.ty = dy * m.pull * strength * m.engage;
      // Then a soft follow towards that target.
      m.x += (m.tx - m.x) * ease(.085);
      m.y += (m.ty - m.y) * ease(.085);
      if (Math.abs(m.tx - m.x) > .05 || Math.abs(m.ty - m.y) > .05 || (inside && m.engage < .995) || (!inside && m.engage > .005)) moving = true;
      else { m.x = m.tx; m.y = m.ty; }
      if (Math.abs(m.x) < .05 && Math.abs(m.y) < .05 && !inside) m.el.style.removeProperty('translate');
      else m.el.style.translate = `${m.x.toFixed(2)}px ${m.y.toFixed(2)}px`;
    }
    if (moving) magnetFrame = requestAnimationFrame(magnetTick);
    else lastTick = 0;
  };
  const magnetWake = () => { if (!magnetFrame) magnetFrame = requestAnimationFrame(magnetTick); };
  if (magnets.length && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; magnetWake(); }, {passive: true});
    document.documentElement.addEventListener('pointerleave', () => { mx = my = -1e4; magnetWake(); });
    addEventListener('scroll', magnetWake, {passive: true});
    addEventListener('blur', () => { mx = my = -1e4; magnetWake(); });
  }
}

// Deliberate page transition into case studies / showroom.
document.querySelectorAll('a.case-link').forEach(link => {
  link.addEventListener('click', event => {
    if (reduceMotion || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target === '_blank') return;
    const href = link.getAttribute('href');
    if (!href) return;
    event.preventDefault();
    document.body.classList.add('leaving');
    setTimeout(() => { location.href = href; }, 430);
  });
});

// Reset transition when restored from browser back-forward cache.
addEventListener('pageshow', () => document.body.classList.remove('leaving'));
