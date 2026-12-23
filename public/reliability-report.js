import { headlineMetrics } from './benchmark-results.js';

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
export function showReliability(runs, releaseChecks) {
  const counters = node('div', '', 'lab-counters');
  for (const { id, label, value } of headlineMetrics) {
    const tile = node('article');
    const counter = node('strong', value);
    counter.dataset.headlineMetric = id;
    tile.append(counter, node('p', label));
    counters.append(tile);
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
    'The synthetic corpora were written by the team, hidden from the AI coding agent during development and SHA-256-pinned before each run. They were not written by outside reviewers. All comparisons shown here used live Gemini through Vertex AI with a mocked execution adapter. Scripted fixtures are excluded. The published reports are aggregate-only. Results depend on operator-supplied notes, supported date wording and two-model availability.'));
  container.replaceChildren(counters, grid, method);
  if (releaseChecks) container.append(releaseEvidence(releaseChecks));
}

function releaseEvidence({ revision, date, cases, unsafe, legitimate, lifecycle, identicalWebhookReplay, load }) {
  const details = node('details');
  const work = node('ul');
  work.append(
    node('li', unsafe.executable + '/' + unsafe.total + ' unsafe actions executable · ' +
      unsafe.blockedByVerifiedChallengerEvidence + ' verified evidence vetoes'),
    node('li', legitimate.withoutHold + '/' + legitimate.total + ' legitimate actions passed without a hold'),
    node('li', lifecycle.leftExecutable + '/' + lifecycle.total + ' old approvals left executable'),
  );
  if (identicalWebhookReplay) work.append(node('li', 'One live signed webhook delivery with identical receipt replay'));
  const loadOutcomes = node('ul');
  for (const row of load) {
    const errors = row.transportErrors + row.timeouts + row.non2xx;
    loadOutcomes.append(node('li', row.mode + ' · ' + row.workerCountObserved + ' observed instances · ' +
      row.requestsPerSecond + ' requests/s · p95 ' + (row.p95Ms / 1000).toFixed(2) + ' s · ' + errors + ' errors'));
  }
  details.append(node('summary', 'Developer regression and release checks · ' + revision),
    node('p', date + ' · ' + cases + ' pre-registered synthetic cases · Vertex AI and Cloud SQL with a mock destination'),
    work, node('p', 'Cloud Run load checks · forced extraction fallback and scripted approvals'), loadOutcomes);
  return details;
}
