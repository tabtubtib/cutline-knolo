import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSrt, conform, exportSrt, stamp } from '../src/conform.mjs';

const timing = '00:00:00,123 --> 00:00:01,456';

test('indexed SRT preserves multiline captions and assigns IDs by input position', () => {
  const input = `\uFEFF7\r\n${timing}\r\n<i>你好</i>\r\nLine two\r\n\r\n12\r\n${timing}\r\nDone`;
  const cues = parseSrt(input);
  assert.deepEqual(cues, [
    { start: 123, end: 1456, text: '<i>你好</i>\nLine two' },
    { start: 123, end: 1456, text: 'Done' }
  ]);
  const { rows } = conform(cues, [{ start: 0, end: 1456 }]);
  assert.deepEqual(rows.map(row => row.cue), [1, 2]);
  assert.equal(exportSrt(rows), `1\n${timing}\n<i>你好</i>\nLine two\n\n2\n${timing}\nDone\n\n`);
});

test('malformed input fails closed without quoting private text', () => {
  for (const input of [
    '', 'PRIVATE', `${timing}\nPRIVATE`, `0\n${timing}\nPRIVATE`,
    '1\nPRIVATE', `1\n${timing}\n  \n`, `1\n${timing}\nPRIVATE\n2\n${timing}\nmore`,
    '1\n00:60:00,000 --> 01:01:00,000\nPRIVATE',
    '1\n00:00:60,000 --> 00:01:30,000\nPRIVATE',
    '1\n00:00:00.000 --> 00:00:01,000\nPRIVATE',
    '1\n00:00:00,001 --> 00:00:00,001\nPRIVATE',
    '1\n00:00:00,002 --> 00:00:00,001\nPRIVATE',
    '1\n00:00:00,000 --> 9999999999:00:00,000\nPRIVATE'
  ]) {
    assert.throws(() => parseSrt(input), error =>
      /cue|srt/i.test(error.message) && !error.message.includes('PRIVATE'));
  }
});

test('boundary contact drops, exact matches keep, a split cue stays redacted across the join', () => {
  const { duration, rows } = conform([
    { start: 0, end: 10, text: 'before' },
    { start: 30, end: 35, text: 'after' },
    { start: 18, end: 24, text: 'split' },
    { start: 10, end: 20, text: 'exact' }
  ], [{ start: 10, end: 20 }, { start: 20, end: 30 }]);
  assert.equal(duration, 20);
  assert.deepEqual(rows, [
    { cue: 4, clip: 1, status: 'keep', start: 0, end: 10, text: 'exact' },
    { cue: 3, clip: 1, status: 'review', start: 8, end: 10, text: null },
    { cue: 3, clip: 2, status: 'review', start: 10, end: 14, text: null },
    { cue: 1, clip: null, status: 'drop', start: null, end: null, text: null },
    { cue: 2, clip: null, status: 'drop', start: null, end: null, text: null }
  ]);
  assert.equal(exportSrt(rows), '1\n00:00:00,000 --> 00:00:00,010\nexact\n\n');
  assert.equal(exportSrt(rows.slice(1)), '');
});

test('reordered and repeated clips independently project complete and partial occurrences', () => {
  const a = Object.freeze({ start: 3000, end: 4000 });
  const b = Object.freeze({ start: 0, end: 1000 });
  const { duration, rows } = conform([
    { start: 3100, end: 3200, text: 'late' },
    { start: 100, end: 200, text: 'early' }
  ], Object.freeze([a, b, { start: 3150, end: 3300 }, a]));
  assert.equal(duration, 3150);
  assert.deepEqual(rows, [
    { cue: 1, clip: 1, status: 'keep', start: 100, end: 200, text: 'late' },
    { cue: 2, clip: 2, status: 'keep', start: 1100, end: 1200, text: 'early' },
    { cue: 1, clip: 3, status: 'review', start: 2000, end: 2050, text: null },
    { cue: 1, clip: 4, status: 'keep', start: 2250, end: 2350, text: 'late' }
  ]);
  assert.deepEqual(parseSrt(exportSrt(rows)), [
    { start: 100, end: 200, text: 'late' },
    { start: 1100, end: 1200, text: 'early' },
    { start: 2250, end: 2350, text: 'late' }
  ]);
});

