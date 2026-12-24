import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {ROOT} from '../scripts/lib/project-paths.mjs';
import {BROWSER_RETRY_DELAYS_MS, PACKAGES_TIMEOUT_MS, browserHomeProblem, platformProblem, runProcess, runSetup, setupSteps} from '../scripts/lib/studio-setup.mjs';
import {npmCliBeside, resolveNpmCommand} from '../scripts/lib/npm-command.mjs';
import {classifySetupError} from '../scripts/lib/setup-failure.mjs';
import {quickChecks} from '../scripts/lib/studio-doctor.mjs';
import {EDITOR_PACKAGES} from '../scripts/lib/engine-dependencies.mjs';
import {browserFolder, validateLock} from '../scripts/lib/studio-lock.mjs';

const lock = JSON.parse(await fs.readFile(path.join(ROOT, 'versions.lock.json'), 'utf8'));
const roomy = {statfs: async () => ({bavail: 1e7, bsize: 4096})};
const cramped = {statfs: async () => ({bavail: 10, bsize: 4096})};

async function sandbox(t) {
  const parent = path.join(ROOT, 'state', 'tmp', 'setup-steps-tests');
  await fs.mkdir(parent, {recursive: true});
  const root = await fs.mkdtemp(path.join(parent, 'case-'));
  t.after(async () => { assert.equal(path.dirname(root), parent); await fs.rm(root, {recursive: true, force: true}); });
  await fs.mkdir(path.join(root, 'engine'), {recursive: true});
  return root;
}
const stepOf = (root, id, deps) => setupSteps(root, lock, deps).find(step => step.id === id);
const failWith = outputTail => Object.assign(new Error('npm-cli.js exited with code 1'), {outputTail});

test('a failed child keeps the end of its output for the reason', async () => {
  await assert.rejects(runProcess(process.execPath, ['-e', "process.stdout.write('ok '); process.stderr.write('npm error code EPERM'); process.exit(1)"], {cwd: ROOT}),
    error => /exited with code 1/.test(error.message) && /EPERM/.test(error.outputTail) && classifySetupError(error) === 'file-locked');
});

