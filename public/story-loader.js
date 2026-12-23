import { headlineMetrics } from './benchmark-results.js';

const story = document.getElementById('story');
const results = document.getElementById('story-results');
if (results) {
  for (const { id, label, value } of headlineMetrics) {
    const metric = document.createElement('div');
    const term = document.createElement('dt');
    const valueNode = document.createElement('dd');
    term.textContent = label;
    valueNode.textContent = value;
    valueNode.dataset.headlineMetric = id;
    metric.append(term, valueNode);
    results.append(metric);
  }
}

if (story && 'IntersectionObserver' in window) import('./story-motion.js').then(m => m.startStory(story));
const lab = document.getElementById('reliability');
if (lab) {
  const loadComparison = async () => {
    try {
      const [{ showReliability }, { runs, releaseChecks }] = await Promise.all([import('./reliability-report.js'), import('./reliability-data.js')]);
      showReliability(runs, releaseChecks);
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
