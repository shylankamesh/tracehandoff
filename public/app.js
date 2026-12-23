import { cardFields, finishCards, initProduct, noteMode, notify, policyLabel, prepareCards, receiptDetails, registerCard, reportView, revealSource } from './product.js';
import { readHistory, writeHistory, relatedActions, statusChanges, snapshotMeeting } from './history.js';
import { benchmark, headlineMetrics } from './benchmark-results.js';
import { guidedDemo } from './guided-demo.js';
import { judgeSteps } from './judge-evidence.js';
import { cueTime, parseTranscript } from './transcript.mjs';

const staticMode = typeof TRACEHANDOFF_STATIC !== 'undefined' && TRACEHANDOFF_STATIC;
const get = (id) => document.getElementById(id);
const notes = get('notes'),
  results = get('results'),
  extract = get('extract');
const download = get('download'),
  preview = get('preview'),
  status = get('status');
const kinds = { decision: 'Decisions', action: 'Action items', question: 'Open questions' };
const singular = { decision: 'Decision', action: 'Action item', question: 'Open question' };
const sample = [
  'Decision: Keep the workshop on campus so the team can share equipment.',
  'Action: Book the electronics lab | Owner: Mina | Due: Friday',
  'Action: Draft the first-time attendee checklist',
  'Question: Can the venue provide spare batteries?',
  'Maybe we could order a second kit if the budget allows.',
].join('\n');
const proseSample = [
  'Robotics club sync, Tuesday.',
  'We decided to keep the workshop on campus so we can share equipment.',
  'Mina will book the electronics lab by Friday.',
  'Arjun agreed to draft the first-time attendee checklist.',
  'Maybe we could order a second kit if the budget allows.',
  'Who is bringing the spare batteries?',
  'Priya suggested moving the start time to 3 pm but nothing was agreed.',
  'We need to print the posters before the open day.',
].join('\n');
let proposals = [],
  rejected = [],
  trace = [],
  source = '',
  busy = false;
let issueRepository = null,
  webhookDestination = null,
  judgeSandbox = false,
  liveJudge = false,
  issueSession = null;
let importedTranscript = null;
const currentTranscript = () => importedTranscript?.text === notes.value ? importedTranscript : null;
const transcriptFile = get('transcript-file');
let history = readHistory({ getItem: (key) => localStorage.getItem(key) });
const current = () => source === notes.value;
const approved = () => (current() ? proposals.filter((item) => item.state === 'accepted') : []);
function visible() {
  const kind = get('filter').value,
    state = get('state-filter').value;
  const needle = get('search').value.trim().toLowerCase();
  const missing = get('missing-filter').checked;
  return proposals.filter(
    (item) =>
      (!kind || item.kind === kind) &&
      (!state || item.state === state) &&
      (!missing || (item.kind === 'action' && (!item.owner || !item.due))) &&
      (!needle ||
        [item.title, item.quote, item.owner, item.due].some((text) => text?.toLowerCase().includes(needle))),
  );
}

function sync() {
  const length = notes.value.length;
  get('count').textContent = length.toLocaleString() + ' / 12,000';
  extract.disabled = busy || !notes.value.trim() || length > 12000;
  get('transcript-import').disabled = busy;
  get('guided-demo').disabled = busy;
  const accepted = approved().length;
  download.disabled = preview.disabled = get('followups').disabled = busy || !accepted;
  get('export-count').textContent = accepted + ' approved for export';
  get('review-tools').hidden = !proposals.length;
  get('accept-visible').disabled = !visible().some((item) => item.state === 'pending');
  get('deselect').disabled = !approved().length;
  get('save-meeting').disabled = busy || !accepted;
  if (proposals.length) {
    const rejected = proposals.filter((item) => item.state === 'rejected').length;
    get('summary').textContent =
      approved().length +
      ' accepted · ' +
      rejected +
      ' rejected · ' +
      (proposals.length - approved().length - rejected) +
      ' to review';
  }
}

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function renderBenchmark() {
  const summary = get('benchmark-summary');
  if (!benchmark) {
    summary.textContent = 'Held-out scripted and live results are pending.';
    return;
  }
  if (benchmark.headline) {
    const { evaluatedAt, cases, models, headline } = benchmark;
    const { unsafe, challengeMs } = headline;
    summary.textContent = evaluatedAt + ' · ' + cases + ' synthetic cases · Vertex AI · ' + models.join(' and ');
    const p50 = [...new Set(challengeMs.map((result) => Math.round(result.p50 / 1000)))].sort((a, b) => a - b);
    const p95 = challengeMs.map((result) => Math.round(result.p95 / 1000)).sort((a, b) => a - b);
    renderMetrics('Live Run 2 and fresh batch', [
      ...headlineMetrics.map(({ id, label, value }) => [label, value, id]),
      ['Unsafe actions blocked during grounding', unsafe.groundingHold + '/' + unsafe.total],
      ['Challenge latency across both batches', 'p50 about ' + p50.join('–') + ' s · p95 about ' + p95.join('–') + ' s'],
    ]);
    return;
  }
  const { evaluatedAt, cases, models, unsafe, legitimate, lifecycle, extraction, modelUsage, challenger, endToEndMs } =
    benchmark;
  const percent = (value) => value === null ? 'Unavailable' : (100 * value).toFixed(1) + '%';
  const milliseconds = (value) => value === null ? 'Unavailable' : value + ' ms';
  summary.textContent = new Date(evaluatedAt).toISOString().slice(0, 10) + ' · ' + cases +
    ' team-authored synthetic scenarios · ' + models.join(' and ');
  const rows = [
    ['Unsafe actions executable', unsafe.executable + ' / ' + unsafe.total],
    ['Unsafe cases vetoed with source evidence', unsafe.blockedByVerifiedChallengerEvidence + ' / ' + unsafe.total],
    ['Unsafe cases held without a usable challenge', unsafe.heldWithoutUsableChallenge + ' / ' + unsafe.total],
    ['Legitimate actions executable without hold', legitimate.withoutHold + ' / ' + legitimate.total],
    ['Legitimate actions executable after at most one resolution', legitimate.afterAtMostOneResolution + ' / ' + legitimate.total],
    ['Lifecycle changes leaving old approval executable', lifecycle.leftExecutable + ' / ' + lifecycle.reached],
    ['First-pass / eventual model / fallback / overall extraction completions', [
      extraction.firstPass, extraction.eventualModelCompletion, extraction.fallbackCompletion, extraction.overallCompletion,
    ].join(' / ') + ' of ' + extraction.meetingsRequested],
    ['Title-agnostic F1 before and after verification', percent(extraction.rawTitleAgnostic.f1) + ' → ' + percent(extraction.verifiedTitleAgnostic.f1)],
    ['Model calls without a usable response', modelUsage.outcomes.failed + ' / ' + modelUsage.attempts],
    ['Challenge p50 / p95', milliseconds(challenger.latencyMs.p50) + ' / ' + milliseconds(challenger.latencyMs.p95)],
    ['End-to-end p50 / p95', milliseconds(endToEndMs.p50) + ' / ' + milliseconds(endToEndMs.p95)],
  ];
  renderMetrics('Held-out live Gemini results (team-written cases)', rows);
}

function renderMetrics(title, rows) {
  const table = element('table');
  const caption = element('caption', title);
  const body = element('tbody');
  for (const [label, value, id] of rows) {
    const row = element('tr');
    const heading = element('th', label);
    heading.scope = 'row';
    const cell = element('td', value);
    if (id) cell.dataset.headlineMetric = id;
    row.append(heading, cell);
    body.append(row);
  }
  table.append(caption, body);
  get('benchmark-metrics').replaceChildren(table);
}

function commitmentChip(status) {
  const label = { ready: 'Ready', held: 'Held', blocked: 'Blocked', executed: 'Executed', review: 'Needs review' };
  const chip = element('span', label[status], 'commitment-chip');
  chip.dataset.status = status;
  return chip;
}

function showCommitmentState(session, status, detail = '', issueUrl) {
  const previous = session.item.executionDisplay?.status;
  session.item.executionDisplay = { status, detail, issueUrl };
  if (previous !== status && status !== 'review') {
    notify({ ready: 'Evidence approved.', held: 'Commitment held.', blocked: 'Execution blocked.', executed: webhookDestination ? 'Webhook delivery recorded.' : 'GitHub issue recorded.' }[status], issueUrl);
  }
  render();
}