test('a child that runs too long is stopped with the timeout reason', async () => {
  await assert.rejects(runProcess(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'], {cwd: ROOT, timeoutMs: 200}), error => error.reason === 'timeout');
});

test('packages run npm ci with network retries and once more from the cache after a network error', async t => {
  const root = await sandbox(t), calls = [];
  const run = async (command, args, options) => { calls.push({args, options}); if (calls.length === 1) throw failWith('npm error code ECONNRESET'); };
  await assert.rejects(stepOf(root, 'packages', {run, ...roomy}).run(() => {})); // The empty sandbox then fails the dependency check.
  assert.equal(calls.length, 2);
  for (const flag of ['ci', '--ignore-scripts', '--fetch-retries=5', '--fetch-retry-mintimeout=10000', '--fetch-retry-maxtimeout=120000']) assert.ok(calls[0].args.includes(flag), flag);
  assert.ok(!calls[0].args.includes('--prefer-offline'));
  assert.ok(calls[1].args.includes('--prefer-offline'));
  assert.equal(calls[0].options.timeoutMs, PACKAGES_TIMEOUT_MS);
});

test('npm waits for a locked file and succeeds on the second cached retry', async t => {
  const root = await sandbox(t), events = [];
  let attempts = 0;
  const run = async (_command, args, {cwd}) => {
    events.push(args.includes('--prefer-offline') ? 'cached' : 'ci');
    if (++attempts <= 2) throw failWith('npm error code EBUSY\nnpm error syscall unlink');
    await fs.writeFile(path.join(cwd, 'package.json'), '{}');
    for (const name of EDITOR_PACKAGES) {
      const dir = path.join(cwd, 'node_modules', name);
      await fs.mkdir(dir, {recursive: true});
      await fs.writeFile(path.join(dir, 'package.json'), JSON.stringify({name, main: 'index.js'}));
      await fs.writeFile(path.join(dir, 'index.js'), '');
    }
    await fs.writeFile(path.join(cwd, 'node_modules/.package-lock.json'), '{}');
  };
  const packages = stepOf(root, 'packages', {run, sleep: async ms => events.push(ms), ...roomy});
  await packages.run(() => {});
  assert.deepEqual(events, ['ci', 3000, 'cached', 10000, 'cached']);
  assert.equal(await packages.verify(), true);
});

test('persistent npm locks have a retry limit and a different fatal error stops immediately', async t => {
  const root = await sandbox(t);
  for (const [lastCode, expected] of [['EPERM', 3], ['ENOSPC', 2]]) {
    let calls = 0;
    const run = async () => { throw failWith('npm error code ' + (++calls === 1 ? 'EPERM' : lastCode)); };
    await assert.rejects(stepOf(root, 'packages', {run, sleep: async () => {}, ...roomy}).run(() => {}),
      error => error.outputTail === 'npm error code ' + lastCode);
    assert.equal(calls, expected);
  }
});

test('npm is taken from the running Node, then from the portable Node, and is never guessed', () => {
  const running = path.join('C:', 'bare', 'node.exe'), portable = path.join('D:', 'studio', 'Tools', 'node', 'node.exe');
  const withNpm = (...nodes) => ({nodes: [running, portable], exists: file => nodes.map(npmCliBeside).includes(file)});
  assert.deepEqual(resolveNpmCommand(['ci'], withNpm(running, portable)), {command: running, args: [npmCliBeside(running), 'ci']});
  assert.deepEqual(resolveNpmCommand(['ci'], withNpm(portable)), {command: portable, args: [npmCliBeside(portable), 'ci']});
  assert.equal(resolveNpmCommand(['ci'], withNpm()), null);
});

test('a Node without npm gets the pinned portable Node, then installs the packages with its npm', async t => {
  const root = await sandbox(t), calls = [];
  const portable = path.join(root, 'Tools', 'node', 'node.exe');
  let installed = false;
  const resolveNpm = args => installed ? {command: portable, args: [npmCliBeside(portable), ...args]} : null;
  const run = async (command, args) => { calls.push({command, args}); if (args.some(arg => arg.endsWith('install-node.ps1'))) installed = true; };
  await assert.rejects(stepOf(root, 'packages', {run, resolveNpm, ...roomy}).run(() => {})); // The empty sandbox then fails the dependency check.
  assert.deepEqual(calls.map(call => call.command), ['powershell.exe', portable]);
  assert.ok(calls[0].args.includes('-PortableOnly'), 'a system Node elsewhere on PATH must not satisfy the request');
  assert.ok(calls[1].args.includes('ci'));
});

test('a portable Node that still has no npm stops with a clear error instead of a missing module', async t => {
  const root = await sandbox(t);
  await assert.rejects(stepOf(root, 'packages', {run: async () => {}, resolveNpm: () => null, ...roomy}).run(() => {}), /npm was not found/);
});

test('setup is refused in one line outside Windows', () => {
  assert.equal(platformProblem('win32'), null);
  for (const platform of ['darwin', 'linux']) assert.match(platformProblem(platform), /ويندوز/);
});

test('packages do not rerun after a full disk and refuse to start without space', async t => {
  const root = await sandbox(t);
  let calls = 0;
  const run = async () => { calls += 1; throw failWith('npm error code ENOSPC'); };
  await assert.rejects(stepOf(root, 'packages', {run, ...roomy}).run(() => {}), error => classifySetupError(error) === 'disk-full');
  assert.equal(calls, 1);
  calls = 0;
  await assert.rejects(stepOf(root, 'packages', {run, ...cramped}).run(() => {}), error => error.reason === 'disk-full' && Boolean(error.hint));
  assert.equal(calls, 0, 'nothing is downloaded when the disk is short');
});

const digest = data => createHash('sha256').update(data).digest('hex');
const browserPin = {...lock.browser, exeSha256: digest('test browser')};
const offlineBrowser = root => setupSteps(root, {browser: browserPin}, {
  ...cramped, run: async () => assert.fail('no download'), sleep: async () => {},
}).find(step => step.id === 'browser');

async function seedBrowser(home) {
  const exe = path.join(home, browserPin.exe);
  await fs.mkdir(path.dirname(exe), {recursive: true});
  await fs.writeFile(exe, 'test browser');
  await fs.writeFile(path.join(home, browserFolder(browserPin.exe), 'VERSION'), browserPin.version);
}

// Use the installed renderer's own lookup without launching Chrome or calling its downloader.
function rendererCache(cwd) {
  const resolver = path.join(ROOT, 'engine/node_modules/@remotion/renderer/dist/browser/get-download-destination.js');
  const home = execFileSync(process.execPath, ['-e', 'process.stdout.write(require(process.argv[1]).getDownloadsCacheDir())', resolver],
    {cwd, encoding: 'utf8', windowsHide: true});
  assert.equal(path.relative(cwd, home), path.join('node_modules', '.remotion'));
  return home;
}

for (const cached of [false, true]) {
  test('under an ancestor package.json, Remotion and doctor find the ' + (cached ? 'reused' : 'new') + ' browser', async t => {
    const parent = await sandbox(t), root = path.join(parent, 'studio'), engine = path.join(root, 'engine');
    await fs.writeFile(path.join(parent, 'package.json'), '{"name":"unrelated"}');
    await fs.mkdir(engine, {recursive: true});
    await fs.writeFile(path.join(engine, 'package.json'), '{}');
    if (cached) await seedBrowser(path.join(root, '.remotion'));
    const run = async (_command, _args, {cwd}) => {
      assert.equal(cwd, engine);
      await seedBrowser(rendererCache(cwd));
    };
    const browser = cached ? offlineBrowser(root) : setupSteps(root, {browser: browserPin}, {...roomy, run, sleep: async () => {}}).find(s => s.id === 'browser');
    assert.equal(browserHomeProblem(root), null, 'the settings screen must allow setup to start');
    const state = await runSetup({steps: [browser], state: {}, save: async () => {}});
    assert.equal(state.status, 'done', state.error);
    for (const cwd of [root, engine]) {
      const home = rendererCache(cwd);
      assert.equal(await fs.readFile(path.join(home, browserPin.exe), 'utf8'), 'test browser');
      assert.equal(await fs.readFile(path.join(home, browserFolder(browserPin.exe), 'VERSION'), 'utf8'), browserPin.version);
    }
    const {checks} = await quickChecks(root, {lock, gitExe: null, readProfile: async () => ({}), runsTool: () => false});
    assert.equal(checks.location.ok, true);
    assert.equal(checks.browser.ok, true);
    assert.equal(await fs.readFile(path.join(parent, 'package.json'), 'utf8'), '{"name":"unrelated"}');
    assert.deepEqual((await fs.readdir(parent)).sort(), ['engine', 'package.json', 'studio']);
  });
}

test('a studio package.json is preserved and a missing root browser link invalidates a completed step', async t => {
  const root = await sandbox(t);
  await fs.writeFile(path.join(root, 'package.json'), '{"private":true,"name":"mine"}');
  await seedBrowser(path.join(root, 'engine/node_modules/.remotion'));
  await seedBrowser(path.join(root, '.remotion'));
  const browser = offlineBrowser(root);
  assert.equal(await browser.verify(), false);
  await browser.run(() => {});
  assert.equal(await browser.verify(), true);
  assert.equal(await fs.readFile(path.join(root, 'package.json'), 'utf8'), '{"private":true,"name":"mine"}');
  assert.equal(await fs.readFile(path.join(root, 'node_modules/.remotion', browserPin.exe), 'utf8'), 'test browser');
});

test('the only remaining studio cache restores both older locations without downloading', async t => {
  const root = await sandbox(t);
  await fs.writeFile(path.join(root, 'package.json'), '{}');
  await seedBrowser(path.join(root, 'node_modules/.remotion'));
  const browser = offlineBrowser(root);
  await browser.run(() => {});
  assert.equal(await browser.verify(), true);
  for (const home of ['.remotion', 'engine/node_modules/.remotion']) {
    assert.equal(await fs.readFile(path.join(root, home, browserPin.exe), 'utf8'), 'test browser');
  }
});

test('a pinned executable with missing or stale VERSION markers is repaired before Remotion can redownload it', async t => {
  const root = await sandbox(t);
  await fs.writeFile(path.join(root, 'package.json'), '{}');
  const homes = ['engine/node_modules/.remotion', '.remotion', 'node_modules/.remotion'];
  for (const home of homes) await seedBrowser(path.join(root, home));
  const marker = home => path.join(root, home, browserFolder(browserPin.exe), 'VERSION');
  await fs.writeFile(marker(homes[0]), 'old');
  await fs.unlink(marker(homes[2]));
  const browser = offlineBrowser(root);
  assert.equal(await browser.verify(), false);
  await browser.run(() => {});
  for (const home of homes) assert.equal(await fs.readFile(marker(home), 'utf8'), browserPin.version);
  assert.equal(await browser.verify(), true);
});

test('an update keeps only the pinned browser: the older build goes once the new one is in place', async t => {
  const root = await sandbox(t), homes = ['.remotion', 'engine/node_modules/.remotion', 'node_modules/.remotion'];
  await fs.writeFile(path.join(root, 'package.json'), '{}');
  for (const home of homes) {
    const shell = path.join(root, home, 'chrome-headless-shell');
    await fs.mkdir(path.join(shell, 'win64/chrome-headless-shell-win64'), {recursive: true});
    await fs.writeFile(path.join(shell, 'win64/chrome-headless-shell-win64/chrome-headless-shell.exe'), 'older browser');
    await fs.writeFile(path.join(shell, 'VERSION'), '149.0.7790.0');
  }
  await seedBrowser(path.join(root, homes[0]));
  const browser = offlineBrowser(root);
  assert.equal(await browser.verify(), false);
  await browser.run(() => {});
  assert.equal(await browser.verify(), true);
  for (const home of homes) assert.deepEqual(await fs.readdir(path.join(root, home, 'chrome-headless-shell')), [browserPin.version], home);
});

test('the browser pin is the build the installed Remotion asks for, in the folder it looks in', () => {
  const load = createRequire(path.join(ROOT, 'engine/package.json'));
  const renderer = path.join(ROOT, 'engine/node_modules/@remotion/renderer');
  const {getExpectedVersion} = load(path.join(renderer, 'dist/browser/BrowserFetcher.js'));
  const {getChromeDownloadUrl} = load(path.join(renderer, 'dist/browser/get-chrome-download-url.js'));
  const wanted = {version: null, chromeMode: 'headless-shell', platform: 'win64'};
  assert.equal(lock.browser.remotion, load(path.join(renderer, 'package.json')).version);
  assert.equal(lock.browser.version, getExpectedVersion(wanted));
  assert.equal(lock.browser.url, getChromeDownloadUrl(wanted));
  assert.equal(lock.browser.exe, `chrome-headless-shell/${lock.browser.version}/win64/chrome-headless-shell-win64/chrome-headless-shell.exe`);
  assert.throws(() => validateLock({...lock, browser: {...lock.browser, version: '149.0.7790.0'}}), /browser\.exe must be under/);
});

for (const relative of ['node_modules', 'engine/node_modules/.remotion/chrome-headless-shell']) {
  test('browser setup refuses to write through a junction at ' + relative, async t => {
    const parent = await sandbox(t), root = path.join(parent, 'studio');
    await fs.mkdir(root);
    await fs.writeFile(path.join(parent, 'package.json'), '{}');
    const junction = path.join(root, relative), outside = path.join(parent, 'engine');
    await fs.mkdir(path.dirname(junction), {recursive: true});
    await fs.symlink(outside, junction, process.platform === 'win32' ? 'junction' : 'dir');
    try {
      const browser = offlineBrowser(root);
      await assert.rejects(browser.run(() => {}), {reason: 'path'});
      assert.deepEqual(await fs.readdir(outside), []);
    } finally { await fs.unlink(junction); }
  });
}

test('the browser download is retried three times before setup gives up', async t => {
  const root = await sandbox(t), waits = [];
  let calls = 0;
  const run = async () => { calls += 1; throw failWith('Error: getaddrinfo ENOTFOUND storage.googleapis.com'); };
  await assert.rejects(stepOf(root, 'browser', {run, sleep: async ms => { waits.push(ms); }, ...roomy}).run(() => {}), error => classifySetupError(error) === 'network');
  assert.equal(calls, 4);
  assert.deepEqual(waits, [...BROWSER_RETRY_DELAYS_MS]);
});

test('a browser that downloads but does not match its pin is a hash failure', async t => {
  const root = await sandbox(t);
  await assert.rejects(stepOf(root, 'browser', {run: async () => {}, sleep: async () => {}, ...roomy}).run(() => {}), error => error.reason === 'hash');
});

const fontBytes = Buffer.from('wOF2\nbinary\0data');
const font = {...lock.fonts[0], sha256: digest(fontBytes), bytes: fontBytes.length};
const fontStep = root => setupSteps(root, {fonts: [font]}).find(step => step.id === 'fonts');

for (const [kind, bad] of [['proxy page', '<html>blocked</html>'], ['short response', fontBytes.subarray(0, 5)], ['CRLF rewrite', 'wOF2\r\nbinary\0data']]) {
  test('a font replaced by a ' + kind + ' gets one fresh request and only verified bytes are installed', async t => {
    const root = await sandbox(t), requests = [];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      assert.equal(url, font.url);
      requests.push(new Headers(options.headers));
      return new Response(requests.length === 1 ? bad : fontBytes);
    });
    const fonts = fontStep(root);
    await fonts.run(() => {});
    assert.equal(await fonts.verify(), true);
    assert.equal(requests.length, 2);
    assert.equal(requests[1].has('range'), false);
    assert.equal(requests[1].get('cache-control'), 'no-cache');
    await fonts.run(() => {});
    assert.equal(requests.length, 2, 'a verified font is reused');
  });
}

test('a second bad font fails closed and an unavailable font is not retried', async t => {
  for (const [status, reason, expected] of [[200, 'hash', 2], [404, 'unavailable', 1]]) {
    const root = await sandbox(t);
    let requests = 0;
    const fetch = t.mock.method(globalThis, 'fetch', async () => { requests++; return new Response('bad', {status}); });
    await assert.rejects(fontStep(root).run(() => {}), {reason});
    assert.equal(requests, expected);
    assert.deepEqual(await fs.readdir(path.join(root, 'engine/public/fonts')), []);
    fetch.mock.restore();
  }
});

test('ffmpeg installs in-process with the lock pins after the space check', async t => {
  const root = await sandbox(t), seen = [];
  const installFfmpeg = async (pins, options) => { seen.push([pins, options.root]); };
  await stepOf(root, 'ffmpeg', {installFfmpeg, ...roomy}).run(() => {});
  assert.deepEqual(seen, [[lock.ffmpeg, root]]);
  await assert.rejects(stepOf(root, 'ffmpeg', {installFfmpeg, ...cramped}).run(() => {}), error => error.reason === 'disk-full');
  assert.equal(seen.length, 1);
});
