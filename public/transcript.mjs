const limit = 12000;
const clock = '(?:\\d{1,2}:)?[0-5]?\\d:[0-5]\\d(?:[.,]\\d{1,3})?';
const range = new RegExp('^(' + clock + ')\\s+-->\\s+(' + clock + ')(?:\\s|$)');
const leadingClock = new RegExp('^\\[?(' + clock + ')\\]?(?:\\s*[-–]\\s*|\\s+|$)(.*)$');
const trailingClock = new RegExp('^(.*?)\\s+\\[?(' + clock + ')\\]?$');
const namePattern = /^[\p{L}\p{M}][\p{L}\p{M} .’'\-]{0,59}$/u;
const timestamp = (value) => value?.replace(',', '.') || null;
const decode = (text) => text.replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_, name) => ({
  amp: '&', lt: '<', gt: '>', nbsp: ' ', lrm: '\u200e', rlm: '\u200f',
})[name]);

function label(text) {
  const separator = text.indexOf(':');
  const speaker = text.slice(0, separator).trim();
  if (separator < 1 || !namePattern.test(speaker)) return null;
  return { speaker, text: text.slice(separator + 1).trim() };
}

function cues(lines, append) {
  for (const block of lines.join('\n').split(/\n[\t ]*\n+/)) {
    const section = block.trim().split('\n');
    if (/^(?:WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/.test(section[0])) continue;
    const timingIndex = range.test(section[0].trim()) ? 0 : 1;
    const time = range.exec(section[timingIndex]?.trim() || '');
    if (!time) continue;
    const startTime = timestamp(time[1]);
    const endTime = timestamp(time[2]);
    let speaker = '';
    for (const raw of section.slice(timingIndex + 1)) {
      const line = raw.trim();
      const voices = line.split(/(?=<v(?:\.[^\s>]+)?\s)/i);
      for (const voice of voices) {
        const tagged = /^<v(?:\.[^\s>]+)?\s+([^>]+)>/i.exec(voice);
        if (tagged) speaker = decode(tagged[1]).trim();
        const plain = decode(voice.replace(/<[^>]*>/g, '')).trim();
        const named = tagged ? null : label(plain);
        if (named) speaker = named.speaker;
        if (named?.text || (!named && plain)) append(named ? named.text : plain, speaker, startTime, endTime);
      }
    }
  }
}

function plainText(lines, append) {
  let speaker = '';
  let startTime = null;
  for (const [index, raw] of lines.entries()) {
    let line = raw.trim();
    if (!line) {
      speaker = '';
      startTime = null;
      continue;
    }
    const timeAfter = trailingClock.exec(line);
    if (timeAfter && namePattern.test(timeAfter[1].trim())) {
      speaker = timeAfter[1].trim();
      startTime = timestamp(timeAfter[2]);
      continue;
    }
    const timeBefore = leadingClock.exec(line);
    if (timeBefore) {
      startTime = timestamp(timeBefore[1]);
      line = timeBefore[2];
      if (!line) continue;
    }
    const named = label(line);
    if (named) {
      if (!timeBefore && lines[index + 1] && leadingClock.test(lines[index + 1].trim())) startTime = null;
      speaker = named.speaker;
      if (named.text) append(named.text, speaker, startTime);
    } else if (namePattern.test(line) && leadingClock.test(lines[index + 1]?.trim() || '')) {
      speaker = line;
      startTime = null;
    } else {
      append(line, speaker, startTime);
    }
  }
}

export function parseTranscript(filename, raw) {
  const extension = filename.split('.').at(-1)?.toLowerCase();
  if (!['txt', 'vtt', 'srt'].includes(extension)) throw new Error('Choose a .txt, .vtt, or .srt transcript.');
  const lines = raw.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  const parts = [], offsets = [], speakers = new Set();
  let length = 0;
  const append = (line, speaker, startTime, endTime = null) => {
    if (!line) return;
    const text = speaker ? speaker + ': ' + line : line;
    const start = length + Number(parts.length > 0);
    length = start + text.length;
    if (length > limit) throw new Error('This transcript exceeds 12,000 characters after normalization.');
    parts.push(text);
    offsets.push({ start, end: length, startTime, endTime, speaker });
    if (speaker && !/^(?:action(?: item)?|decision|(?:open )?question)$/i.test(speaker)) speakers.add(speaker);
  };
  if (extension === 'txt') plainText(lines, append);
  else cues(lines, append);
  if (!parts.length) throw new Error('This transcript has no readable meeting text.');
  return { text: parts.join('\n'), offsets, participants: [...speakers] };
}

export function cueTime(transcript, start, end) {
  if (!transcript || !Number.isInteger(start) || !Number.isInteger(end) || end <= start) return null;
  const covering = transcript.offsets.filter((cue) => cue.end > start && cue.start < end);
  const first = covering[0];
  const last = covering.at(-1);
  return first?.startTime ? { startTime: first.startTime, endTime: last.endTime } : null;
}
