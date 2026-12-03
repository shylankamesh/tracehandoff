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
function description(span) {
  const resolved = span.field === 'deadline' && span.item.displayAudit?.due;
  return nameOf[span.field] + ' · ' + span.quote + (resolved && resolved !== span.quote ? ' → ' + resolved : '');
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
  const fieldsFound = fields(item);
  if (fieldsFound.length) {
    const row = create('div', '', 'field-group');
    for (const span of fieldsFound) {
      const pill = button(nameOf[span.field] + ' · ' + span.quote, () => jumpSpan(span), 'field-pill');
      pill.dataset.field = span.field;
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
      const receipt = receiptDetails(audit.receipt);
      auditDetails.append(receipt);
      add('Receipt · ' + audit.receipt.id.slice(0, 13), () => { receipt.open = true; receipt.querySelector('summary').focus(); }, 'executed');
      if (audit.receipt.issueUrl) add('GitHub issue', () => {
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
export function receiptDetails(receipt) {
  const details = create('details', '', 'receipt-view');
  const body = create('div');
  details.append(create('summary', 'Audit receipt · ' + receipt.id.slice(0, 13)), body);
  for (const [name, value] of [
    ['Operator', receipt.operator], ['Approved', receipt.approvedAt], ['Executed', receipt.executedAt],
    ['Model checks', receipt.challenge?.calls?.map(call => call.model || call.framing).join(' · ')],
  ]) {
    if (value) body.append(create('p', name + ' · ' + value));
  }
  if (receipt.sourceHash) {
    const hash = create('p', 'Source SHA-256 · ' + receipt.sourceHash.slice(0, 14) + '…');
    body.append(hash, button('Copy source hash', async () => {
      try { await navigator.clipboard.writeText(receipt.sourceHash); notify('Source hash copied.'); }
      catch { hash.textContent = 'Source SHA-256 · ' + receipt.sourceHash; }
    }));
  }
  const policy = create('ul');
  for (const check of receipt.policy || []) {
    policy.append(create('li', (check.passed ? 'Pass · ' : 'Blocked · ') + check.id + ' · ' + check.explanation));
  }
  body.append(policy);
  return details;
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
