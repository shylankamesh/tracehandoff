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
  const intentEvents = ['pointermove', 'pointerdown', 'wheel', 'focusin'];
  const engageStory = () => {
    if (!motionAllowed.matches) return;
    engaged = true;
    for (const type of intentEvents) story.removeEventListener(type, engageStory);
    applyPreference();
  };
  const applyPreference = async () => {
    if (!motionAllowed.matches) {
      motion?.();
      motion = undefined;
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
  motionAllowed.addEventListener('change', applyPreference);
}