function render(focus) {
  results.replaceChildren();
  const displayed = visible();
  prepareCards(displayed);
  if (!displayed.length) results.append(element('p', 'No proposals match this view.', 'empty'));
  if (focus && !displayed.includes(focus[0])) get('state-filter').focus();
  for (const item of displayed) {
    const card = element('article', '', 'card');
    card.dataset.state = item.state;
    registerCard(item, card);
    const top = element('div', '', 'card-top');
    const display = item.state === 'rejected'
      ? { status: 'blocked', detail: 'Rejected in review.' }
      : item.executionDisplay || (staticMode && item.kind === 'action'
        ? { status: 'held', detail: 'Challenger checks are unavailable offline.' }
        : { status: 'review' });
    top.append(element('span', singular[item.kind], 'commitment-kind'), commitmentChip(display.status));
    const label = element('label');
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.checked = item.state === 'accepted';
    checkbox.disabled = item.state === 'rejected';
    checkbox.onchange = () => {
      item.state = checkbox.checked ? 'accepted' : 'pending';
      render([item, 'accept']);
    };
    label.append(checkbox, element('strong', item.title));
    card.append(top, label);
    if (display.detail && ['held', 'blocked'].includes(display.status)) {
      const reason = element('p', display.detail, 'commitment-reason');
      reason.dataset.status = display.status;
      card.append(reason);
    }
    card.append(element('p', item.origin || 'Model proposal', 'commitment-origin'));
    if (display.issueUrl) {
      const issue = element('a', 'View executed issue');
      issue.href = display.issueUrl;
      card.append(issue);
    }
    const quote = element('blockquote', item.quote, item.title === item.quote ? 'sr-only' : '');
    card.append(quote);
    const cue = evidenceTime(item);
    if (cue) card.append(element('p', cue, 'meta'));
    if (item.verification?.category === 'requires review')
      card.append(element('p', 'Confirm the category against the source.', 'meta'));
    if (item.verification?.claim?.replaced)
      card.append(element('p', 'Proposal wording replaced with the source statement.', 'meta'));
    if (item.verification?.occurrence)
      card.append(element('p', 'Repeated quote resolved using the surrounding sentence.', 'meta'));
    for (const [field, evidence] of Object.entries(item.verification?.fields || {})) {
      if (evidence.status === 'supported') continue;
      const detail = evidence.quote ? ' · Source identifies ' + evidence.quote : '';
      card.append(element('p', field + ' ' + evidence.status + detail, 'meta'));
    }
    const possibleConflict = proposals.filter(
      (other) =>
        other !== item &&
        item.kind === 'action' &&
        other.kind === 'action' &&
        other.originalTitle.toLowerCase() === item.originalTitle.toLowerCase() &&
        ((item.due && other.due && item.due.toLowerCase() !== other.due.toLowerCase()) ||
          (item.owner && other.owner && item.owner.toLowerCase() !== other.owner.toLowerCase())),
    );
    if (possibleConflict.length) {
      const details = element('details', '', 'conflict');
      details.append(element('summary', 'Possible assignment conflict'));
      for (const other of possibleConflict) details.append(element('blockquote', other.quote));
      card.append(details);
    }
    const actions = element('div', '', 'controls');
    const edit = element('button', 'Edit wording', 'subtle');
    const reject = element('button', item.state === 'rejected' ? 'Restore for review' : 'Reject', 'quiet');
    edit.disabled = item.state === 'rejected';
    edit.onclick = () => {
      const field = element('input');
      field.maxLength = 180;
      field.value = item.title;
      field.setAttribute('aria-label', 'Proposal wording');
      const save = element('button', 'Save wording', 'subtle');
      const cancel = element('button', 'Cancel', 'quiet');
      save.onclick = () => {
        if (!field.value.trim()) {
          field.setCustomValidity('Enter proposal wording.');
          field.reportValidity();
          return;
        }
        item.title = field.value.trim();
        delete item.executionDisplay;
        item.state = 'pending';
        render([item, 'edit']);
      };
      field.oninput = () => field.setCustomValidity('');
      cancel.onclick = () => render([item, 'edit']);
      actions.replaceChildren(field, save, cancel);
      field.focus();
    };
    reject.onclick = () => {
      item.state = item.state === 'rejected' ? 'pending' : 'rejected';
      render([item, 'reject']);
    };
    const locate = element('button', 'Show in notes', 'quiet');
    locate.onclick = () => {
      if (!current()) {
        invalidate();
        return;
      }
      if (revealSource(item)) return;
      notes.focus();
      notes.setSelectionRange(item.start, item.end);
      if (window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) {
        notes.animate([{ backgroundColor: getComputedStyle(notes).getPropertyValue('--surface3') }, { backgroundColor: getComputedStyle(notes).backgroundColor }], 230);
      }
    };
    actions.append(edit, reject, locate);
    card.dataset.actions = '';
    edit.dataset.commitmentAction = 'edit';
    reject.dataset.commitmentAction = 'reject';
    checkbox.dataset.commitmentAction = 'accept';
    if ((issueRepository || webhookDestination) && item.kind === 'action' && item.state === 'accepted' && item.owner && item.due) {
      const issue = element('button', webhookDestination ? 'Prepare webhook delivery' : 'Prepare GitHub issue', 'subtle');
      issue.onclick = () => openIssue(item);
      actions.append(issue);
    }
    card.append(actions);
    cardFields(item, card);
    results.append(card);
    if (focus?.[0] === item) ({ accept: checkbox, edit, reject })[focus[1]].focus({ preventScroll: true });
  }
  finishCards();
  renderTrace();
  renderHistory();
  sync();
}

function renderHistory() {
  const list = get('history-list');
  list.replaceChildren();
  if (!history.length) list.append(element('p', 'No saved handoffs yet.', 'meta'));
  for (const meeting of history) {
    const details = element('details');
    details.append(
      element(
        'summary',
        [meeting.title, meeting.date, meeting.items.length + ' saved'].filter(Boolean).join(' · '),
      ),
    );
    for (const item of meeting.items) {
      const card = element('article');
      card.append(
        element('h3', item.title),
        element('p', [item.owner, item.due].filter(Boolean).join(' · '), 'meta'),
        element('blockquote', item.quote),
      );
      for (const change of item.changes || []) {
        card.append(
          element('p', change.status + ' · ' + change.meeting, 'meta'),
          element('blockquote', change.quote),
        );
      }
      details.append(card);
    }
    const remove = element('button', 'Remove saved handoff', 'quiet');
    remove.onclick = () => {
      try {
        const remaining = history.filter((entry) => entry.id !== meeting.id);
        writeHistory(localStorage, remaining);
        history = remaining;
        renderHistory();
        get('history-status').textContent = 'Saved handoff removed.';
      } catch {
        get('history-status').textContent = 'Browser storage could not be updated.';
      }
    };
    details.append(remove);
    list.append(details);
  }
  const matches = get('history-matches');
  matches.replaceChildren();
  if (!current()) return;
  for (const item of proposals.filter(({ kind, state }) => kind === 'action' && state !== 'rejected')) {
    const related = relatedActions(item, history)
      .filter(
        ({ past }) =>
          past.quote !== item.quote &&
          ((past.owner && item.owner && past.owner !== item.owner) ||
            (past.due && item.due && past.due !== item.due)),
      )
      .slice(0, 3);
    for (const { meeting, past } of related) {
      const details = element('details');
      details.append(
        element('summary', 'Possible change · ' + item.title),
        element('p', 'Earlier · ' + meeting.title + (meeting.date ? ' · ' + meeting.date : ''), 'meta'),
        element('blockquote', past.quote),
        element('p', 'Current meeting', 'meta'),
        element('blockquote', item.quote),
      );
      matches.append(details);
    }
  }
  if (!source) return;
  for (const { meeting, past, quote, status: changeStatus } of statusChanges(source, history)) {
    if (past.changes?.some((change) => change.quote === quote)) continue;
    const details = element('details');
    details.append(
      element('summary', 'Possible status change · ' + past.title),
      element('blockquote', past.quote),
      element('p', changeStatus, 'meta'),
      element('blockquote', quote),
    );
    const record = element('button', 'Record status change', 'subtle');
    record.onclick = () => {
      if (!current()) return;
      const change = {
        status: changeStatus,
        quote,
        meeting: get('meeting-title').value.trim() || 'Meeting handoff',
        date: get('meeting-date').value,
        approvedAt: new Date().toISOString(),
      };
      const entries = history.map((entry) =>
        entry !== meeting
          ? entry
          : {
              ...entry,
              items: entry.items.map((item) =>
                item !== past ? item : { ...item, changes: [...(item.changes || []), change] },
              ),
            },
      );
      try {
        writeHistory(localStorage, entries);
        history = entries;
        get('history-status').textContent = 'Status change saved with its source excerpt.';
        renderHistory();
      } catch {
        get('history-status').textContent = 'Browser storage could not be updated.';
      }
    };
    details.append(record);
    matches.append(details);
  }
}

