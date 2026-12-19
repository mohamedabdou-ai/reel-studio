// Fails when a pinned download has disappeared or changed at its source, so a dead link is found before a new user meets it.
import {ROOT} from './lib/project-paths.mjs';
import {readLock} from './lib/studio-lock.mjs';
import {checkDownloads, pinnedDownloads} from './lib/download-links.mjs';

const pins = pinnedDownloads(await readLock(ROOT));
const broken = await checkDownloads(pins);
for (const {name, problem, url} of broken) console.error(`${name}: ${problem}: ${url}`);
console.log(JSON.stringify({ok: broken.length === 0, checked: pins.length, broken: broken.length}));
process.exitCode = broken.length ? 1 : 0;
