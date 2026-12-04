import { deadlineDate } from './deadline-display.js';

const byId = (id) => document.getElementById(id);
const nameOf = { owner: 'Owner', task: 'Task', deadline: 'Deadline', objection: 'Counter-evidence', later: 'Later mention', source: 'Source statement' };
let actions, items = [], selected = null, toastTimer;
const cards = new Map();
const currentNotes = () => byId('notes').value;

function create(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(text, run, className = 'subtle') {
  const node = create('button', text, className);
  node.type = 'button';
  node.onclick = run;
  return node;
}
function showView(view) {
  byId('workspace').dataset.view = view;
  for (const tab of document.querySelectorAll('[data-workspace-tab][aria-pressed]')) {
    tab.setAttribute('aria-pressed', String(tab.dataset.workspaceTab === view));
  }
}
export function noteMode(read) {
  byId('notes').hidden = read;
  byId('notes-read').hidden = !read;
  byId('highlight-detail').hidden = true;
  const toggle = byId('notes-view-toggle');
  toggle.textContent = read ? 'Edit notes' : 'Read notes';
  toggle.setAttribute('aria-pressed', String(read));
  if (read) drawNotes();
}
function select(item, move = false) {
  selected = item;
  for (const [entry, card] of cards) card.dataset.selected = String(entry === item);
  if (move) {
    showView('commitments');
    cards.get(item)?.focus({ preventScroll: true });
    cards.get(item)?.scrollIntoView?.({ block: 'nearest' });
  }
}
function validSpan(span, field, item) {
  const { start, end, quote } = span || {};
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start ||
      currentNotes().slice(start, end) !== quote) return null;
  return { start, end, quote, field, item };
}
function fields(item) {
  const evidence = item.verification?.fields || {};
  const approved = item.displayAudit?.fields || {};
  const taskText = item.taskSpan;
  const taskOffset = taskText && item.quote.indexOf(taskText);
  const task = taskText && taskOffset >= 0 && item.quote.lastIndexOf(taskText) === taskOffset
    ? { quote: taskText, start: item.start + taskOffset, end: item.start + taskOffset + taskText.length }
    : null;
  return ['owner', 'task', 'deadline'].flatMap(field => {
    const found = validSpan(approved[field] || evidence[field] || (field === 'task' ? task : null), field, item);
    return found ? [found] : [];
  });
}
const calendarFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

function deadlineLabel(text) {
  const resolved = deadlineDate(text, byId('meeting-date').value);
  if (!resolved) return text;
  const humanDate = calendarFormat.format(new Date(resolved + 'T00:00:00Z'));
  return text === resolved || text === humanDate ? humanDate : text + ' · ' + humanDate;
}