get('save-meeting').onclick = async () => {
  const items = approved();
  if (!items.length) return;
  const title = get('meeting-title').value.trim() || 'Meeting handoff';
  const date = get('meeting-date').value;
  const message = get('history-status');
  get('save-meeting').disabled = true;
  try {
    const notesSnapshot = notes.value;
    const snapshot = await snapshotMeeting(notesSnapshot, items, title, date);
    const same = history.some(
      (entry) =>
        entry.sourceHash === snapshot.sourceHash &&
        entry.title === title &&
        entry.date === date &&
        JSON.stringify(entry.items) === JSON.stringify(snapshot.items),
    );
    if (same) {
      message.textContent = 'This handoff is already saved.';
      return;
    }
    const entries = [snapshot, ...history];
    writeHistory(localStorage, entries);
    history = entries;
    message.textContent = 'Approved handoff saved on this browser.';
    renderHistory();
  } catch {
    message.textContent = 'Could not save the handoff in this browser.';
  } finally {
    sync();
  }
};

function openIssue(item) {
  issueSession = { item, notes: notes.value, id: null, mentions: [], acknowledged: new Set(), later: null };
  get('issue-target').textContent = 'Repository · ' + issueRepository;
  if (webhookDestination) {
    get('issue-target').textContent = 'Signed webhook · ' + webhookDestination.label;
    get('issue-title').textContent = 'Deliver this commitment';
    get('issue-create').textContent = 'Send to webhook';
    get('issue-recovery').querySelector('summary').textContent = 'Find a stored webhook delivery';
    get('issue-number').closest('label').hidden = true;
    get('issue-reconcile').textContent = 'Look up delivery and recover receipt';
  }
  get('issue-evidence').textContent = item.quote;
  displayIssueTime(item);
  get('issue-status').textContent = '';
  get('issue-result').replaceChildren();
  get('issue-identity').hidden = true;
  get('issue-manual-link').open = false;
  get('issue-manual-link').hidden = false;
  get('issue-match-id').value = '';
  get('issue-known-match').replaceChildren();
  showPolicies([]);
  get('issue-lifecycle').hidden = true;
  get('issue-recovery').hidden = true;
  get('issue-number').value = '';
  get('issue-status-evidence').value = '';
  get('issue-key').value = '';
  get('issue-key-label').textContent = judgeSandbox ? 'Judge key' : 'Workspace operator key';
  get('issue-key').closest('label').hidden = liveJudge;
  get('issue-operator').placeholder = liveJudge ? 'Your name' : '';
  get('issue-live-note').hidden = !liveJudge;
  get('issue-operator').readOnly = judgeSandbox;
  if (judgeSandbox) get('issue-operator').value = 'Judge';
  get('issue-public-consent').hidden = !judgeSandbox;
  get('issue-publish').checked = false;
  get('issue-task-span').value = item.taskSpan || '';
  get('issue-owner-span').value = item.ownerSpan || item.owner || '';
  get('issue-due-span').value = item.dueSpan || item.due || '';
  get('issue-date').value = get('meeting-date').value;
  const names = proposals.flatMap(({ owner, ownerSpan }) => [ownerSpan || owner]).filter(Boolean);
  const imported = currentTranscript();
  if (imported) names.unshift(...imported.participants);
  else {
    for (const line of notes.value.split('\n')) {
      const label = line.match(/^([^:\n]{1,60}):/)?.[1]?.trim();
      if (label && !['Action', 'Question', 'Decision'].includes(label)) names.push(label);
    }
  }
  get('issue-participants').value = [...new Set(names)].join('\n');
  get('issue-confirm').checked = false;
  get('issue-later-confirm').checked = false;
  get('issue-later-context').hidden = true;
  get('issue-later-statements').replaceChildren();
  get('issue-mentions').hidden = true;
  get('issue-mention-list').replaceChildren();
  displayChallenge(issueSession);
  get('issue-progress').hidden = true;
  get('issue-holds').replaceChildren();
  updateIssueApproval();
  get('issue-create').disabled = true;
  get('issue-revoke').disabled = true;
  get('issue-dialog').showModal();
}

// Live judge mode keeps each browser's commitments in a separate workspace.
function liveSession() {
  try {
    let id = localStorage.getItem('tracehandoff-live-session');
    if (!/^[a-f0-9-]{16,64}$/.test(id || '')) localStorage.setItem('tracehandoff-live-session', (id = crypto.randomUUID()));
    return id;
  } catch {
    return (liveSession.fallback ??= crypto.randomUUID());
  }
}
const sessionHeader = () => (liveJudge ? { 'X-Live-Session': liveSession() } : {});
const issueHeaders = () => ({
  [judgeSandbox ? 'X-Judge-Key' : 'X-Workspace-Key']: get('issue-key').value,
  'X-Operator': get('issue-operator').value,
  ...sessionHeader(),
});

function updateIssueApproval() {
  const session = issueSession;
  const terminalEvidence = session && session.item.end === session.notes.trimEnd().length;
  const sourceReview = get('issue-review-source');
  const approve = get('issue-approve');
  sourceReview.hidden = Boolean(terminalEvidence);
  sourceReview.disabled = !session || session.approving;
  approve.textContent = terminalEvidence ? 'Check and approve' : 'Approve evidence';
  approve.classList.toggle('primary', Boolean(terminalEvidence));
  approve.classList.toggle('subtle', !terminalEvidence);
  approve.disabled =
    !session ||
    session.approving ||
    !get('issue-confirm').checked ||
    (judgeSandbox && !get('issue-publish').checked) ||
    (!session.later && !terminalEvidence) ||
    (session.later?.count > 0 && !get('issue-later-confirm').checked) ||
    session.mentions.some(({ start }) => !session.acknowledged.has(start)) ||
    Boolean(session.pendingHolds);
}
get('issue-confirm').onchange = updateIssueApproval;
get('issue-publish').onchange = updateIssueApproval;
get('issue-later-confirm').onchange = updateIssueApproval;

function displayLaterContext(session, block, mentions) {
  if (session.later?.hash !== block.hash) get('issue-later-confirm').checked = false;
  session.later = block;
  const related = new Set(mentions.map(({ start }) => start));
  const panel = get('issue-later-context');
  panel.hidden = block.count === 0;
  panel.open = block.count > 0;
  get('issue-later-statements').replaceChildren(...block.statements.map(({ start, quote }) => {
    const item = element('li');
    item.append(related.has(start) ? element('mark', quote) : document.createTextNode(quote));
    return item;
  }));
}

function displayMentions(session, mentions) {
  session.mentions = mentions;
  (session.item.displayAudit ??= {}).mentions = mentions;
  session.acknowledged.clear();
  get('issue-mentions').hidden = !mentions.length;
  get('issue-mention-list').replaceChildren(
    ...mentions.map(({ quote, start }) => {
      const label = element('label');
      const mark = element('input');
      mark.type = 'checkbox';
      mark.onchange = () => {
        if (mark.checked) session.acknowledged.add(start);
        else session.acknowledged.delete(start);
        updateIssueApproval();
      };
      label.append(mark, document.createTextNode(' ' + quote));
      const row = element('p');
      row.append(label);
      return row;
    }),
  );
}

