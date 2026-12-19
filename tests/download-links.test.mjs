import test from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {ROOT} from '../scripts/lib/project-paths.mjs';
import {checkDownloads, pinnedDownloads} from '../scripts/lib/download-links.mjs';

const lock = JSON.parse(await fs.readFile(path.join(ROOT, 'versions.lock.json'), 'utf8'));
const pin = {name: 'ffmpeg', url: 'https://example.test/ffmpeg.7z', bytes: 1000};
const answer = (status, total = 1000) => async () => new Response(status === 206 ? 'x' : null, {status, headers: status === 206 ? {'content-range': `bytes 0-0/${total}`} : {}});
const check = (fetchImpl, pins = [pin]) => checkDownloads(pins, {fetch: fetchImpl, sleep: async () => {}});

test('every pinned address in the lock is checked', () => {
  const pins = pinnedDownloads(lock), names = pins.map(item => item.name);
  assert.equal(pins.length, JSON.stringify(lock).match(/"url":/g).length);
  for (const name of ['node', 'git', 'ffmpeg', 'ffmpeg.extractor', 'browser', 'transcription.model']) assert.ok(names.includes(name), name);
});

test('a file that answers with the pinned size passes; a gone or resized file is named', async () => {
  assert.deepEqual(await check(answer(206)), []);
  assert.deepEqual((await check(answer(404))).map(item => [item.name, item.problem]), [['ffmpeg', 'HTTP 404']]);
  assert.match((await check(answer(206, 999)))[0].problem, /999 bytes, expected 1000/);
  assert.deepEqual(await check(answer(206, 5), [{...pin, bytes: null}]), [], 'an entry without a pinned size only has to answer');
});

test('a passing network fault is retried, a lasting one is reported', async () => {
  let calls = 0;
  assert.deepEqual(await check(async (...args) => { calls += 1; if (calls < 3) throw new TypeError('fetch failed'); return answer(206)(...args); }), []);
  assert.equal(calls, 3);
  assert.match((await check(async () => { throw new TypeError('fetch failed'); }))[0].problem, /fetch failed/);
});
