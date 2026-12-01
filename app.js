const staticMode = typeof TRACEHANDOFF_STATIC !== 'undefined' && TRACEHANDOFF_STATIC;
const get = (id) => document.getElementById(id);
const notes = get('notes'), results = get('results'), extract = get('extract');
const download = get('download'), preview = get('preview'), status = get('status');
const kinds = {decision:'Decisions',action:'Action items',question:'Open questions'};
const singular = {decision:'Decision',action:'Action item',question:'Open question'};
const sample = [
  'Decision: Keep the workshop on campus so the team can share equipment.',
  'Action: Book the electronics lab | Owner: Mina | Due: Friday',
  'Action: Draft the first-time attendee checklist',
  'Question: Can the venue provide spare batteries?',
  'Maybe we could order a second kit if the budget allows.'
].join('\n');
const proseSample = [
  'Hackathon team call  -  notes by Riya (sorry for typos)',
  '',
  '1) venue ::  we DECIDED  to go with   the libary seminar room,not the cafetaria',
  '2) Karthik   will  definately  finsh the login  page  by  Thursday nite',
  '3) anita agreed 2 write the pitch deck   (first draft) b4 Saturday',
  '4) Q - does any1 have a   spare HDMI cable ??',
  '5) budget:  Rs 1,500 approved for snacks   ---  decided by vote 4-1',
  '6) Riya :   I will   submit the registraton form tmrw morning',
  '7) we shd probaly demo on a phone too, Vikram might look into it',
  '8) Decision -  use  Postgres instead of  Mongo ( Karthik + Anita agreed )',
  '9) who is presenting???   not decided',
  '10) Vikram will setup the  CI pipline & deploy to staging by Fri 5pm'
].join('\n');
let proposals = [], rejected = [], trace = [], source = '', busy = false;
const current = () => source === notes.value;
const approved = () => current() ? proposals.filter((item) => item.state === 'accepted') : [];
function visible() {
  const kind = get('filter').value, state = get('state-filter').value;
  const needle = get('search').value.trim().toLowerCase();
  const missing = get('missing-filter').checked;
  return proposals.filter((item) => (!kind || item.kind === kind) && (!state || item.state === state) &&
    (!missing || (item.kind === 'action' && (!item.owner || !item.due))) &&
    (!needle || [item.title,item.quote,item.owner,item.due].some((text) => text?.toLowerCase().includes(needle))));
}

