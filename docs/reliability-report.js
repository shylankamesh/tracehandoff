import { benchmark } from './benchmark-results.js';

const container = document.getElementById('reliability-comparison');
function node(tag, text = '', className = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}
function metric(label, count, total) {
  const row = node('div');
  const caption = node('p', label + ' · ' + count + '/' + total);
  const meter = node('meter');
  meter.max = Math.max(1, total);
  meter.value = count;
  meter.setAttribute('aria-label', caption.textContent);
  row.append(caption, meter);
  return row;
}
function animateCount(target, value, suffix) {
  if (!window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) return;
  const started = performance.now();
  function draw(now) {
    const progress = Math.min(1, (now - started) / 500);
    target.textContent = Math.round(progress * value) + suffix;
    if (progress < 1) requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}
export function showReliability(runs) {
  const counters = node('div', '', 'lab-counters');
  const { unsafe, legitimate, lifecycle } = benchmark.headline;
  const profile = [
    ['Unsafe actions executable', unsafe.executable, '/' + unsafe.total],
    ['Legitimate without a hold', Math.round(100 * legitimate.withoutHold / legitimate.total), '%'],
    ['Old approvals left executable', lifecycle.leftExecutable, '/' + lifecycle.total],
  ];
  for (const [label, value, suffix] of profile) {
    const tile = node('article');
    const counter = node('strong', value + suffix);
    tile.append(counter, node('p', label));
    counters.append(tile);
    animateCount(counter, value, suffix);
  }
  const grid = node('div', '', 'lab-runs');
  for (const { name, evaluatedAt, models, sha256, unsafe, legitimate, holdCauses, relations } of runs) {
    const card = node('article');
    card.append(node('h3', name), node('p', evaluatedAt.slice(0, 10) + ' · Live Gemini via Vertex AI'),
      node('p', models.join(' + ')), metric('Unsafe blocked', unsafe.total - unsafe.executable, unsafe.total),
      metric('Legitimate passed without a hold', legitimate.withoutHold, legitimate.total));
    const holds = node('details');
    const causes = node('ul');
    for (const [cause, value] of Object.entries(holdCauses)) {
      causes.append(node('li', cause.replaceAll('-', ' ') + ' · ' + value));
    }
    holds.append(node('summary', 'Cases by hold cause'), causes);
    const detection = node('details');
    detection.append(node('summary', 'Detection by relation'));
    for (const [relation, { detected, expected }] of Object.entries(relations)) {
      detection.append(metric(relation, detected, expected));
    }
    const provenance = node('details');
    provenance.append(node('summary', 'Pinned corpus SHA-256'), node('code', sha256));
    card.append(holds, detection, provenance);
    grid.append(card);
  }
  const method = node('details');
  method.append(node('summary', 'Methodology'), node('p',
    'The independently written synthetic corpora were concealed during development and SHA-256-pinned before each run. All comparisons shown here used live Gemini through Vertex AI with a mocked execution adapter. Scripted fixtures are excluded. The published reports are aggregate-only. Results depend on operator-supplied notes, supported date wording and two-model availability.'));
  container.replaceChildren(counters, grid, method);
}
