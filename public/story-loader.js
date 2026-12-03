import { benchmark } from './benchmark-results.js';

const story = document.getElementById('story');
const evidence = benchmark?.headline;
if (story && evidence) {
  const { unsafe, legitimate, lifecycle } = evidence;
  const metrics = [
    [unsafe.executable, '/' + unsafe.total, 'Unsafe actions executable'],
    [Math.round(100 * legitimate.withoutHold / legitimate.total), '%', 'Legitimate actions passed without a hold'],
    [lifecycle.leftExecutable, '/' + lifecycle.total, 'Old approvals left executable'],
  ];
  for (const [value, suffix, label] of metrics) {
    const metric = document.createElement('div');
    const term = document.createElement('dt');
    const valueNode = document.createElement('dd');
    term.textContent = label;
    valueNode.textContent = value + suffix;
    valueNode.dataset.count = value;
    valueNode.dataset.suffix = suffix;
    metric.append(term, valueNode);
    document.getElementById('story-results').append(metric);
  }
}

const motionAllowed = matchMedia('(min-width: 940px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
if (story && 'IntersectionObserver' in window) {
  let motion;
  let loaded;
  let visible = false;
  let engaged = false;
  let gate = null;
  let gateLoading = false;
  let gateModule;
  const gateCanvas = document.getElementById('gate-world');
  const webGL = async () => {
    if (!gateCanvas || !motionAllowed.matches || !('ResizeObserver' in window) || gate || gateLoading) return;
    gateLoading = true;
    try {
      gateModule ??= import('./gate-world.js');
      const { startGate } = await gateModule;
      if (motionAllowed.matches) gate = startGate(gateCanvas, gateCanvas.closest('.launch-hero'));
    } catch {
      // The existing CSS illustration remains visible if WebGL fails.
    } finally {
      gateLoading = false;
    }
  };
  const intentEvents = ['pointermove', 'pointerdown', 'wheel', 'focusin'];
  const engageStory = () => {
    if (!motionAllowed.matches) return;
    engaged = true;
    for (const type of intentEvents) story.removeEventListener(type, engageStory);
    applyPreference();
    (window.requestIdleCallback ?? window.setTimeout)(webGL);
  };
  const applyPreference = async () => {
    if (!motionAllowed.matches) {
      motion?.();
      motion = undefined;
      gate?.();
      gate = null;
      return;
    }
    if (!visible || !engaged || motion) return;
    try {
      loaded ??= import('./story-motion.js');
      const { startStory } = await loaded;
      if (visible && motionAllowed.matches && !motion) motion = startStory(story);
    } catch {
      // The authored static chapters remain readable if motion cannot load.
    }
  };
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) applyPreference();
  }).observe(story);
  for (const type of intentEvents) story.addEventListener(type, engageStory, { passive: true });
  motionAllowed.addEventListener('change', () => {
    applyPreference();
    if (engaged) webGL();
  });
}

const lab = document.getElementById('reliability');
if (lab) {
  const loadComparison = async () => {
    try {
      const [{ showReliability }, { runs }] = await Promise.all([import('./reliability-report.js'), import('./reliability-data.js')]);
      showReliability(runs);
    } catch {
      // The base results table stays available.
    }
  };
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      loadComparison();
    });
    observer.observe(lab);
  } else {
    loadComparison();
  }
}
