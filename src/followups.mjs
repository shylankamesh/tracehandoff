// @ts-check
// Follow-up planning shared by the browser and the server. No model is used
// here: the plan, the gap questions and the fallback wording are deterministic.
const month = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const timeWords = new RegExp('\\b(\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.]\\d{1,2}(?:[/.]\\d{2,4})?|' + month + '\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)?\\s+' + month +
  '|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|today|tonight|tomorrow|next week|next month|end of (?:the )?(?:day|week|month))\\b','gi');
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const mentions = (name, text) => new RegExp('(?<![\\w])' + escape(name) + '(?![\\w])','i').test(text);
const relative = (due) => /^(?:today|tomorrow|next\b|this\b|end of\b|(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$)/i.test(due);
const clean = (value, max) => typeof value === 'string' ? value.replace(/\s+/g,' ').trim().slice(0,max) : '';

export function normalise(items) {
  if (!Array.isArray(items)) return [];
  return items.slice(0,24).flatMap((item) => {
    const kind = ['action','decision','question'].includes(item?.kind) ? item.kind : null;
    const title = clean(item?.title,180);
    if (!kind || !title) return [];
    return [{kind,title,owner:kind === 'action' ? clean(item.owner,80) : '',due:kind === 'action' ? clean(item.due,80) : ''}];
  });
}

export function plan(items) {
  const recipients = [];
  const owners = [...new Set(items.filter((item) => item.owner).map((item) => item.owner))];
  for (const owner of owners) recipients.push({to:owner,items:items.filter((item) => item.owner === owner)});
  const shared = items.filter((item) => !item.owner);
  if (shared.length) recipients.push({to:'Team',items:shared});
  const gaps = items.filter((item) => item.kind === 'action').flatMap((item) => [
    ...(!item.owner ? ['Who owns “' + item.title + '”?'] : []),
    ...(!item.due ? ['When is “' + item.title + '” due?'] :
      relative(item.due) ? ['“' + item.title + '” is due “' + item.due + '”. Which calendar date is that?'] : [])
  ]);
  return {recipients,gaps,owners};
}

export function template({to, items}, meeting) {
  const from = meeting ? ' from ' + meeting : '';
  const line = (item) => '- ' + item.title + (item.kind === 'action' ? ' (' + (item.due ? 'due ' + item.due : 'no deadline recorded') + ')' : '');
  if (to !== 'Team') return ['Hi ' + to + ', here is your part of the reviewed handoff' + from + '.','',
    'You own:',...items.map(line),'','Reply if any of this is wrong.'].join('\n');
  const section = (heading, kind) => {
    const picked = items.filter((item) => item.kind === kind);
    return picked.length ? ['',heading,...picked.map(line)] : [];
  };
  return ['Team, here is the reviewed handoff' + from + '.',...section('Decisions:','decision'),
    ...section('Open questions:','question'),...section('Actions with no owner yet:','action')].join('\n');
}

// Returns null when a model-written draft is safe to show, or the reason it is not.
export function checkDraft(text, recipient, owners, meeting = '') {
  if (typeof text !== 'string' || text.trim().length < 20 || text.length > 900) return 'The draft was empty or too long.';
  if (recipient.to !== 'Team' && !mentions(recipient.to,text)) return 'The draft did not address ' + recipient.to + '.';
  const stranger = owners.find((owner) => owner !== recipient.to && recipient.to !== 'Team' && mentions(owner,text));
  if (stranger) return 'The draft named ' + stranger + ', who does not own these items.';
  const allowed = [meeting,...recipient.items.map((item) => item.due)].join(' | ').toLowerCase();
  const invented = (text.match(timeWords) || []).find((word) => !allowed.includes(word.toLowerCase()));
  if (invented) return 'The draft mentioned “' + invented + '”, which is not a recorded deadline.';
  return null;
}

export function templateFollowups(items, meeting = '') {
  const cleaned = normalise(items);
  const {recipients,gaps} = plan(cleaned);
  return {gaps,messages:recipients.map((recipient) => ({to:recipient.to,text:template(recipient,meeting),source:'template'})),
    trace:[{step:'Plan',detail:recipients.length + ' recipient' + (recipients.length === 1 ? '' : 's') + ' and ' + gaps.length +
      ' gap question' + (gaps.length === 1 ? '' : 's') + ' from approved items. Standard wording used.'}]};
}