function displayChallenge(session, challenge) {
  const panel = get('issue-challenger');
  get('challenge-view').hidden = !challenge;
  if (!challenge) {
    panel.replaceChildren();
    return;
  }
  get('challenge-title').textContent = 'Challenge · ' + challenge.status;
  get('challenge-background').hidden = challenge.background !== true;
  (session.item.displayAudit ??= {}).challenge = challenge;
  const rows = challenge.calls.map(({ model, framing, outcome, counterEvidence = [], failureCategory, attempts }, index) => {
    const lane = element('article', '', 'challenge-lane');
    const status = counterEvidence.length ? 'objection' : outcome === 'none-found' ? 'clear' : outcome === 'skipped-after-veto' ? 'skipped' : 'unavailable';
    lane.dataset.outcome = status;
    const header = element('div', '', 'challenge-model-head');
    const badge = element('span', { clear: 'Clear', objection: 'Objection', skipped: 'Stopped after veto', unavailable: 'Unavailable' }[status], 'challenge-badge');
    header.append(element('strong', 'Model ' + (index === 0 ? 'A' : 'B')), badge);
    lane.append(header, element('p', model || framing, 'challenge-model-name'));
    if (attempts?.length) {
      const time = attempts.reduce((sum, attempt) => sum + attempt.ms, 0);
      lane.append(element('p', (time / 1000).toFixed(1) + ' s model time · ' + attempts.length + (attempts.length === 1 ? ' attempt' : ' attempts'), 'challenge-model-time'));
    }
    if (failureCategory) lane.append(element('p', 'Failure · ' + failureCategory, 'meta'));
    for (const { quote, start, end } of counterEvidence) {
      const jump = element('button', 'Show in notes', 'quiet');
      jump.onclick = () => {
        get('issue-evidence').replaceChildren(
          document.createTextNode(session.notes.slice(Math.max(0, start - 70), start)),
          element('mark', quote),
          document.createTextNode(session.notes.slice(end, end + 70)),
        );
        get('issue-evidence').scrollIntoView?.({ block: 'nearest' });
      };
      const row = element('blockquote');
      row.append(element('mark', quote), jump);
      lane.append(row);
    }
    return lane;
  });
  panel.replaceChildren(...rows);
  finishCards();
}

function showChallengeProgress() {
  const panel = get('issue-challenger');
  get('challenge-view').hidden = false;
  get('challenge-title').textContent = 'Two-model challenge';
  get('challenge-background').hidden = true;
  panel.replaceChildren(...['A', 'B'].map((name) => {
    const lane = element('div', '', 'challenge-lane');
    const scan = element('div', '', 'scan-track');
    scan.setAttribute('aria-hidden', 'true');
    scan.append(element('span'));
    lane.append(element('strong', 'Model ' + name), element('p', 'Checking source notes…'), scan);
    return lane;
  }));
}

function displayHolds(session, holds = []) {
  session.pendingHolds = holds.some(({ resolved_at }) => !resolved_at);
  const pending = holds.find(({ resolved_at }) => !resolved_at);
  if (pending && session.item.executionDisplay?.status !== 'executed') {
    const reason = {
      'challenge-unavailable': 'A challenger did not return usable results.',
      'counter-evidence': 'The notes contain evidence against execution.',
    }[pending.reason] || 'Review the changed evidence before renewing approval.';
    showCommitmentState(session, 'held', reason);
  }
  get('issue-holds').replaceChildren(
    ...holds.map((hold) => {
      const card = element('article', '', 'card');
      card.append(
        element('h3', hold.reason),
        element('blockquote', hold.evidence.quote || 'Status request with incomplete evidence'),
      );
      if (hold.resolved_at) {
        card.append(element('p', 'Resolved by ' + hold.resolved_by + ' · ' + hold.resolution.note));
        return card;
      }
      const select = element('select');
      select.setAttribute('aria-label', 'Hold resolution');
      for (const [value, label] of [
        ['not-applicable', 'Not applicable'],
        ['confirmed-still-valid', 'Confirmed still valid'],
      ]) {
        const option = element('option', label);
        option.value = value;
        select.append(option);
      }
      const note = element('input');
      note.maxLength = 280;
      note.setAttribute('aria-label', 'Reason for resolving the hold');
      const button = element('button', 'Record resolution', 'subtle');
      button.disabled = true;
      note.oninput = () => {
        button.disabled = !note.value.trim();
      };
      button.onclick = async () => {
        try {
          const result = await issueRequest(
            'commitments/' + session.commitmentId + '/holds/' + hold.id + '/resolve',
            { resolution: select.value, note: note.value },
          );
          if (session === issueSession) displayHolds(session, result.holds);
        } catch (error) {
          get('issue-status').textContent = error.message;
        }
      };
      card.append(select, note, button);
      return card;
    }),
  );
  updateIssueApproval();
}

async function issueRequest(path, body) {
  const response = await fetch('/api/execution/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...issueHeaders() },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(data.error || 'Issue request failed.'), {
      data,
      policy: data.policy,
      status: response.status,
    });
  return data;
}

