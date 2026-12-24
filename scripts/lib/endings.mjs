import {findSignoffSec} from './auto-cut.mjs';

export function resolveEnding({creator, words, signoffFromSec}) {
  const ending = {...creator.ending};
  const notices = [];
  let at = null;
  if (ending.signOff !== null) {
    at = Number.isFinite(signoffFromSec) ? signoffFromSec : findSignoffSec(words, ending.signOff);
    if (at === null) {
      notices.push(`The recorded sign-off «${ending.signOff}» is not in this video's transcript, so the sign-off is off for this video.`);
      ending.signOff = null;
    }
  } else if (Number.isFinite(signoffFromSec)) {
    notices.push('signoffFromSec was ignored: the recorded sign-off is off in the profile.');
  }
  return {creator: {...creator, ending}, signoffFromSec: at, notices};
}

// The ending rule itself lives with the edit, so the live editor and the export gate read the same one.
export {CARTOON_ENDING, endingIssues, signoffCoverageIssues, tailFrameOf} from '../../engine/src/prepared-edit/endings.ts';
