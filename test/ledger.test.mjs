import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSrt, conform, exportSrt } from '../src/conform.mjs';
import { bindRule, ledger } from '../src/ledger.mjs';

const file = path => readFileSync(new URL('../'+path, import.meta.url), 'utf8');
const pin = JSON.parse(file('evidence/pin.json'));
const clips = JSON.parse(file('demo/cuts.json'));
const cues = parseSrt(file('demo/sample.srt'));

test('four shots, one repeat, 100 ms of uncertain speech and a boundary-only omission', () => {
  const result = ledger(cues, clips, pin);
  assert.equal(result.duration,8500);
  assert.deepEqual(result.rows.map(r => [r.cue,r.clip,r.start,r.end,r.status]), [
    [5,1,0,1500,'keep'], [1,2,2000,3500,'keep'], [2,2,3900,4000,'review'],
    [4,3,4500,6000,'keep'], [5,4,6500,8000,'keep'], [3,null,null,null,'drop']
  ]);
  assert.deepEqual(result,JSON.parse(file('demo/ledger.json')));
  const draft = exportSrt(conform(cues,clips).rows);
  assert.equal(draft,file('demo/draft.srt'));
  for (const cue of cues) assert.ok(!JSON.stringify(result).includes(cue.text));
  assert.ok(!draft.includes(cues[1].text) && !draft.includes(cues[2].text));
});

test('a valid receipt for a different editing rule cannot justify a row', () => {
  for (const [key, rule] of Object.entries(pin.rules)) {
    for (const other of Object.keys(pin.rules)) {
      const bundle = JSON.parse(file('evidence/'+other+'.receipt.json'));
      const bind = () => bindRule(key, pin, rule, bundle);
      if (key === other) assert.doesNotThrow(bind);
      else assert.throws(bind, /Wrong evidence/);
    }
  }
});