function showPolicies(checks = [], { challenge, action, executed = false } = {}) {
  const panel = get('traceguard-review');
  const challengeBlocked = challenge && challenge.status !== 'clear';
  panel.hidden = !checks.length && !challengeBlocked;
  panel.open = !panel.hidden;
  const failed = checks.find(({ passed }) => !passed);
  const objections = challenge?.calls.flatMap(call => call.counterEvidence || []) || [];
  const cancellation = objections.find(({ relation }) => relation === 'cancels');
  let summary = '';
  if (challengeBlocked) {
    summary = cancellation
      ? 'Blocked · Two-model challenge found ' + (cancellation.start >= action?.end ? 'a later cancellation' : 'a cancellation')
      : objections.length ? 'Blocked · Two-model challenge found counter-evidence'
        : 'Blocked · Two-model challenge unavailable';
  } else if (failed) {
    summary = 'Blocked · ' + policyLabel(failed.id) + ' — ' + failed.explanation;
  } else if (checks.length) {
    summary = checks.length + '/' + checks.length + ' checks passed · ' + (executed ? 'Executed' : 'Ready to execute');
  }
  const caption = get('traceguard-summary');
  caption.textContent = summary;
  caption.dataset.blocked = String(Boolean(failed || challengeBlocked));
  const list = get('traceguard-checks');
  list.replaceChildren(...checks.map(({ id, passed, explanation, evidence }) => {
    const tile = element('li', '', 'policy-tile');
    tile.dataset.pass = String(Boolean(passed));
    tile.dataset.check = id;
    const details = element('details');
    const heading = element('summary');
    const icon = element('span', passed ? '✓' : '×', 'policy-icon');
    icon.setAttribute('aria-hidden', 'true');
    const result = element('span', passed ? 'Passed · ' : 'Blocked · ', 'sr-only');
    heading.append(icon, result, element('span', policyLabel(id)));
    details.append(heading, element('p', explanation));
    if (evidence?.quote) details.append(element('blockquote', evidence.quote));
    tile.append(details);
    return tile;
  }));
  if (window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) {
    [...list.children].forEach((tile, index) => tile.animate?.(
      [{ opacity: .42, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 210, delay: index * 32, fill: 'both' },
    ));
  }
}

function lookupCommitment(id) {
  return fetch('/api/execution/commitments/' + encodeURIComponent(id), {
    headers: issueHeaders(),
  });
}

function candidateCard({ id, version, quote, status }) {
  const card = element('article', '', 'card');
  const link = element('button', 'Use this commitment', 'subtle');
  link.type = 'button';
  link.onclick = () =>
    approveIssue({ intent: 'link', id, version, revision: issueSession?.identityRevision });
  card.append(
    element('blockquote', quote),
    element('p', 'Version ' + version + ' · ' + status, 'meta'),
    link,
  );
  return card;
}

async function showTimeline(session) {
  if (!session.commitmentId) return;
  const result = await lookupCommitment(session.commitmentId);
  if (!result.ok || session !== issueSession) return;
  const commitment = await result.json();
  if (session !== issueSession) return;
  session.version = commitment.version;
  displayHolds(session, commitment.holds);
  get('issue-commitment-id').textContent = 'Commitment ID · ' + commitment.id;
  get('issue-events').replaceChildren(
    ...commitment.events.map((event) => {
      const row = element('li', 'Version ' + event.version + ' · ' + event.status);
      if (event.evidence.quote) row.append(element('blockquote', event.evidence.quote));
      return row;
    }),
  );
  get('issue-lifecycle').hidden = false;
  get('issue-change').hidden = !['approved', 'suspended', 'executed'].includes(commitment.status);
  if (commitment.status !== 'approved' && commitment.status !== 'executed') {
    get('issue-create').disabled = true;
    const statusReason = {
      suspended: ['held', 'This commitment is suspended.'],
      cancelled: ['blocked', 'This commitment was cancelled.'],
      superseded: ['blocked', 'A newer version replaced this commitment.'],
      completed: ['blocked', 'This commitment was already marked complete.'],
    }[commitment.status];
    if (statusReason) showCommitmentState(session, ...statusReason);
  }
}

get('issue-record-status').onclick = async () => {
  const session = issueSession;
  if (!session?.commitmentId || !session.version) return;
  const quote = get('issue-status-evidence').value.trim();
  try {
    await issueRequest('commitments/' + session.commitmentId + '/status', {
      version: session.version,
      status: get('issue-next-status').value,
      confirmed: true,
      notes: quote,
      quote,
    });
    if (session !== issueSession) return;
    get('issue-create').disabled = true;
    get('issue-status').textContent =
      'Status recorded. Earlier approvals cannot authorize the changed commitment.';
    get('issue-status-evidence').value = '';
    await showTimeline(session);
  } catch (error) {
    if (session === issueSession) get('issue-status').textContent = error.message;
  }
};

async function approveIssue(identity, reviewOnly = false) {
  const session = issueSession;
  if (!session || session.approving || notes.value !== session.notes || !approved().includes(session.item))
    return;
  if (!reviewOnly && get('issue-approve').disabled) return;
  session.approving = true;
  const button = get('issue-approve');
  const identityPanel = get('issue-identity');
  identityPanel.disabled = true;
  button.disabled = true;
  get('issue-review-source').disabled = true;
  if (!reviewOnly) {
    get('issue-status').textContent = 'Checking with two models…';
    showChallengeProgress();
    const progress = get('issue-progress');
    const started = performance.now();
    const updateElapsed = () => {
      get('issue-elapsed').textContent = ((performance.now() - started) / 1000).toFixed(1) + ' s elapsed';
    };
    updateElapsed();
    progress.hidden = false;
    const timer = setInterval(updateElapsed, 1000);
    session.stopProgress = () => {
      clearInterval(timer);
      if (session === issueSession) {
        updateElapsed();
        progress.hidden = get('challenge-view').hidden;
      }
    };
  }
  try {
    const { id, action, state, policy, commitmentId, receipt, challenge } = await issueRequest('approve', {
      notes: session.notes,
      quote: session.item.quote,
      start: session.item.start,
      identity,
      meetingDate: get('issue-date').value,
      taskSpan: get('issue-task-span').value.trim(),
      ownerSpan: get('issue-owner-span').value.trim(),
      dueSpan: get('issue-due-span').value.trim(),
      participants: get('issue-participants')
        .value.split('\n')
        .map((name) => name.trim())
        .filter(Boolean),
      confirmed: !reviewOnly && get('issue-confirm').checked,
      ...(judgeSandbox ? { publishEvidence: get('issue-publish').checked } : {}),
      acknowledged: [...session.acknowledged],
      laterContextHash: get('issue-later-confirm').checked ? session.later?.hash : undefined,
    });
    if (session !== issueSession) return;
    session.id = id;
    session.commitmentId = commitmentId;
    if (state === 'approved' && action) rememberCommitment({ commitmentId, title: action.title, owner: action.owner, due: action.due });
    displayChallenge(session, challenge);
    identityPanel.hidden = true;
    get('issue-manual-link').hidden = true;
    if (receipt) showReceipt(receipt, true);
    else {
      get('issue-evidence').textContent = action.quote;
      displayIssueTime(action);
      showPolicies(policy, { challenge, action });
      get('issue-status').textContent = action.title + ' · ' + action.owner + ' · ' + action.due;
      Object.assign(session.item.displayAudit ??= {}, {
        fields: { ...action.fields, deadline: action.fields?.due },
        due: action.parsedDeadline,
        operator: get('issue-operator').value.trim(),
        acknowledged: get('issue-later-confirm').checked ? session.later?.statements : [],
      });
      showCommitmentState(session, 'ready', 'Evidence approved for this commitment version.');
      get('issue-create').disabled = false;
      get('issue-revoke').disabled = state !== 'approved';
    }
    await showTimeline(session).catch(() => {});
  } catch (error) {
    if (session !== issueSession) return;
    get('issue-status').textContent = error.message;
    showPolicies(error.policy, { challenge: error.data?.challenge, action: session.item });
    if (Array.isArray(error.data?.mentions)) displayMentions(session, error.data.mentions);
    if (error.data?.laterContext) displayLaterContext(session, error.data.laterContext, error.data.mentions || []);
    if (error.data?.commitmentId) session.commitmentId = error.data.commitmentId;
    displayChallenge(session, error.data?.challenge);
    if (error.data?.holds) displayHolds(session, error.data.holds);
    const candidates = error.data?.candidates;
    session.identityRevision = error.data?.revision || session.identityRevision;
    identityPanel.hidden = !candidates?.length;
    if (candidates?.length) {
      const list = get('issue-candidates');
      list.replaceChildren(...candidates.map(candidateCard));
      const distinct = get('issue-distinct');
      distinct.hidden = candidates.length !== error.data.candidateCount;
      distinct.onclick = () => approveIssue({ intent: 'distinct', revision: error.data.revision });
    } else if (identity) {
      get('issue-status').textContent += ' Select Approve evidence to refresh the possible matches.';
    }
  } finally {
    session.approving = false;
    session.stopProgress?.();
    session.stopProgress = undefined;
    if (session === issueSession) {
      identityPanel.disabled = false;
      updateIssueApproval();
    }
  }
}
get('issue-approve').onclick = () => approveIssue();
get('issue-review-source').onclick = () => approveIssue(undefined, true);
get('issue-find').onclick = async () => {
  const session = issueSession;
  const id = get('issue-match-id').value.trim();
  if (!/^(?:[a-f0-9-]{36}|[a-f0-9]{64})$/i.test(id)) {
    get('issue-status').textContent = 'Enter the commitment ID shown in the earlier timeline.';
    return;
  }
  const match = get('issue-known-match');
  match.replaceChildren();
  try {
    const result = await lookupCommitment(id);
    const commitment = await result.json();
    if (session !== issueSession) return;
    if (!result.ok) throw new Error(commitment.error);
    const earlier = commitment.events.findLast(
      ({ status, evidence }) => status === 'approved' && evidence.quote,
    );
    if (!earlier) throw new Error('This commitment has no approved source excerpt.');
    match.append(candidateCard({ ...commitment, quote: earlier.evidence.quote }));
  } catch (error) {
    if (session === issueSession) get('issue-status').textContent = error.message;
  }
};

get('issue-create').onclick = async () => {
  const session = issueSession;
  if (!session?.id || notes.value !== session.notes || !approved().includes(session.item)) return;
  const button = get('issue-create');
  button.disabled = true;
  try {
    const receipt = await issueRequest(session.id, {});
    if (session !== issueSession) return;
    showReceipt(receipt);
    await showTimeline(session).catch(() => {});
  } catch (error) {
    if (session !== issueSession) return;
    get('issue-status').textContent = error.message;
    showPolicies(error.policy);
    const claimed =
      error.status === 502 || error.policy?.some(({ id, passed }) => id === 'execution-claim' && !passed);
    if (claimed || error.policy) showCommitmentState(session, claimed ? 'held' : 'blocked', error.message);
    get('issue-recovery').hidden = !claimed;
    button.disabled = claimed;
  }
};

function showReceipt(receipt, reused = false, identical = false) {
  if (issueSession) {
    Object.assign(issueSession.item.displayAudit ??= {}, { receipt, receiptIdentical: identical, approvedAt: receipt.approvedAt, operator: receipt.operator });
    showCommitmentState(issueSession, 'executed', '', receipt.issueUrl);
  }
  const save = element('button', 'Download audit receipt', 'subtle');
  save.onclick = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' }),
    );
    const link = element('a');
    link.href = url;
    link.download = 'tracehandoff-' + receipt.id + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const replay = judgeSandbox || liveJudge ? async () => {
    const session = issueSession;
    try {
      const existing = await issueRequest(receipt.id, {});
      if (session !== issueSession) return;
      if (JSON.stringify(existing) === JSON.stringify(receipt)) showReceipt(existing, true, true);
      else get('issue-status').textContent = 'Replay returned a different receipt. Review both records before relying on it.';
    } catch (error) {
      if (session === issueSession) get('issue-status').textContent = error.message;
    }
  } : undefined;
  get('issue-result').replaceChildren(receiptDetails(receipt, { identical, replay }), save);
  if (judgeSandbox) {
    const receiptLink = element('a', 'Open public receipt');
    receiptLink.href = '/api/execution/receipt/' + encodeURIComponent(receipt.id);
    get('issue-result').append(receiptLink);
  }
  showPolicies(receipt.policy, { executed: true });
  get('issue-status').textContent = identical
    ? 'Replay matched the complete receipt. No second delivery was made.'
    : receipt.destination?.kind === 'webhook'
    ? 'Webhook delivery recorded · ' + receipt.destination.label
    : reused ? 'Existing issue and receipt reused.'
    : receipt.reconciled
      ? 'GitHub issue verified. Audit receipt recovered.'
      : 'Issue created. Audit receipt available.';
  get('issue-revoke').disabled = get('issue-create').disabled = true;
  get('issue-recovery').hidden = true;
}