test('exact millisecond arithmetic even for clips far into a long source', () => {
  const max = Number.MAX_SAFE_INTEGER;
  assert.equal(stamp(0), '00:00:00,000');
  assert.equal(stamp(3599999), '00:59:59,999');
  assert.equal(stamp(360000000), '100:00:00,000');
  const cue = { start: max - 1, end: max, text: 'last' };
  assert.deepEqual(parseSrt(`1\n${stamp(max - 1)} --> ${stamp(max)}\nlast`), [cue]);
  const { rows } = conform([cue], [{ start: 0, end: 11 }, { start: max - 2, end: max }]);
  assert.deepEqual([rows[0].start, rows[0].end], [12, 13]);
  assert.throws(() => conform([], [{ start: 0, end: max }, { start: 0, end: 1 }]), /duration/);
});

test('invalid ranges, oversized inputs and excessive expansion are rejected', () => {
  const cue = { start: 0, end: 1, text: 'x' };
  assert.throws(() => conform([cue], []), /clip/);
  for (const value of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '1', null]) {
    assert.throws(() => stamp(value));
    assert.throws(() => conform([cue], [{ start: value, end: 3 }]), /Clip 1/);
    assert.throws(() => conform([{ ...cue, end: value }], [cue]), /Cue 1/);
  }
  for (const end of [1, 2]) {
    assert.throws(() => conform([cue], [{ start: 2, end }]), /Clip 1/);
  }
  assert.throws(() => parseSrt('x'.repeat(2_000_001)), /at most/);
  assert.throws(() => conform(Array(20_001).fill(cue), [cue]), /cues/);
  assert.throws(() => conform([cue], Array(2_001).fill(cue)), /clips/);
  assert.throws(() => conform(Array(10_000).fill(cue), Array(401).fill(cue)), /combinations/);
  assert.throws(() => conform(Array(101).fill(cue), Array(500).fill(cue)), /rows/);
  assert.throws(() => conform([{ ...cue, text: 'x'.repeat(1_000_001) }], Array(4).fill(cue)), /retained/);
});

// Independent reference: visit each retained source millisecond in output
// order and collect its cue memberships. No interval projection arithmetic.
function oracle(cues, clips) {
  const rows = [];
  const seen = new Set();
  let duration = 0;
  for (const [j, clip] of clips.entries()) {
    const active = new Map();
    for (let t = clip.start; t < clip.end; t++, duration++) {
      for (const [i, cue] of cues.entries()) {
        if (t < cue.start || t >= cue.end) continue;
        if (!active.has(i)) {
          const row = { cue: i + 1, clip: j + 1, start: duration, status: 'review', text: null };
          active.set(i, row);
          rows.push(row);
          seen.add(i);
        }
        const row = active.get(i);
        row.end = duration + 1;
        if (row.end - row.start === cue.end - cue.start) {
          row.status = 'keep';
          row.text = cue.text;
        }
      }
    }
  }
  cues.forEach((_, i) => {
    if (!seen.has(i)) rows.push({ cue: i + 1, clip: null, status: 'drop', start: null, end: null, text: null });
  });
  return { duration, rows };
}

test('500 seeded random edits match a millisecond-by-millisecond playback oracle', () => {
  let seed = 761;
  function random(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed * n / 2 ** 32);
  }
  function interval() {
    const start = random(30);
    return { start, end: start + 1 + random(10) };
  }
  for (let i = 0; i < 500; i++) {
    const cues = Array.from({ length: random(9) }, (_, j) => ({ ...interval(), text: String(j) }));
    const clips = Array.from({ length: 1 + random(7) }, interval);
    assert.deepEqual(conform(cues, clips), oracle(cues, clips), `edit ${i}`);
  }
});
