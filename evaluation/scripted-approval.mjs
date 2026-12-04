// Test and demonstration fixture only. The running service never imports this module.
import { groundedAction, laterContext, relatedMentions } from '../grounded-action.mjs';

export function fixtureEvidence(quote, notes = quote) {
  const [ownerSpan, rest] = quote.split(' will ');
  const last = rest?.lastIndexOf(' by ') ?? -1;
  const taskSpan = last < 0 ? '' : rest.slice(0, last);
  const dueSpan = last < 0 ? '' : rest.slice(last + 4).replace(/\.$/, '');
  const grounding = {
    quote,
    taskSpan,
    ownerSpan,
    dueSpan,
    participants: [ownerSpan],
    meetingDate: '2026-12-02',
  };
  const { action } = groundedAction(notes, grounding);
  return {
    notes,
    ...grounding,
    confirmed: true,
    acknowledged: action ? relatedMentions(notes, action).map(({ start }) => start) : [],
    laterContextHash: action ? laterContext(notes, action).hash : undefined,
  };
}

export const clearChallenger = {
  name: 'Scripted fixture',
  async generate() {
    return { counterEvidence: [] };
  },
};