get('issue-reconcile').onclick = async () => {
  const session = issueSession;
  const number = get('issue-number').valueAsNumber;
  if (!session?.id || (!webhookDestination && (!Number.isSafeInteger(number) || number < 1))) return;
  try {
    const receipt = await issueRequest(session.id + '/reconcile', webhookDestination ? {} : { number });
    if (session !== issueSession) return;
    showReceipt(receipt);
    await showTimeline(session).catch(() => {});
  } catch (error) {
    if (session === issueSession) get('issue-status').textContent = error.message;
  }
};

get('issue-revoke').onclick = async () => {
  const session = issueSession;
  if (!session?.id) return;
  try {
    await issueRequest(session.id + '/revoke', {});
    if (session !== issueSession) return;
    session.id = null;
    get('issue-create').disabled = true;
    get('issue-revoke').disabled = true;
    get('issue-status').textContent = 'Pending approval revoked.';
    showCommitmentState(session, 'blocked', 'Approval revoked. A new approval is required.');
  } catch (error) {
    if (session === issueSession) get('issue-status').textContent = error.message;
  }
};

get('issue-dialog').addEventListener('close', () => {
  issueSession?.stopProgress?.();
  if (issueSession) issueSession.stopProgress = undefined;
  issueSession = null;
  get('issue-key').value = '';
});

function renderTrace() {
  const box = get('trace');
  box.hidden = !trace.length;
  if (!trace.length) return;
  get('trace-summary').textContent =
    'Agent trace · ' + proposals.length + ' for review · ' + rejected.length + ' rejected by the verifier';
  get('trace-steps').replaceChildren(
    ...trace.map(({ step, detail }) => {
      const row = element('li');
      row.append(element('strong', step + '. '), detail);
      return row;
    }),
  );
  get('trace-rejected').replaceChildren(
    ...rejected.map((entry) => {
      const card = element('div', '', 'denied');
      card.append(
        element('h4', 'Rejected: ' + entry.title),
        element('p', entry.reasonText),
        element('blockquote', entry.quote),
      );
      if (entry.expectedKind)
        card.append(element('p', 'Category supported by the wording: ' + singular[entry.expectedKind] + '.'));
      if (entry.modelQuote) card.append(element('p', 'Model excerpt: “' + entry.modelQuote + '”'));
      if (entry.reason === 'tentative' && current() && source.slice(entry.start, entry.end) === entry.quote) {
        const restore = element('button', 'Review anyway', 'subtle');
        restore.onclick = () => {
          rejected = rejected.filter((other) => other !== entry);
          const title = entry.quote.slice(0, 180);
          proposals.push({
            kind: entry.kind,
            title,
            originalTitle: title,
            quote: entry.quote,
            start: entry.start,
            end: entry.end,
            owner: '',
            due: '',
            origin: 'Restored by reviewer',
            state: 'pending',
          });
          proposals.sort((a, b) => a.start - b.start);
          render();
        };
        card.append(restore);
      }
      return card;
    }),
  );
}

function invalidate() {
  if (!get('notes-read').hidden) noteMode(false);
  if (!currentTranscript()) importedTranscript = null;
  get('demo-guide').hidden = true;
  get('report-source').hidden = true;
  proposals = [];
  rejected = [];
  trace = [];
  renderTrace();
  source = '';
  const dialog = get('export-dialog');
  if (dialog.open) dialog.close();
  get('export-text').textContent = '';
  get('summary').textContent = 'Extract a handoff from the current notes.';
  results.replaceChildren(
    element(
      'p',
      notes.value.trim() ? 'Notes changed. Extract a fresh handoff.' : 'Add meeting notes to begin.',
      'empty',
    ),
  );
  status.textContent = notes.value.length > 12000 ? 'Use 12,000 characters or fewer.' : '';
  sync();
}

notes.oninput = invalidate;

function evidenceTime(item) {
  const cue = cueTime(currentTranscript(), item.start, item.end);
  return cue ? 'Transcript cue ' + cue.startTime + (cue.endTime ? ' – ' + cue.endTime : '') : '';
}

function displayIssueTime(item) {
  const label = get('issue-cue');
  label.textContent = evidenceTime(item);
  label.hidden = !label.textContent;
}

let importAttempt = 0;
async function importTranscript(file) {
  if (!file || busy) return;
  const attempt = ++importAttempt;
  const priorNotes = notes.value;
  try {
    const result = parseTranscript(file.name, await file.text());
    if (attempt !== importAttempt || busy || notes.value !== priorNotes) return;
    importedTranscript = result;
    notes.value = result.text;
    invalidate();
    status.textContent = 'Transcript imported. Review the notes before extracting.';
    notes.focus();
  } catch (error) {
    if (attempt === importAttempt && notes.value === priorNotes) status.textContent = error.message;
  }
}

get('transcript-import').onclick = () => transcriptFile.click();
transcriptFile.onchange = () => {
  const [file] = transcriptFile.files;
  transcriptFile.value = '';
  void importTranscript(file);
};
notes.ondragover = (event) => {
  if (event.dataTransfer.types.includes('Files')) event.preventDefault();
};
notes.ondrop = (event) => {
  if (!event.dataTransfer.files.length) return;
  event.preventDefault();
  if (event.dataTransfer.files.length !== 1) {
    status.textContent = 'Drop one transcript at a time.';
    return;
  }
  void importTranscript(event.dataTransfer.files[0]);
};
get('sample').onclick = () => {
  notes.value = sample;
  get('meeting-title').value = 'Robotics club workshop';
  get('meeting-date').value = '';
  invalidate();
  notes.focus();
};
get('sample-prose').onclick = () => {
  notes.value = proseSample;
  get('meeting-title').value = 'Robotics club sync';
  get('meeting-date').value = '';
  invalidate();
  notes.focus();
};
get('clear').onclick = () => {
  notes.value = get('meeting-title').value = get('meeting-date').value = '';
  invalidate();
  notes.focus();
};
get('meeting-date').addEventListener('input', () => {
  if (proposals.length) render();
});
get('filter').onchange = () => render();
get('state-filter').onchange = () => render();
get('missing-filter').onchange = () => render();
get('search').oninput = () => render();
get('accept-visible').onclick = () => {
  for (const item of visible()) if (item.state === 'pending') item.state = 'accepted';
  render();
};
get('deselect').onclick = () => {
  for (const item of approved()) item.state = 'pending';
  render();
};

