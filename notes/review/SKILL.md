# Cutline / clipped speech

Search phrase: clipped speech

A cue and a clip have positive overlap when max(s,a) < min(e,b). If either edge of the cue lies outside this clip, reserve a review interval. Put the overlap at [P + (max(s,a) - a), P + (min(e,b) - a)), where P is this clip's start in the assembled video. Record the cue and clip numbers. Withhold the entire text from automatic export.

A time fraction cannot tell you which words survived. Do not truncate the string proportionally, copy it to both fragments, or infer missing words. Even two abutting selections require review when they split a cue. An editor may explicitly join the selections before conforming if the original continuity is intentional.

Check: cue [2900,3900) says "No, take the west exit." A clip ending at 3000 may contain only the beginning. Have the editor listen to the retained audio, write what is heard, and check the timing. A draft with unresolved intervals needs that pass before release.
