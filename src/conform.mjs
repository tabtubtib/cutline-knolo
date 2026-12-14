// Bound both the Cartesian scan and the expansion from repeated clips.
const MAX_SOURCE = 2_000_000, MAX_RETAINED = 4_000_000;
const MAX_CUES = 20_000, MAX_CLIPS = 2_000, MAX_PAIRS = 4_000_000, MAX_ROWS = 50_000;

function check(ok, message) {
  if (!ok) throw new Error(message);
}

const validMs = n => Number.isSafeInteger(n) && n >= 0;
const validRange = item => validMs(item?.start) && validMs(item.end) && item.start < item.end;

export function stamp(ms) {
  check(validMs(ms), 'Expected a nonnegative safe integer in milliseconds');
  const pad = (n, width = 2) => String(n).padStart(width, '0');
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.floor(ms / 60_000) % 60;
  const seconds = Math.floor(ms / 1_000) % 60;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)},${pad(ms % 1_000, 3)}`;
}

function readStamp(token, cue) {
  const parts = /^(\d{2,}):([0-5]\d):([0-5]\d),(\d{3})$/.exec(token);
  check(parts, `Cue ${cue}: expected HH:MM:SS,mmm`);
  const [, h, m, s, ms] = parts.map(Number);
  const value = ((h * 60 + m) * 60 + s) * 1_000 + ms;
  check(validMs(value), `Cue ${cue}: timestamp exceeds safe integer range`);
  return value;
}

// Reject a second timestamp inside a caption. A missing separator could
// otherwise smuggle the next cue's words into an approved caption.
function checkCaption(text, cue) {
  check(typeof text === 'string' && !/[\r\0]/.test(text) && !/^[ \t]*$/m.test(text),
    `Cue ${cue}: expected nonempty caption lines`);
  check(!/^[ \t]*\d+:.*-->/m.test(text), `Cue ${cue}: missing blank line between cues`);
}

export function parseSrt(text) {
  check(typeof text === 'string' && text.length <= MAX_SOURCE,
    `Expected an SRT string of at most ${MAX_SOURCE} characters`);
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').split('\n');
  const cues = [];
  for (let i = 0; i < lines.length;) {
    if (/^[ \t]*$/.test(lines[i])) { i++; continue; }
    const cue = cues.length + 1;
    check(cue <= MAX_CUES, `Too many cues (maximum ${MAX_CUES})`);
    check(/^[ \t]*0*[1-9]\d*[ \t]*$/.test(lines[i++]), `Cue ${cue}: expected a positive SRT index`);
    const timing = /^[ \t]*(\S+)[ \t]+-->[ \t]+(\S+)[ \t]*$/.exec(lines[i++] ?? '');
    check(timing, `Cue ${cue}: expected start --> end`);
    const start = readStamp(timing[1], cue);
    const end = readStamp(timing[2], cue);
    check(start < end, `Cue ${cue}: end must be after start`);
    const first = i;
    while (i < lines.length && !/^[ \t]*$/.test(lines[i])) i++;
    const caption = lines.slice(first, i).join('\n');
    checkCaption(caption, cue);
    cues.push({ start, end, text: caption });
  }
  check(cues.length, 'Expected at least one indexed SRT cue');
  return cues;
}

/** Concatenate source clips as half-open, unit-speed intervals. */
export function conform(cues, clips) {
  check(Array.isArray(clips) && clips.length && clips.length <= MAX_CLIPS,
    `Expected 1 to ${MAX_CLIPS} clips`);
  check(Array.isArray(cues) && cues.length <= MAX_CUES, `Expected at most ${MAX_CUES} cues`);
  check(cues.length * clips.length <= MAX_PAIRS, 'Too many cue/clip combinations');
  let sourceSize = 0;
  for (const [i, cue] of cues.entries()) {
    check(validRange(cue), `Cue ${i + 1}: invalid millisecond range`);
    sourceSize += cue.text?.length ?? 0;
    check(sourceSize <= MAX_SOURCE, 'Too much source text');
    checkCaption(cue.text, i + 1);
  }

  const touched = new Uint8Array(cues.length);
  const rows = [];
  let duration = 0, retained = 0;
  for (const [j, clip] of clips.entries()) {
    check(validRange(clip), `Clip ${j + 1}: invalid millisecond range`);
    const next = duration + (clip.end - clip.start);
    check(validMs(next), 'Output duration exceeds safe integer range');
    for (let i = 0; i < cues.length; i++) {
      const cue = cues[i];
      const lo = Math.max(clip.start, cue.start);
      const hi = Math.min(clip.end, cue.end);
      if (lo >= hi) continue;
      touched[i] = 1;
      const keep = lo === cue.start && hi === cue.end;
      if (keep) retained += cue.text.length;
      check(retained <= MAX_RETAINED, 'Too much retained text');
      check(rows.length < MAX_ROWS, 'Too many output rows');
      rows.push({
        cue: i + 1, clip: j + 1, status: keep ? 'keep' : 'review',
        start: duration + (lo - clip.start), end: duration + (hi - clip.start),
        text: keep ? cue.text : null
      });
    }
    duration = next;
  }
  rows.sort((a, b) => a.start - b.start || a.cue - b.cue);
  for (let i = 0; i < touched.length; i++) {
    if (touched[i]) continue;
    check(rows.length < MAX_ROWS, 'Too many output rows');
    rows.push({ cue: i + 1, clip: null, status: 'drop', start: null, end: null, text: null });
  }
  return { duration, rows };
}

export function exportSrt(rows) {
  check(Array.isArray(rows) && rows.length <= MAX_ROWS, `Expected at most ${MAX_ROWS} rows`);
  const blocks = [];
  let retained = 0;
  for (const row of rows) {
    if (row?.status === 'review' || row?.status === 'drop') continue;
    const index = blocks.length + 1;
    check(row?.status === 'keep' && validRange(row), `Invalid output cue ${index}`);
    retained += row.text?.length ?? 0;
    check(retained <= MAX_RETAINED, 'Too much retained text');
    checkCaption(row.text, index);
    blocks.push(`${index}\n${stamp(row.start)} --> ${stamp(row.end)}\n${row.text}\n\n`);
  }
  return blocks.join('');
}
