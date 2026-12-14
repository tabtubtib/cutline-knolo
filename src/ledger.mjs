import { conform } from './conform.mjs';

// Distinguish a genuine receipt from one that is relevant to this decision.
// Run the Knolo verifier before accepting an external bundle.
export function bindRule(key, pin, entry, bundle) {
  const r = bundle.receipt;
  const hits = r.queryResult.hits;
  const actual = r.queryResult.plan.textQuery.terms.map(t => t.text).join(' ');
  if (bundle.pack.byteSha256 !== pin.sha256 || bundle.pack.stateRoot !== pin.stateRoot ||
      entry.receiptId !== r.receiptId || r.query !== entry.query || actual !== entry.query ||
      r.authorization.decision !== 'allow' || hits.length !== 1 || hits[0].objectId !== entry.objectId ||
      r.returned.length !== 1 || r.returned[0].objectId !== entry.objectId) {
    throw new Error('Wrong evidence for ' + key);
  }
}

export function ledger(cues, clips, pin) {
  const {duration, rows} = conform(cues, clips);
  return {
    version:1, duration, pack:pin.sha256,
    rows:rows.map(({cue,clip,start,end,status}) => ({
      cue, clip, start, end, status,
      receipt:pin.rules[status].receiptId,
      citation:'sha256-'+pin.rules[status].bundleSha256
    }))
  };
}
