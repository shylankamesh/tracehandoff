import Classifier from 'wink-naive-bayes-text-classifier';

// Synthetic training examples. Team notes are never used for training.
const examples = {
  action: [
    'I will send the updated checklist tomorrow', 'We need to book a room before Friday',
    'Can you prepare the slides by noon', 'Sam agreed to draft a first pass',
    'Please email the organizers today', 'I can take care of ordering the supplies',
    'Maya will update the schedule this week', 'We must collect the forms before the meeting', 'Omar owns the venue booking', 'Nina is responsible for testing', 'I will double check the database migration', 'Finish testing next Tuesday'
  ],
  decision: [
    'We decided to use the old room', 'The team agreed on the Friday session',
    'We chose the blue design for the prototype', 'We are going with the smaller venue',
    'The committee approved the new proposal', 'Decision was to postpone the launch',
    'Everyone agreed that we should keep the current name', 'We settled on an afternoon meeting', 'The group adopted the revised timeline', 'The plan is to run the workshop twice', 'We are sticking with the current layout', 'The proposal passed unanimously'
  ],
  question: [
    'Do we know whether the room is available?', 'What happens if registration fills up?',
    'Who can provide access to the equipment?', 'When does the new schedule start?',
    'Is there enough money for the trip?', 'Where should we store the final draft?',
    'How many volunteers do we need?', 'Can the venue provide a microphone?', 'Does the laptop support the adapter?', 'Who is still waiting for access?', 'Will there be a recording?', 'What remains unresolved?'
  ],
  background: [
    'The previous event had a large audience', 'The team discussed a few options',
    'The room has lots of tables', 'Attendance dropped during the earlier session',
    'Some people mentioned collecting data but no commitment was made',
    'We reviewed the current prototype and took a break',
    'The presentation went well according to the team', 'No decision was made during the discussion', 'The prototype has already been delivered', 'The new room was suggested as an option', 'Maybe we can reschedule if necessary', 'The prior proposal was rejected by the committee'
  ]
};
const classifier = Classifier();
classifier.definePrepTasks([(line) => line.toLowerCase().match(/[a-z]+|\?/g) || []]);
for (const [label, lines] of Object.entries(examples)) {
  for (const line of lines) classifier.learn(line,label);
}
classifier.consolidate();

export function classifyLine(line) {
  const [best, second] = classifier.computeOdds(line);
  if (!best || !second || best[0] === 'background' || best[1] - second[1] < 1) return null;
  return best[0];
}