function sync() {
  const length = notes.value.length;
  get('count').textContent = length.toLocaleString() + ' / 12,000';
  extract.disabled = busy || !notes.value.trim() || length > 12000;
  const accepted = approved().length;
  download.disabled = preview.disabled = get('followups').disabled = busy || !accepted;
  get('export-count').textContent = accepted + ' approved for export';
  get('review-tools').hidden = !proposals.length;
  get('accept-visible').disabled = !visible().some((item) => item.state === 'pending');
  get('deselect').disabled = !approved().length;
  if (proposals.length) {
    const rejected = proposals.filter((item) => item.state === 'rejected').length;
    get('summary').textContent = approved().length + ' accepted · ' + rejected + ' rejected · ' +
      (proposals.length - approved().length - rejected) + ' to review';
  }
}

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function render(focus) {
  results.replaceChildren();
  const displayed = visible();
  if (!displayed.length) results.append(element('p', 'No proposals match this view.', 'empty'));
  if (focus && !displayed.includes(focus[0])) get('state-filter').focus();
  for (const item of displayed) {
    const card = element('article', '', 'card');
    card.dataset.state = item.state;
    const badge = element('span', singular[item.kind], 'kind');
    badge.dataset.kind = item.kind;
    const state = {pending:'Needs review', accepted:'Accepted', rejected:'Rejected'};
    const top = element('div', '', 'card-top');
    top.append(badge, element('span',state[item.state] + ' · ' + (item.origin || 'Model proposal'),'badge'));
    const label = element('label');
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.checked = item.state === 'accepted';
    checkbox.disabled = item.state === 'rejected';
    checkbox.onchange = () => { item.state = checkbox.checked ? 'accepted' : 'pending'; render([item,'accept']); };
    label.append(checkbox, element('strong',item.title));
    card.append(top,label);
    if (item.kind === 'action') {
      const due = item.due ? item.due + (relative(item.due) ? ' (relative, unresolved)' : '') : 'Unspecified';
      card.append(element('p','Owner: ' + (item.owner || 'Unassigned') + ' · Due: ' + due,'meta'));
    }
    const quote = element('blockquote',item.quote);
    card.append(quote);
    const possibleConflict = proposals.filter((other) => other !== item && item.kind === 'action' &&
      other.kind === 'action' && other.originalTitle.toLowerCase() === item.originalTitle.toLowerCase() &&
      ((item.due && other.due && item.due.toLowerCase() !== other.due.toLowerCase()) ||
      (item.owner && other.owner && item.owner.toLowerCase() !== other.owner.toLowerCase())));
    if (possibleConflict.length) {
      const details = element('details','','conflict');
      details.append(element('summary','Possible assignment conflict'));
      for (const other of possibleConflict) details.append(element('blockquote',other.quote));
      card.append(details);
    }
    const actions = element('div','','controls');
    const edit = element('button','Edit wording','subtle');
    const reject = element('button',item.state === 'rejected' ? 'Restore for review' : 'Reject','quiet');
    edit.disabled = item.state === 'rejected';
    edit.onclick = () => {
      const field = element('input');
      field.maxLength = 180;
      field.value = item.title;
      field.setAttribute('aria-label','Proposal wording');
      const save = element('button','Save wording','subtle');
      const cancel = element('button','Cancel','quiet');
      save.onclick = () => {
        if (!field.value.trim()) { field.setCustomValidity('Enter proposal wording.'); field.reportValidity(); return; }
        item.title = field.value.trim();
        item.state = 'pending';
        render([item,'edit']);
      };
      field.oninput = () => field.setCustomValidity('');
      cancel.onclick = () => render([item,'edit']);
      actions.replaceChildren(field,save,cancel);
      field.focus();
    };
    reject.onclick = () => {
      item.state = item.state === 'rejected' ? 'pending' : 'rejected';
      render([item,'reject']);
    };
    const locate = element('button','Show in notes','quiet');
    locate.onclick = () => {
      if (!current()) { invalidate(); return; }
      notes.focus();
      notes.setSelectionRange(item.start,item.end);
    };
    actions.append(edit,reject,locate);
    card.append(actions);
    results.append(card);
    if (focus?.[0] === item) ({accept:checkbox,edit,reject}[focus[1]]).focus({preventScroll:true});
  }
  renderTrace();
  sync();
}

function renderTrace() {
  const box = get('trace');
  box.hidden = !trace.length;
  if (!trace.length) return;
  get('trace-summary').textContent = 'Agent trace · ' + proposals.length + ' for review · ' + rejected.length + ' rejected by the verifier';
  get('trace-steps').replaceChildren(...trace.map(({step,detail}) => {
    const row = element('li');
    row.append(element('strong',step + '. '),detail);
    return row;
  }));
  get('trace-rejected').replaceChildren(...rejected.map((entry) => {
    const card = element('div','','denied');
    card.append(element('h4','Rejected: ' + entry.title),element('p',entry.reasonText),element('blockquote',entry.quote));
    if (entry.reason === 'tentative' && current() && source.slice(entry.start,entry.end) === entry.quote) {
      const restore = element('button','Review anyway','subtle');
      restore.onclick = () => {
        rejected = rejected.filter((other) => other !== entry);
        proposals.push({kind:entry.kind,title:entry.title,originalTitle:entry.title,quote:entry.quote,start:entry.start,
          end:entry.end,owner:'',due:'',origin:'Restored by reviewer',state:'pending'});
        proposals.sort((a,b) => a.start - b.start);
        render();
      };
      card.append(restore);
    }
    return card;
  }));
}