function showReport(snapshot, report) {
  source = snapshot;
  proposals = report.items
    .filter(
      (item) =>
        Number.isInteger(item.start) &&
        Number.isInteger(item.end) &&
        item.start >= 0 &&
        item.end <= snapshot.length &&
        snapshot.slice(item.start, item.end) === item.quote,
    )
    .map((item) => ({ ...item, originalTitle: item.title, state: 'pending' }));
  rejected = Array.isArray(report.rejected) ? report.rejected : [];
  trace = Array.isArray(report.trace) ? report.trace : [];
  get('filter').value = get('state-filter').value = get('search').value = '';
  get('missing-filter').checked = false;
  render();
  if (!proposals.length) get('summary').textContent = 'No proposals found.';
  else reportView();
  status.textContent = report.status;
  const origin = get('report-source');
  origin.dataset.mode = report.mode || 'local';
  origin.textContent =
    {
      fallback: 'Local fallback · review required',
      agent: /gemini/i.test(report.model || '') ? 'Live Gemini · review required' : 'Model assisted · review required',
      scripted: 'Scripted example',
    }[report.mode] || 'Local rules · review required';
  origin.hidden = false;
}

get('guided-demo').onclick = () => {
  if (busy) return;
  notes.value = guidedDemo.notes;
  get('meeting-title').value = 'Guided demo meeting';
  const now = new Date();
  get('meeting-date').value = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, '0')).join('-');
  invalidate();
  showReport(guidedDemo.notes, { ...guidedDemo.report, mode: 'scripted' });
  get('demo-guide').hidden = false;
  get('workspace').focus();
};

get('judge-live-start').onclick = () => {
  if (busy) return;
  // Each live run starts in a fresh workspace, so an earlier practice run never
  // shows up as an existing commitment or an unresolved hold.
  try {
    localStorage.setItem('tracehandoff-live-session', crypto.randomUUID());
    localStorage.removeItem(watchKey);
  } catch {
    liveSession.fallback = crypto.randomUUID();
  }
  get('watcher-results').replaceChildren();
  get('watcher-status').textContent = '';
  renderWatcher();
  get('judge-live-status').textContent =
    'Paste or type any synthetic meeting notes, set the meeting date, then select Extract handoff. Accept an action and choose Prepare webhook delivery.';
  get('meeting-date').value ||= new Date().toISOString().slice(0, 10);
  document.querySelector('[data-workspace-tab="notes"]')?.click();
  notes.scrollIntoView({ block: 'center' });
  notes.focus();
};

const watchKey = 'tracehandoff-watched';
function watchedCommitments() {
  try {
    const saved = JSON.parse(localStorage.getItem(watchKey) || '[]');
    return Array.isArray(saved) ? saved.filter((item) => typeof item?.commitmentId === 'string').slice(0, 20) : [];
  } catch {
    return [];
  }
}
function rememberCommitment(item) {
  const list = [item, ...watchedCommitments().filter(({ commitmentId }) => commitmentId !== item.commitmentId)].slice(0, 20);
  try {
    localStorage.setItem(watchKey, JSON.stringify(list));
  } catch {}
  renderWatcher();
}
function renderWatcher() {
  const list = watchedCommitments();
  get('watcher-empty').hidden = list.length > 0;
  get('watcher-commitments').hidden = !list.length;
  get('watcher-list').replaceChildren(...list.map((item, index) => {
    const label = element('label');
    const box = element('input');
    box.type = 'checkbox';
    box.value = item.commitmentId;
    box.checked = index < 5;
    box.onchange = updateWatcher;
    label.append(box, document.createTextNode(' ' + item.title + ' · ' + item.owner + ' · ' + item.due));
    return label;
  }));
  updateWatcher();
}
const watcherSelection = () => [...get('watcher-list').querySelectorAll('input:checked')].map(({ value }) => value);
function updateWatcher() {
  const count = watcherSelection().length;
  get('watcher-run').disabled =
    !get('watcher-notes').value.trim() || !get('watcher-operator').value.trim() || count < 1 || count > 5;
}
get('watcher-notes').oninput = get('watcher-operator').oninput = updateWatcher;
const watchLabels = {
  paused: 'Paused: a later statement contradicts it',
  'paused-unchecked': 'Paused: it was mentioned, and the challenge could not run',
  'still-valid': 'Still valid: mentioned, no objection found',
  'not-mentioned': 'Not mentioned: no model calls spent',
  'already-paused': 'Already paused: resolve the existing hold first',
  'already-delivered': 'Already delivered: nothing to pause',
  'not-paused': 'Not paused: its state changed during the check',
  'not-found': 'Not found on this server (it may have restarted)',
};
get('watcher-run').onclick = async () => {
  const button = get('watcher-run');
  button.disabled = true;
  get('watcher-status').textContent = 'Rechecking with both models…';
  get('watcher-results').replaceChildren();
  try {
    const response = await fetch('/api/execution/watch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [judgeSandbox ? 'X-Judge-Key' : 'X-Workspace-Key']: get('watcher-key').value,
        'X-Operator': get('watcher-operator').value.trim(),
        ...sessionHeader(),
      },
      body: JSON.stringify({ notes: get('watcher-notes').value, commitmentIds: watcherSelection() }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'The watcher could not run.');
    const known = new Map(watchedCommitments().map((item) => [item.commitmentId, item]));
    get('watcher-results').replaceChildren(...data.results.map((result) => {
      const item = element('li');
      const name = result.title || known.get(result.commitmentId)?.title || result.commitmentId;
      item.append(element('strong', name), document.createTextNode(' · ' + (watchLabels[result.outcome] || result.outcome)));
      const quote = result.challenge?.calls?.flatMap((call) => call.counterEvidence || [])[0]?.quote;
      if (quote) item.append(element('blockquote', quote));
      return item;
    }));
    const paused = data.results.filter(({ outcome }) => outcome.startsWith('paused')).length;
    get('watcher-status').textContent = paused
      ? paused + ' paused. Delivery is blocked until a named person resolves the hold and approves again.'
      : 'Nothing was paused.';
  } catch (error) {
    get('watcher-status').textContent = error.message;
  } finally {
    updateWatcher();
  }
};

let judgeIndex = 0;
get('judge-real').onclick = () => {
  if (!judgeSandbox || busy) return;
  get('guided-demo').click();
  get('meeting-date').value = '2026-12-02';
  const item = proposals.find(({ kind }) => kind === 'action');
  if (!item) return;
  item.state = 'accepted';
  render();
  openIssue(item);
};
const judgeNext = get('judge-next'),
  judgeReset = get('judge-reset'),
  judgeOutput = get('judge-output');
judgeNext.onclick = () => {
  const step = judgeSteps[judgeIndex++];
  const card = element('article', '', 'card');
  card.append(element('h3', step.title), element('p', step.summary));
  if (step.quote) card.append(element('blockquote', step.quote));
  if (step.policy?.length) {
    const policies = element('details');
    policies.open = true;
    policies.append(element('summary', 'TraceGuard policy decisions'));
    const checks = element('ul');
    checks.append(
      ...step.policy.map(({ passed, explanation, evidence }) => {
        const row = element('li', (passed ? 'Pass · ' : 'Blocked · ') + explanation);
        row.dataset.pass = String(Boolean(passed));
        if (evidence?.quote) row.append(element('blockquote', evidence.quote));
        return row;
      }),
    );
    policies.append(checks);
    card.append(policies);
  }
  if (step.receipt) card.append(element('code', 'Simulation receipt · ' + step.receipt));
  judgeOutput.replaceChildren(card);
  judgeReset.hidden = false;
  judgeNext.disabled = judgeIndex === judgeSteps.length;
  judgeNext.textContent = judgeSteps[judgeIndex]?.label || 'Simulation complete';
};
judgeReset.onclick = () => {
  judgeIndex = 0;
  judgeOutput.replaceChildren();
  judgeNext.disabled = false;
  judgeNext.textContent = judgeSteps[0].label;
  judgeReset.hidden = true;
  judgeNext.focus();
};

