// GSAP inside Remotion: the shared timeline scenes import, checked in the installed render browser and through the project-scene and editor builds.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, promises as fs} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import '../scripts/lib/project-tmp.mjs';
import {ROOT} from '../scripts/lib/job-paths.mjs';
import {pinnedBrowserExe} from '../scripts/lib/studio-lock.mjs';
import {loadProjectScenePack, projectSceneBuild} from '../scripts/lib/project-scenes.mjs';
import {normalizeGraphicsSpec} from '../scripts/lib/graphics-project.mjs';
import {buildReviewApp} from '../scripts/lib/review-editor-build.mjs';

const engineRequire = createRequire(new URL('../engine/package.json', import.meta.url));
const REMOTION = path.join(ROOT, 'engine/node_modules/remotion/dist/esm/index.mjs').replaceAll('\\', '/');
const browserExecutable = path.join(ROOT, '.remotion', pinnedBrowserExe(ROOT));
const needsBrowser = {skip: existsSync(browserExecutable) ? false : 'Installed local Chromium is absent; never download for a test.'};

// A list that rises in, then grows a bar. Its values are a new object on every frame, exactly as ProjectScene hands them over.
const LIST = `
  import React from 'react';
  import {createRoot} from 'react-dom/client';
  import {flushSync} from 'react-dom';
  import {useGsapTimeline} from './engine/src/core/gsap-timeline';
  let builds = 0;
  const List = ({values}) => {
    const scope = useGsapTimeline(({timeline, selector}) => {
      builds += 1;
      timeline
        .from(selector('[data-row]'), {y: 80, opacity: 0, duration: 0.6, stagger: 0.1, ease: 'power3.out'})
        .to(selector('[data-bar]'), {width: 300, rotation: 8, duration: 0.5, ease: 'none'}, 0.4);
    }, {dependencies: [values]});
    return <div ref={scope}>{values.rows.map((row) => <div data-row key={row}>{row}</div>)}<div data-bar style={{width: 10}} /></div>;
  };
  window.visit = (steps) => {
    const host = document.body.appendChild(document.createElement('div')), root = createRoot(host);
    builds = 0;
    const pictures = steps.map(({frame, rows}) => {
      window.frame = frame;
      flushSync(() => root.render(<List values={{rows: [...rows]}} />));
      return [...host.querySelectorAll('[data-row],[data-bar]')].map((element) => {
        const {opacity, transform, width} = getComputedStyle(element);
        return {opacity, transform, width: element.dataset.bar === undefined ? null : width, inline: element.style.transform};
      });
    });
    root.unmount();
    host.remove();
    return {pictures, builds};
  };
`;

let browser, page;
async function visit(steps) {
  if (!page) {
    const {outputFiles: [bundle]} = await engineRequire('esbuild').build({
      stdin: {contents: LIST, resolveDir: ROOT, loader: 'tsx'}, nodePaths: [path.join(ROOT, 'engine/node_modules')], jsx: 'automatic',
      bundle: true, write: false, platform: 'browser', format: 'iife', logLevel: 'silent',
      plugins: [{name: 'composition-clock', setup(build) {
        build.onResolve({filter: /^remotion$/}, () => ({path: 'clock', namespace: 'clock'}));
        build.onLoad({filter: /.*/, namespace: 'clock'}, () => ({loader: 'js', resolveDir: ROOT, contents: `
          export * from ${JSON.stringify(REMOTION)};
          export const useCurrentFrame = () => window.frame;
          export const useVideoConfig = () => ({width: 1080, height: 1920, fps: 30, durationInFrames: 120});
        `}));
      }}],
    });
    browser = await engineRequire('@remotion/renderer').openBrowser('chrome', {browserExecutable, logLevel: 'error'});
    page = await browser.newPage({context: () => null, logLevel: 'error', indent: false, pageIndex: 0, onBrowserLog: null, onLog: () => {}});
    await page.evaluate((code) => { new Function(code)(); }, bundle.text);
  }
  return page.evaluate((list) => window.visit(list), steps);
}
test.after(async () => { await browser?.close({silent: true}); });

const at = (frames, rows = ['one', 'two']) => frames.map((frame) => ({frame, rows}));
const seen = (picture) => picture.map(({opacity, transform, width}) => ({opacity, transform, width}));

test('a frame draws the same picture whether the playhead arrives forwards, backwards or directly', needsBrowser, async () => {
  const frames = [45, 6, 30, 90, 12, 21, 0];
  const {pictures} = await visit(at(frames));
  for (const [index, frame] of frames.entries()) {
    const direct = await visit(at([frame]));
    assert.deepEqual(seen(pictures[index]), seen(direct.pictures[0]), `frame ${frame}`);
  }
  const bar = (frame) => pictures[frames.indexOf(frame)].at(-1).width;
  assert.deepEqual([bar(12), bar(21), bar(45)], ['10px', '184px', '300px'], 'the bar grows from 0.4 s to 0.9 s at 30 fps');
});

