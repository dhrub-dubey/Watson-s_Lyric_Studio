// Keep Whisper's segment text and ending. Only tighten the leading gap when
// the full line matches a contiguous run of words in the same time window.
function letters(s) {
  return String(s ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, "");
}
export function timedLyrics({segments, words}) {
  const tokens = (Array.isArray(words) ? words : [])
    .map(w => ({text:letters(w?.word), start:w?.start, end:w?.end}))
    .filter(w => w.text && Number.isFinite(w.start) && Number.isFinite(w.end)
      && w.start >= 0 && w.end >= w.start);
  let cursor = 0;
  const lines = [];
  for (const segment of Array.isArray(segments) ? segments : []) {
    if (typeof segment?.text !== "string") continue;
    const {start, end} = segment;
    const text = segment.text.trim();
    if (!text || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) continue;
    const cue = {start,end,text};
    lines.push(cue);
    const target = letters(text);
    if (!target) continue;
    while (cursor < tokens.length && tokens[cursor].end <= start) cursor++;
    for (let i = cursor; i < tokens.length && tokens[i].start < end; i++) {
      const first = tokens[i];
      if (first.start < start - 0.2 || !target.startsWith(first.text)) continue;
      let match = "";
      for (let j = i; j < tokens.length; j++) {
        const token = tokens[j];
        if (token.start >= end || token.end > end + 0.2 || (j > i && token.start < tokens[j-1].start)) break;
        match += token.text;
        if (!target.startsWith(match)) break;
        if (match === target) {
          // Never advance a line into the previous segment or leave a flash.
          if (first.start > start && first.end > first.start && end - first.start >= 0.1) cue.start = first.start;
          cursor = j + 1;
          break;
        }
      }
      if (cursor > i) break;
    }
  }
  return lines;
}