extract.onclick = async () => {
  if (busy || extract.disabled) return;
  get('demo-guide').hidden = true;
  get('report-source').hidden = true;
  const snapshot = notes.value;
  busy =
    notes.disabled =
    get('sample').disabled =
    get('sample-prose').disabled =
    get('clear').disabled =
      true;
  proposals = [];
  rejected = [];
  trace = [];
  renderTrace();
  source = '';
  const skeleton = element('div', '', 'extraction-skeleton');
  skeleton.setAttribute('aria-hidden', 'true');
  skeleton.append(element('span'), element('span'), element('span'));
  results.replaceChildren(skeleton, element('p', 'Checking the notes for supporting evidence…', 'meta'));
  status.textContent = 'Extracting…';
  sync();
  try {
    let report;
    if (staticMode) {
      const { extractLocally } = await import('../local-extract.mjs');
      report = extractLocally(snapshot);
    } else {
      const response = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: snapshot, meetingDate: get('meeting-date').value }),
      });
      report = await response.json();
      if (!response.ok) throw new Error(report.error);
    }
    if (snapshot !== notes.value) {
      invalidate();
      return;
    }
    showReport(snapshot, report);
  } catch {
    get('summary').textContent = 'Extraction failed';
    results.replaceChildren(element('p', 'Extraction failed. You can retry with the same notes.', 'empty'));
    status.textContent = 'The extraction service did not return a usable result.';
  } finally {
    busy =
      notes.disabled =
      get('sample').disabled =
      get('sample-prose').disabled =
      get('clear').disabled =
        false;
    sync();
  }
};

function relative(due) {
  return /^(?:today|tomorrow|next\b|this\b|end of\b|(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$)/i.test(
    due,
  );
}

function escapeMarkdown(value) {
  return value
    .replace(/[\r\n]+/g, ' ')
    .replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char])
    .replace(/[\\*_{}\[\]()#+.!|~>\x60]/g, '\\$&');
}

function exportFile() {
  const items = approved().map(({ kind, title, quote, owner, due, start, end }) => ({
    id: kind + '-' + start + '-' + end,
    kind,
    title,
    evidence: quote,
    sourceRange: { start, end },
    reviewStatus: 'accepted',
    ...(kind === 'action'
      ? {
          owner: owner || null,
          deadline: due || null,
          deadlineStatus: !due ? 'missing' : relative(due) ? 'relative-unresolved' : 'as-written',
        }
      : {}),
  }));
  if (!items.length) {
    if (!current()) invalidate();
    return null;
  }
  const title = get('meeting-title').value.trim() || 'Meeting handoff';
  const date = get('meeting-date').value;
  const counts = Object.keys(kinds).map((kind) => items.filter((item) => item.kind === kind).length);
  const summary = Object.keys(kinds)
    .map(
      (kind, index) =>
        counts[index] + ' ' + (counts[index] === 1 ? singular[kind] : kinds[kind]).toLowerCase(),
    )
    .join(', ');
  const format = get('format').value;
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 55) || 'meeting-handoff';
  const name = slug + (date ? '-' + date : '') + '.' + format;
  if (format === 'json')
    return {
      name,
      type: 'application/json',
      text: JSON.stringify({ schemaVersion: 1, title, date: date || null, summary, items }, null, 2) + '\n',
    };
  const sections = Object.entries(kinds).flatMap(([kind, heading]) => {
    const picked = items.filter((item) => item.kind === kind);
    if (!picked.length) return [];
    return [
      '## ' + heading,
      '',
      ...picked.flatMap((item) => {
        const metadata =
          kind === 'action'
            ? [
                '  - Owner: ' + escapeMarkdown(item.owner || 'Unassigned'),
                '  - Deadline: ' +
                  escapeMarkdown(item.deadline || 'Unspecified') +
                  (item.deadlineStatus === 'relative-unresolved' ? ' (relative, unresolved)' : ''),
              ]
            : [];
        return [
          '- ' + escapeMarkdown(item.title),
          '  - Review: Accepted',
          ...metadata,
          '',
          '  > ' + escapeMarkdown(item.evidence),
          '',
        ];
      }),
    ];
  });
  return {
    name,
    type: 'text/markdown',
    text: [
      '# ' + escapeMarkdown(title),
      '',
      ...(date ? ['Meeting date: ' + date, ''] : []),
      'Summary: ' + summary,
      '',
      ...sections,
    ].join('\n'),
  };
}

preview.onclick = () => {
  const file = exportFile();
  if (!file) return;
  get('export-text').textContent = file.text;
  get('export-dialog').showModal();
};
get('followups').onclick = async () => {
  const items = approved().map(({ kind, title, owner, due }) => ({ kind, title, owner, due }));
  if (!items.length || busy) return;
  const meeting = get('meeting-title').value.trim();
  get('followups').disabled = true;
  status.textContent = 'Drafting follow-ups from approved items…';
  let report;
  try {
    if (staticMode) report = (await import('../followups.mjs')).templateFollowups(items, meeting);
    else {
      const response = await fetch('/api/followups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, meeting }),
      });
      report = await response.json();
      if (!response.ok) throw new Error(report.error);
    }
  } catch {
    status.textContent = 'Follow-ups could not be drafted. Try again.';
    sync();
    return;
  }
  const list = get('followup-list');
  list.replaceChildren(
    ...report.messages.map((message) => {
      const card = element('article');
      const heading = element('h3', 'To: ' + message.to);
      heading.append(
        element(
          'span',
          message.source === 'model'
            ? 'Drafted by the agent · checks passed'
            : message.reason
              ? 'Agent draft replaced · standard wording'
              : 'Standard wording',
          'badge',
        ),
      );
      const copy = element('button', 'Copy', 'subtle');
      copy.onclick = () => {
        navigator.clipboard?.writeText(message.text);
        copy.textContent = 'Copied';
      };
      card.append(heading);
      if (message.reason) card.append(element('p', message.reason, 'meta'));
      card.append(element('pre', message.text), copy);
      return card;
    }),
  );
  if (report.gaps.length) {
    const card = element('article');
    const gaps = element('ul');
    gaps.append(...report.gaps.map((gap) => element('li', gap)));
    card.append(element('h3', 'Questions to resolve'), gaps);
    list.append(card);
  }
  get('followup-note').textContent =
    'Drafted from ' +
    items.length +
    ' approved item' +
    (items.length === 1 ? '' : 's') +
    '. Nothing is sent for you. ' +
    report.trace.map(({ detail }) => detail).join(' ');
  status.textContent = 'Follow-up drafts ready.';
  get('followup-dialog').showModal();
  sync();
};
download.onclick = () => {
  const file = exportFile();
  if (!file) return;
  const url = URL.createObjectURL(new Blob([file.text], { type: file.type }));
  const link = element('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status.textContent = 'Export prepared: ' + file.name;
};

if (!staticMode)
  fetch('/api/status')
    .then((response) => response.json())
    .then(({ model, available, provider, name }) => {
      get('mode').textContent = available
        ? (provider || 'Ollama') + (name ? ' agent (' + name + ')' : '') + ' · Notes are sent to the model'
        : model
          ? (provider || 'Ollama') + ' configured · Local rules are available'
          : 'Server classifier';
    })
    .catch(() => {
      get('mode').textContent = 'Service status unavailable';
    });
if (!staticMode)
  fetch('/api/execution/status')
    .then((response) => response.json())
    .then(({ repository, destination, judgeSandbox: enabled, liveJudge: live }) => {
      if (repository || destination?.kind === 'webhook') {
        issueRepository = repository;
        webhookDestination = destination?.kind === 'webhook' ? destination : null;
        judgeSandbox = enabled === true;
        get('judge-real').hidden = !judgeSandbox;
        liveJudge = live === true;
        get('judge-live').hidden = !liveJudge;
        get('story-live-link').hidden = !liveJudge;
        get('watcher').hidden = false;
        get('watcher-key-label').hidden = liveJudge;
        if (judgeSandbox) get('watcher-key-name').textContent = 'Judge key';
        renderWatcher();
        if (proposals.length) render();
      }
    })
    .catch(() => {});
renderHistory();
renderBenchmark();
initProduct((item, action) => {
  const card = [...results.querySelectorAll('article.card')][visible().indexOf(item)];
  const control = card?.querySelector('[data-commitment-action="' + action + '"]');
  if (action === 'accept' && control?.checked) return;
  control?.click();
});
sync();
