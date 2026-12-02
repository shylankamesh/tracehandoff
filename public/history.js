const storageKey = 'tracehandoff-history-v1';
const stop = new Set(('a an the by for to on in of and will agreed take over module work today tomorrow ' +
  'monday tuesday wednesday thursday friday saturday sunday').split(' '));
const concepts = [
  [/\b(?:sign[ -]?in|log[ -]?in|authentication|auth)\b/g,'authentication'],
  [/\b(?:build|develop|development|implement|implementation)\b/g,'implementation'],
  [/\b(?:deploy|deployment|rollout|roll out|ship|release)\b/g,'deployment'],
  [/\b(?:audit|validate|validation|verify|verification)\b/g,'verification']
];
const words = (title, owner) => {
  const canonical = concepts.reduce((text,[pattern,word]) => text.replace(pattern,word),title.toLowerCase());
  const excluded = new Set(owner.toLowerCase().split(/\s+/));
  return new Set((canonical.match(/[\p{L}\p{N}]+/gu) || [])
    .filter((word) => !stop.has(word) && !excluded.has(word)));
};

export function relatedActions(item, history) {
  const current = words(item.title,item.owner || '');
  return history.flatMap((meeting) => meeting.items
    .filter((past) => past.kind === 'action')
    .map((past) => {
      const previous = words(past.title,past.owner || '');
      const overlap = [...current].filter((word) => previous.has(word)).length;
      const score = overlap / new Set([...current,...previous]).size;
      return {meeting,past,score};
    }))
    .filter(({score}) => score >= 0.5)
    .sort((a,b) => b.score - a.score);
}

export function statusChanges(notes, history) {
  const changes = [];
  const lines = new Intl.Segmenter('en',{granularity:'sentence'}).segment(notes);
  for (const {segment} of lines) {
    const quote = segment.trim();
    const match = /^(.{3,130}?) (?:is|was|has been) (?:temporarily )?(suspended|paused|cancelled|canceled|resumed)[.!]?$/i.exec(quote);
    if (!match || /\b(?:if|unless|maybe|might|proposed)\b/i.test(quote)) continue;
    const status = match[2].toLowerCase().replace('canceled','cancelled');
    const related = relatedActions({title:match[1]},history);
    for (const {meeting,past} of related.slice(0,3)) changes.push({meeting,past,quote,status});
  }
  return changes;
}

export function readHistory(storage) {
  try {
    const entries = JSON.parse(storage.getItem(storageKey) || '[]');
    return Array.isArray(entries) ? entries.filter((entry) => entry?.id && Array.isArray(entry.items)) : [];
  } catch {
    return [];
  }
}

export function writeHistory(storage, entries) {
  storage.setItem(storageKey,JSON.stringify(entries));
}

export async function snapshotMeeting(notes, items, title, date) {
  const bytes = new TextEncoder().encode(notes);
  const digest = await crypto.subtle.digest('SHA-256',bytes);
  const sourceHash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2,'0')).join('');
  return {id:crypto.randomUUID(),sourceHash,title,date,savedAt:new Date().toISOString(),
    items:items.map(({kind,title,quote,owner,due,start,end}) => ({kind,title,quote,owner,due,start,end}))};
}