function invalidate() {
  proposals = [];
  rejected = [];
  trace = [];
  renderTrace();
  source = '';
  const dialog = get('export-dialog');
  if (dialog.open) dialog.close();
  get('export-text').textContent = '';
  get('summary').textContent = 'Extract a handoff from the current notes.';
  results.replaceChildren(element('p', notes.value.trim() ? 'Notes changed. Extract a fresh handoff.' : 'Add meeting notes to begin.', 'empty'));
  status.textContent = notes.value.length > 12000 ? 'Use 12,000 characters or fewer.' : '';
  sync();
}

notes.oninput = invalidate;
get('sample').onclick = () => {
  notes.value = sample;
  get('meeting-title').value = 'Robotics club workshop';
  get('meeting-date').value = '';
  invalidate();
  notes.focus();
};
get('sample-prose').onclick = () => {
  notes.value = proseSample;
  get('meeting-title').value = 'Hackathon team call';
  get('meeting-date').value = '';
  invalidate();
  notes.focus();
};
get('clear').onclick = () => {
  notes.value = get('meeting-title').value = get('meeting-date').value = '';
  invalidate();
  notes.focus();
};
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

extract.onclick = async () => {
  if (busy || extract.disabled) return;
  const snapshot = notes.value;
  busy = notes.disabled = get('sample').disabled = get('sample-prose').disabled = get('clear').disabled = true;
  proposals = [];
  rejected = [];
  trace = [];
  renderTrace();
  source = '';
  results.replaceChildren(element('p','Checking the notes for supporting evidence…','empty'));
  status.textContent = 'Extracting…';
  sync();
  try {
    let report;
    if (staticMode) {
      const {extractLocally} = await import('../local-extract.mjs');
      report = extractLocally(snapshot);
    } else {
      const response = await fetch('/api/extract', {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({notes:snapshot})
      });
      report = await response.json();
      if (!response.ok) throw new Error(report.error);
    }
    if (snapshot !== notes.value) { invalidate(); return; }
    source = snapshot;
    proposals = report.items.filter((item) => Number.isInteger(item.start) &&
      Number.isInteger(item.end) && item.start >= 0 && item.end <= snapshot.length &&
      snapshot.slice(item.start,item.end) === item.quote).map((item) => ({...item,originalTitle:item.title,state:'pending'}));
    rejected = Array.isArray(report.rejected) ? report.rejected : [];
    trace = Array.isArray(report.trace) ? report.trace : [];
    get('filter').value = get('state-filter').value = get('search').value = '';
    get('missing-filter').checked = false;
    render();
    if (!proposals.length) get('summary').textContent = 'No proposals found.';
    status.textContent = report.status;
  } catch {
    get('summary').textContent = 'Extraction failed';
    results.replaceChildren(element('p','Extraction failed. You can retry with the same notes.','empty'));
    status.textContent = 'The extraction service did not return a usable result.';
  } finally {
    busy = notes.disabled = get('sample').disabled = get('sample-prose').disabled = get('clear').disabled = false;
    sync();
  }
};