function description(span) {
  return nameOf[span.field] + ' · ' + (span.field === 'deadline' ? deadlineLabel(span.quote) : span.quote);
}
function highlightDetail(span) {
  const panel = byId('highlight-detail');
  panel.textContent = description(span);
  panel.hidden = false;
}
function drawNotes() {
  const box = byId('notes-read');
  const text = currentNotes();
  const regions = [];
  for (const item of items) {
    const audit = item.displayAudit || {};
    const groups = [
      ...fields(item),
      ...(audit.mentions || []).map(span => validSpan(span, 'later', item)),
      ...(audit.challenge?.calls || []).flatMap(call => (call.counterEvidence || []).map(span => validSpan(span, 'objection', item))),
    ].filter(Boolean);
    regions.push(...groups);
  }
  const priority = { objection: 2, later: 1 };
  regions.sort((a, b) => a.start - b.start || (priority[b.field] || 0) - (priority[a.field] || 0) || b.end - a.end);
  const fragment = document.createDocumentFragment();
  let offset = 0;
  for (const span of regions) {
    if (span.start < offset) continue;
    fragment.append(document.createTextNode(text.slice(offset, span.start)));
    const mark = button(span.quote, () => select(span.item, true), 'evidence-span');
    mark.dataset.field = span.field;
    mark.dataset.offset = span.start;
    mark.title = description(span);
    mark.onmouseenter = mark.onfocus = () => highlightDetail(span);
    fragment.append(mark);
    offset = span.end;
  }
  fragment.append(document.createTextNode(text.slice(offset) || (!text ? 'Load a sample or enter meeting notes.' : '')));
  box.replaceChildren(fragment);
}
export function revealSource(item) {
  if (byId('notes-read').hidden) return false;
  const span = fields(item)[0] || validSpan(item, 'source', item);
  if (!span) return false;
  jumpSpan(span);
  return true;
}
function jumpSpan(span) {
  showView('notes');
  noteMode(true);
  const mark = byId('notes-read').querySelector('[data-offset="' + span.start + '"]');
  (mark || byId('notes-read')).focus({ preventScroll: true });
  (mark || byId('notes-read')).scrollIntoView?.({ block: 'nearest' });
  highlightDetail(span);
}
export function prepareCards(visible) {
  items = visible;
  if (!items.includes(selected)) selected = items[0] || null;
  cards.clear();
}
export function finishCards() {
  if (!byId('notes-read').hidden) drawNotes();
}
export function reportView() {
  if (window.matchMedia?.('(max-width:850px)').matches) showView('commitments');
}
export function registerCard(item, card) {
  cards.set(item, card);
  card.tabIndex = -1;
  card.dataset.selected = String(item === selected);
  card.addEventListener('focusin', () => select(item));
  card.addEventListener('click', () => select(item));
}
export function cardFields(item, card) {
  if (item.kind === 'action') {
    const spans = new Map(fields(item).map(span => [span.field, span]));
    const row = create('div', '', 'field-group');
    for (const [field, value] of [['owner', item.owner], ['task', item.taskSpan], ['deadline', item.due]]) {
      const span = spans.get(field);
      if (!span && !value && field === 'task') continue;
      const text = span ? description(span) : nameOf[field] + ' · ' +
        (value ? (field === 'deadline' ? deadlineLabel(value) : value) : 'Unspecified');
      const pill = span ? button(text, () => jumpSpan(span), 'field-pill') : create('span', text, 'field-pill field-text');
      pill.dataset.field = field;
      row.append(pill);
    }
    card.append(row);
  }
  card.append(button('Inspect evidence', () => { select(item); showInspector(); }));
}
function showInspector() {
  const dialog = byId('product-inspector');
  const panel = byId('inspector-content');
  panel.replaceChildren();
  if (!selected) {
    panel.append(create('p', 'Extract a handoff and select a commitment to see its evidence.'));
  } else {
    const item = selected;
    const audit = item.displayAudit || {};
    const nodes = create('ol', '', 'graph-nodes');
    const add = (label, destination, status) => {
      const entry = create('li');
      const node = button(label, destination, 'subtle graph-node');
      node.dataset.status = status || 'review';
      entry.append(node);
      nodes.append(entry);
    };
    panel.append(create('p', item.title), nodes);
    const source = validSpan(item, 'source', item);
    if (source) add('Source span · ' + source.start + '–' + source.end, () => { dialog.close(); jumpSpan(source); });
    add('Commitment · ' + item.kind, () => { dialog.close(); select(item, true); }, item.executionDisplay?.status);
    const auditDetails = create('div', '', 'inspector-evidence');
    panel.append(auditDetails);
    const detail = (title, content, status) => {
      const paragraph = create('p', content);
      paragraph.tabIndex = -1;
      auditDetails.append(paragraph);
      add(title, () => { paragraph.focus(); paragraph.scrollIntoView?.({ block: 'nearest' }); }, status);
    };
    for (const [index, call] of (audit.challenge?.calls || []).entries()) {
      const objections = (call.counterEvidence || []).map(span => span.quote);
      detail('Model ' + (index === 0 ? 'A' : 'B') + ' · ' + call.outcome, (call.model || call.framing) + ' · ' + (objections.join(' · ') || 'No quoted objection'), objections.length ? 'held' : 'review');
    }
    for (const entry of audit.acknowledged || []) detail('Acknowledged later line', entry.quote);
    if (audit.operator) detail('Approval · ' + audit.operator, audit.approvedAt || 'Named approval recorded.', 'ready');
    if (audit.receipt) {
      const receipt = receiptDetails(audit.receipt, { identical: audit.receiptIdentical });
      auditDetails.append(receipt);
      add('Receipt · ' + audit.receipt.id.slice(0, 13), () => { receipt.querySelector('h3').focus(); receipt.scrollIntoView?.({ block: 'nearest' }); }, 'executed');
      if (audit.receipt.issueUrl) add(audit.receipt.destination?.label || 'GitHub issue', () => {
        const link = document.createElement('a');
        link.href = audit.receipt.issueUrl;
        link.target = '_blank';
        link.rel = 'noopener';
        link.click();
      }, 'executed');
    }
  }
  dialog.showModal();
}
export function notify(text, issueUrl) {
  const toast = byId('product-toast');
  toast.replaceChildren(document.createTextNode(text));
  if (issueUrl) {
    const link = create('a', ' View issue');
    link.href = issueUrl;
    toast.append(link);
  }
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 5500);
}
const policyLabels = {
  'source-integrity': 'Source integrity',
  'grounded-fields': 'Grounded fields',
  challenge: 'Two-model challenge',
  'related-mentions': 'Related mentions',
  'later-context': 'Later context',
  holds: 'Unresolved holds',
  'current-commitment': 'Current version',
  'human-authorization': 'Named approval',
  'approval-state': 'Approval state',
  'authorized-destination': 'Destination',
  'execution-claim': 'Execution claim',
};

