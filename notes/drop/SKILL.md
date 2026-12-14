# Cutline / absent dialogue

Search phrase: absent dialogue

Use half-open intervals measured in integer milliseconds. Compare the cue [s,e) against every retained source clip [a,b). Touching endpoints give zero overlap. If max(s,a) >= min(e,b) for every clip, put the cue on the omission list once. Do not emit a zero-duration line. Do not copy its text into the report, a query, or the output.

A cue missing from the first clip may reappear in a later selection. Only decide omission after examining the complete edit list. Preserve the original one-based cue position for traceability even when the SRT numbering has gaps.

Check: cue [4000,5000) touches the end of [1000,4000) and the start of [5000,7000). It belongs to neither. Adding [3800,5500) would keep one complete occurrence and remove the omission.
