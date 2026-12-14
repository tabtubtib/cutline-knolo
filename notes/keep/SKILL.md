# Cutline / intact caption

Search phrase: intact caption

Use this rule for a whole cue contained in one retained clip. Work in integer milliseconds at normal speed. Let source cue [s,e) sit inside source clip [a,b) with a <= s < e <= b. Let P be the sum of the durations of all earlier clips in the output edit list. Copy the cue text verbatim into [P + (s - a), P + (e - a)). An endpoint exactly on the cut still qualifies. Parenthesize the deltas before adding P to avoid overflow in an intermediate sum.

Evaluate each clip occurrence independently. A repeat can legitimately produce a second subtitle. Never collapse rows just because their source cue number or text matches. Sort by output start, then by source cue position, and renumber the exported SRT from one.

Check: take [8000,10000) followed by [1000,4000). Cue [1200,1800) now runs at [2200,2800). If the second clip plays twice, another copy runs at [5200,5800). Only timing is preserved. A reviewer still checks reading speed and competing lines.