export function policyLabel(id) {
  return policyLabels[id] || id.replaceAll('-', ' ');
}

const receiptDateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short',
});
function receiptDate(iso) {
  const date = new Date(iso);
  return iso && Number.isFinite(date.valueOf()) ? receiptDateFormat.format(date) : 'Unavailable';
}

export function receiptDetails(receipt, { identical = false, replay } = {}) {
  const card = create('article', '', 'receipt-view');
  const header = create('header', '', 'receipt-header');
  const title = create('h3', receipt.action?.title || 'GitHub issue', 'receipt-title');
  title.tabIndex = -1;
  const chip = create('span', 'Executed', 'commitment-chip');
  chip.dataset.status = 'executed';
  header.append(title, chip);
  if (receipt.issueUrl) {
    const issue = create('a', receipt.destination?.kind === 'webhook' ? 'Open stored delivery' : 'Open GitHub issue');
    issue.href = receipt.issueUrl;
    header.append(issue);
  }
  const fields = create('dl', '', 'receipt-fields');
  const add = (label, value) => {
    const cell = create('div');
    const term = create('dt', label);
    const description = create('dd', typeof value === 'string' ? value : '');
    if (typeof value !== 'string') description.append(value);
    cell.append(term, description);
    fields.append(cell);
  };
  add('Operator', receipt.operator || 'Unavailable');
  add('Approved at', receiptDate(receipt.approvedAt));
  add('Executed at', receiptDate(receipt.executedAt));
  const modelNames = create('div', '', 'receipt-models');
  const calls = receipt.challenge?.calls || [];
  for (const [index, call] of calls.entries()) {
    modelNames.append(create('span', (index === 0 ? 'A' : 'B') + ' · ' + (call.model || call.framing)));
  }
  add('Models (A/B)', calls.length ? modelNames : 'Unavailable');
  const hashRow = create('div', '', 'receipt-hash');
  if (receipt.sourceHash) {
    const hash = create('code', receipt.sourceHash.slice(0, 14) + '…');
    hashRow.append(hash, button('Copy source hash', async () => {
      try { await navigator.clipboard.writeText(receipt.sourceHash); notify('Source hash copied.'); }
      catch { hash.textContent = receipt.sourceHash; }
    }, 'quiet'));
  }
  add('Source hash', receipt.sourceHash ? hashRow : 'Unavailable');
  const replayRow = create('div', '', 'receipt-replay');
  const replayState = create('span', identical ? 'Identical ✓' : replay ? 'Awaiting replay' : 'Not verified');
  replayState.dataset.identical = String(identical);
  replayRow.append(replayState);
  if (replay) replayRow.append(button('Replay receipt', replay, 'quiet'));
  add('Replay', replayRow);
  const details = create('details', '', 'receipt-policy');
  const checks = receipt.policy || [];
  const passed = checks.filter(check => check.passed).length;
  const list = create('ul');
  for (const check of checks) {
    list.append(create('li', (check.passed ? 'Pass · ' : 'Blocked · ') + policyLabel(check.id) + ' — ' + check.explanation));
  }
  details.append(create('summary', passed === checks.length ? passed + ' checks passed' : passed + '/' + checks.length + ' checks passed'), list);
  details.hidden = !checks.length;
  card.append(header, fields, details);
  return card;
}
function commandRows() {
  return [
    ['Load sample notes', () => byId('sample').click()],
    ['Run guided demo', () => byId('guided-demo').click()],
    ['Extract handoff', () => byId('extract').click(), byId('extract').disabled],
    ['Accept selected commitment for review', () => selected && actions(selected, 'accept'), !selected],
    ['Reject selected commitment', () => selected && actions(selected, 'reject'), !selected],
    ['Open commitment inspector', showInspector],
    ['Open Reliability Lab', () => byId('reliability').scrollIntoView?.()],
    ['Toggle theme', () => byId('theme-toggle').click()],
    ...items.map(item => ['Jump to ' + item.title, () => select(item, true)]),
  ];
}
function filterCommands() {
  const raw = byId('command-search').value.toLowerCase().trim();
  const options = byId('command-options');
  const choices = commandRows().filter(([label, , unavailable]) => !unavailable && label.toLowerCase().includes(raw));
  options.replaceChildren(...choices.map(([label, run]) => button(label, () => {
    byId('commands-dialog').close();
    run();
  })));
  if (!choices.length) options.append(create('p', 'No matching commands.'));
}
function openCommands(shortcuts = false) {
  const dialog = byId('commands-dialog');
  if (dialog.open) return;
  byId('shortcuts').open = shortcuts;
  byId('command-search').value = '';
  filterCommands();
  dialog.showModal();
  byId('command-search').focus();
}
export function initProduct(handleAction) {
  actions = handleAction;
  const themeToggle = byId('theme-toggle');
  const labelTheme = () => { themeToggle.textContent = document.documentElement.dataset.theme === 'light' ? 'Dark theme' : 'Light theme'; };
  labelTheme();
  themeToggle.onclick = () => {
    const update = () => {
      const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('tracehandoff-theme', next); } catch { /* Theme still works for this page. */ }
      labelTheme();
    };
    if (document.startViewTransition && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(update);
    else update();
  };
  byId('notes-view-toggle').onclick = () => {
    const read = byId('notes-read').hidden;
    noteMode(read);
    byId(read ? 'notes-read' : 'notes').focus();
  };
  byId('command-open').onclick = () => openCommands();
  byId('command-search').oninput = filterCommands;
  byId('command-search').onkeydown = (event) => {
    if (event.key !== 'Enter' && event.key !== 'ArrowDown') return;
    const first = byId('command-options').querySelector('button');
    if (!first) return;
    event.preventDefault();
    if (event.key === 'Enter') first.click();
    else first.focus();
  };
  for (const tab of document.querySelectorAll('[data-workspace-tab]')) {
    tab.onclick = () => tab.dataset.workspaceTab === 'inspector' ? showInspector() : showView(tab.dataset.workspaceTab);
  }
  document.addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !document.querySelector('dialog[open]')) {
      event.preventDefault();
      openCommands();
      return;
    }
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey ||
        event.target.matches?.('input,textarea,select,[contenteditable]') || document.querySelector('dialog[open]')) return;
    const key = event.key.toLowerCase();
    if (key === '?') { event.preventDefault(); openCommands(true); }
    if (!selected) return;
    if (key === 'j' || key === 'k') {
      event.preventDefault();
      const step = key === 'j' ? 1 : -1;
      select(items[(items.indexOf(selected) + step + items.length) % items.length], true);
    }
    if (['a', 'r', 'e'].includes(key)) {
      event.preventDefault();
      actions(selected, { a: 'accept', r: 'reject', e: 'edit' }[key]);
    }
  });
}
