# Cutline · subtitles after an edit

What happens if the cut keeps just 100 ms of “No, take the west exit”? Copying the entire line puts words back into the video. Cutline moves intact captions, flags partial speech for a listening pass and omits deleted cues. Each decision points to a replayable Knolo query. The three fixed queries never include the dialogue.

**Try it offline.** Download [Cutline.html](Cutline.html) and open it locally. Select Review to read the rule. Change the second clip from 1000–3000 to 1000–4000 in Edit source. Cue 2 now appears in the draft. The page uses bundled evidence. Run the CLI below to independently verify it.

## Reproduce the example

Node 20+ with npm. Only installation needs registry access. Use a local filesystem supporting hard links.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run replay
node scripts/demo.mjs --check
```

The [sample](demo/sample.srt) and [four cuts](demo/cuts.json) yield [8.5 seconds](demo/ledger.json), four retained occurrences including a repeat, one partial and one omission. A seeded playback oracle checks 500 additional edits. Tests reject all six ways of substituting a valid receipt for another rule.

## Use with an editing agent

```sh
node scripts/conform.mjs demo/sample.srt demo/cuts.json --ledger
node scripts/conform.mjs demo/sample.srt demo/cuts.json --draft
```

Read indexed UTF-8 SRT and a JSON array of source clips with integer start and end in milliseconds. Intervals exclude the end. Concatenate clips at 1× in list order. The ledger uses one-based input positions and omits dialogue. Keep the draft private. Listen to every review interval and check readability and overlapping lines before release. No speed ramps, dissolves or word alignment. Adjacent cuts are independent.

## Knowledge Image and receipts

- SHA-256 `d9a50836ad714195ec10ff9a801746a86ed4c049c92b36d3a9864b45009b6407`
- State root `sha256-2f11eca52054d08b3d2370ec144dea27e6e8a19dbc0883d4309c6f45cdb45a05`

| Search | Rule | Bundle | CLI output |
| --- | --- | --- | --- |
| intact caption | [Keep](notes/keep/SKILL.md) | [receipt](evidence/keep.receipt.json) | [verify](evidence/keep.verify.json) · [cite](evidence/keep.cite.json) |
| clipped speech | [Review](notes/review/SKILL.md) | [receipt](evidence/review.receipt.json) | [verify](evidence/review.verify.json) · [cite](evidence/review.cite.json) |
| absent dialogue | [Drop](notes/drop/SKILL.md) | [receipt](evidence/drop.receipt.json) | [verify](evidence/drop.verify.json) · [cite](evidence/drop.cite.json) |

`npm run verify` checks all three shipped bundles against [cutline.v5](evidence/cutline.v5), compares the recorded CLI output and tests rejection of a changed image. `npm run replay` also rebuilds from three allowlisted notes in an isolated home, exports with knolo-box, mounts via MCP stdio, searches and reads each note, then exports redacted receipts and compares the rebuilt pin and object IDs. Fresh receipt IDs can differ. The receipts establish retrieval integrity. Timing decisions are separately computed and tested. No transcript, media or user memory enters the image.

Original code, notes and synthetic example under [Apache-2.0](LICENSE). Authored and tested with OpenAI Codex for [Knolo Challenge #294, Lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294). Uses the upstream [mount](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [receipt](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md) workflows.