test('an element stays two-dimensional while it travels', needsBrowser, async () => {
  const {pictures: [[row]]} = await visit(at([6]));
  assert.match(row.inline, /^translate\(/, 'the row is still travelling at this frame');
});

test('equal values keep one timeline from frame to frame', needsBrowser, async () => {
  assert.equal((await visit(at([0, 6, 12, 18, 24]))).builds, 1);
});

test('a changed value rebuilds the timeline, so a row added in the editor moves with the others', needsBrowser, async () => {
  const {pictures: [, after, later], builds} = await visit([...at([6]), ...at([6, 30], ['one', 'two', 'three'])]);
  const [direct] = (await visit(at([6], ['one', 'two', 'three']))).pictures;
  assert.equal(builds, 2);
  assert.deepEqual([after[2].opacity, later[2].opacity], ['0', '1'], 'the added row waits for its own entrance, then arrives');
  assert.deepEqual(seen(after), seen(direct));
});

/** A one-scene project in its own folder, removed after the test. */
async function projectWith(t, code, files = {}) {
  const id = `gsap-case-${Math.random().toString(16).slice(2)}`, dir = path.join(ROOT, 'Projects', id);
  t.after(async () => { assert.equal(path.dirname(dir), path.join(ROOT, 'Projects')); await fs.rm(dir, {recursive: true, force: true}); });
  await fs.mkdir(dir, {recursive: true});
  await fs.writeFile(path.join(dir, 'scene-pack.json'), JSON.stringify({version: 1, scenes: [
    {id: 'rise', label: 'Rise', entry: 'scenes/Rise.tsx', fields: [{key: 'title', type: 'string', required: true, max: 40}]}]}));
  for (const [file, text] of Object.entries({'scenes/Rise.tsx': code, ...files})) {
    await fs.mkdir(path.dirname(path.join(dir, file)), {recursive: true});
    await fs.writeFile(path.join(dir, file), text);
  }
  return normalizeGraphicsSpec({version: 1, id, fps: 30, reviewedBy: 'Synthetic fixture author', projectScenes: await loadProjectScenePack(`Projects/${id}/scene-pack.json`, {id}),
    scenes: [{id: 'rise', family: 'project-scene', layout: 'takeover', motion: 'quiet', fromFrame: 0, durationInFrames: 60, data: {component: 'rise', values: {title: 'Rise'}}}]});
}

test('a project scene imports the shared timeline, and the editor keeps the GSAP licence notice', async (t) => {
  const edit = await projectWith(t, `import React from 'react';
    import {useGsapTimeline} from '@reel-studio/core/gsap-timeline';
    export default function Rise({values}) {
      const scope = useGsapTimeline(({timeline, selector}) => { timeline.from(selector('[data-title]'), {y: 60, duration: 0.5}); }, {dependencies: [values]});
      return <div ref={scope}><h1 data-title>{values.title}</h1></div>;
    }`);
  const scene = await projectSceneBuild(edit);
  assert.ok(scene.files.some((file) => file.path.endsWith('engine/src/core/gsap-timeline.ts')), 'the shared timeline is part of the scene identity');
  const app = (await buildReviewApp({edit})).files.get('/app.js').contents.toString('utf8');
  assert.ok(app.includes('Subject to the terms at https://gsap.com/standard-license'), 'the notice GSAP ships with stays in the editor app');
});

test('a project scene cannot run GSAP on the clock: every direct import is refused and names the shared timeline', async (t) => {
  const refused = [
    'import gsap from "gsap"; gsap.to("h1", {x: 90});',
    'import {CustomEase} from "gsap/CustomEase"; CustomEase.create("snap", "0,0,1,1");',
    'import {useGsapTimeline} from "@remotion/gsap"; export const motion = useGsapTimeline;',
    'export {gsap} from "gsap";',
    'const {gsap} = require("gsap");',
    'import("gsap");',
    'import {gsap} from "../../../engine/node_modules/gsap/index.js"; gsap.to("h1", {x: 90});',
    'import {gsap} from "GSAP"; gsap.to("h1", {x: 90});', // Windows finds the same folder whatever the case
  ];
  for (const line of refused) {
    const edit = await projectWith(t, `${line}\nexport default function Rise() { return null; }`);
    await assert.rejects(projectSceneBuild(edit), /Rise\.tsx[\s\S]*@reel-studio\/core\/gsap-timeline/, line);
  }
});

test('a project that installs its own GSAP is refused too', async (t) => {
  const edit = await projectWith(t, 'import {gsap} from "gsap"; gsap.to("h1", {x: 90});\nexport default function Rise() { return null; }', {
    'node_modules/gsap/package.json': JSON.stringify({name: 'gsap', version: '3.15.1', main: 'index.js'}),
    'node_modules/gsap/index.js': 'export const gsap = {to() {}};',
  });
  await assert.rejects(projectSceneBuild(edit), /Rise\.tsx[\s\S]*@reel-studio\/core\/gsap-timeline/);
});

test('a GSAP file copied into a project is refused by the licence notice it carries, whatever its name', async (t) => {
  const copy = '/*!\n * GSAP 3.15.1\n * Subject to the terms at https://gsap.com/standard-license.\n */\nexport const gsap = {to() {}};';
  for (const file of ['scenes/vendor/motion.min.js', 'node_modules/gsap-trial/index.js']) {
    const edit = await projectWith(t, `import {gsap} from "../${file}"; gsap.to("h1", {x: 90});\nexport default function Rise() { return null; }`, {[file]: copy});
    await assert.rejects(projectSceneBuild(edit), (error) => error.message.includes('@reel-studio/core/gsap-timeline') && error.message.includes(file), file);
  }
});