function relative(due) {
  return /^(?:today|tomorrow|next\b|this\b|end of\b|(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$)/i.test(due);
}

function escapeMarkdown(value) {
  return value.replace(/[\r\n]+/g,' ').replace(/[&<>]/g,(char) => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[char]))
    .replace(/[\\*_{}\[\]()#+.!|~>\x60]/g,'\\$&');
}

function exportFile() {
  const items = approved().map(({kind,title,quote,owner,due,start,end}) => ({
    id:kind + '-' + start + '-' + end,kind,title,evidence:quote,sourceRange:{start,end},reviewStatus:'accepted',
    ...(kind === 'action' ? {owner:owner || null,deadline:due || null,
      deadlineStatus:!due ? 'missing' : relative(due) ? 'relative-unresolved' : 'as-written'} : {})
  }));
  if (!items.length) { if (!current()) invalidate(); return null; }
  const title = get('meeting-title').value.trim() || 'Meeting handoff';
  const date = get('meeting-date').value;
  const counts = Object.keys(kinds).map((kind) => items.filter((item) => item.kind === kind).length);
  const summary = Object.keys(kinds).map((kind,index) => counts[index] + ' ' + (counts[index] === 1 ? singular[kind] : kinds[kind]).toLowerCase()).join(', ');
  const format = get('format').value;
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,55) || 'meeting-handoff';
  const name = slug + (date ? '-' + date : '') + '.' + format;
  if (format === 'json') return {name,type:'application/json',text:JSON.stringify({schemaVersion:1,title,date:date || null,summary,items},null,2) + '\n'};
  const sections = Object.entries(kinds).flatMap(([kind,heading]) => {
    const picked = items.filter((item) => item.kind === kind);
    if (!picked.length) return [];
    return ['## ' + heading,'',...picked.flatMap((item) => {
      const metadata = kind === 'action' ? ['  - Owner: ' + escapeMarkdown(item.owner || 'Unassigned'),
        '  - Deadline: ' + escapeMarkdown(item.deadline || 'Unspecified') + (item.deadlineStatus === 'relative-unresolved' ? ' (relative, unresolved)' : '')] : [];
      return ['- ' + escapeMarkdown(item.title),'  - Review: Accepted',...metadata,'','  > ' + escapeMarkdown(item.evidence),''];
    })];
  });
  return {name,type:'text/markdown',text:['# ' + escapeMarkdown(title),'',...(date ? ['Meeting date: ' + date,''] : []),
    'Summary: ' + summary,'',...sections].join('\n')};
}

preview.onclick = () => {
  const file = exportFile();
  if (!file) return;
  get('export-text').textContent = file.text;
  get('export-dialog').showModal();
};
get('followups').onclick = async () => {
  const items = approved().map(({kind,title,owner,due}) => ({kind,title,owner,due}));
  if (!items.length || busy) return;
  const meeting = get('meeting-title').value.trim();
  get('followups').disabled = true;
  status.textContent = 'Drafting follow-ups from approved items…';
  let report;
  try {
    if (staticMode) report = (await import('../followups.mjs')).templateFollowups(items,meeting);
    else {
      const response = await fetch('/api/followups', {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({items,meeting})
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
  list.replaceChildren(...report.messages.map((message) => {
    const card = element('article');
    const heading = element('h3','To: ' + message.to);
    heading.append(element('span',message.source === 'model' ? 'Drafted by the agent · checks passed' :
      message.reason ? 'Agent draft replaced · standard wording' : 'Standard wording','badge'));
    const copy = element('button','Copy','subtle');
    copy.onclick = () => { navigator.clipboard?.writeText(message.text); copy.textContent = 'Copied'; };
    card.append(heading);
    if (message.reason) card.append(element('p',message.reason,'meta'));
    card.append(element('pre',message.text),copy);
    return card;
  }));
  if (report.gaps.length) {
    const card = element('article');
    const gaps = element('ul');
    gaps.append(...report.gaps.map((gap) => element('li',gap)));
    card.append(element('h3','Questions to resolve'),gaps);
    list.append(card);
  }
  get('followup-note').textContent = 'Drafted from ' + items.length + ' approved item' + (items.length === 1 ? '' : 's') +
    '. Nothing is sent for you. ' + report.trace.map(({detail}) => detail).join(' ');
  status.textContent = 'Follow-up drafts ready.';
  get('followup-dialog').showModal();
  sync();
};
download.onclick = () => {
  const file = exportFile();
  if (!file) return;
  const url = URL.createObjectURL(new Blob([file.text],{type:file.type}));
  const link = element('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
  status.textContent = 'Export prepared: ' + file.name;
};

if (!staticMode) fetch('/api/status').then((response) => response.json()).then(({model,available,provider,name}) => {
  get('mode').textContent = provider && provider !== 'Ollama' ? provider + ' agent (' + name + ') · Notes are sent to the model' : available ? 'Ollama available · Notes sent to configured service' :
    model ? 'Ollama configured · Availability unverified or unavailable' : 'Server classifier';
}).catch(() => { get('mode').textContent = 'Service status unavailable'; });
sync();
