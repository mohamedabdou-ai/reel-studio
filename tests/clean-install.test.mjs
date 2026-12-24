import test from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {ROOT} from '../scripts/lib/project-paths.mjs';

const magazineTests=['arabic-type-look','compose-adapters','compose-layout','compose-render','compose-schema','lane-e0-engine-prep','magazine-arabic-type-design','magazine-concepts-more','magazine-concepts-own','magazine-concepts-parts','magazine-concepts','magazine-coverage','magazine-creator-cta-design','magazine-design-ssr','magazine-kinetic-hook-design','magazine-kinetic-text-design','magazine-message-board-design','magazine-numerals','magazine-screen-focus-design','magazine-screen-recording-design','magazine-system-parity','magazine-task20-fixes','magazine-task21-fixes','magazine-task21-fixes2','magazine-task21-fixes3','magazine-task21-fixes4','style-system-rules','safe-surfaces'].map(name=>`tests/${name}.test.mjs`);

test('both editor CI lists include every magazine-system test exactly once',async()=>{
 const workflow=await fs.readFile(path.join(ROOT,'.github/workflows/publication-check.yml'),'utf8');
 const verify=await fs.readFile(path.join(ROOT,'scripts/verify-clean-install.mjs'),'utf8');
 const commands=[workflow.match(/run: node --test --test-concurrency=1 ([^\r\n]+)/)[1],verify.slice(verify.indexOf("await run('editor-tests'"),verify.indexOf("await run('doctor-quick'"))];
 for(const file of magazineTests){
  await fs.access(path.join(ROOT,file));
  for(const command of commands)assert.equal(command.split(file).length-1,1,`${file} must occur once in each editor test list`);
 }
});

test('both editor CI lists include every scene-library test on disk exactly once',async()=>{
 const files=(await fs.readdir(path.join(ROOT,'tests'))).filter(name=>/^scene-library-.+\.test\.mjs$/.test(name)).map(name=>`tests/${name}`);
 const workflow=await fs.readFile(path.join(ROOT,'.github/workflows/publication-check.yml'),'utf8');
 const verify=await fs.readFile(path.join(ROOT,'scripts/verify-clean-install.mjs'),'utf8');
 const commands=[workflow.match(/run: node --test --test-concurrency=1 ([^\r\n]+)/)[1],verify.slice(verify.indexOf("await run('editor-tests'"),verify.indexOf("await run('doctor-quick'"))];
 assert.ok(files.length>=3,'the scene-library tests are on disk');
 for(const file of files)for(const command of commands)assert.equal(command.split(file).length-1,1,`${file} must occur once in each editor test list`);
});

async function fixture(t) {
  const parent = path.join(ROOT, 'state', 'tmp', 'clean-install-tests');
  await fs.mkdir(parent, {recursive: true});
  const root = await fs.mkdtemp(path.join(parent, 'case-'));
  t.after(async () => { assert.equal(path.dirname(root), parent); await fs.rm(root, {recursive: true, force: true}); });
  return root;
}

test('a fresh installation refuses inherited NODE_PATH packages', async t => {
  const root = await fixture(t);
  await assert.rejects(async () => {
    const {assertFreshTarget} = await import('../scripts/lib/clean-install.mjs');
    await assertFreshTarget(path.join(root, 'target'), {nodePath: '/shared/node_modules'});
  }, /NODE_PATH/);
});

test('a fresh installation allows an ancestor package.json without writing to the parent', async t => {
  const root = await fixture(t);
  await fs.writeFile(path.join(root, 'package.json'), '{}');
  const {assertFreshTarget} = await import('../scripts/lib/clean-install.mjs');
  await assertFreshTarget(path.join(root, 'target'), {nodePath: ''});
  assert.deepEqual(await fs.readdir(root), ['package.json']);
});

test('a fresh installation preserves an existing destination instead of clearing it', async t => {
  const root = await fixture(t);
  const target = path.join(root, 'target');
  await fs.mkdir(target);
  await fs.writeFile(path.join(target, 'kept.txt'), 'keep this');
  const {assertFreshTarget} = await import('../scripts/lib/clean-install.mjs');
  await assert.rejects(assertFreshTarget(target, {nodePath: ''}), /already exists/);
  assert.equal(await fs.readFile(path.join(target, 'kept.txt'), 'utf8'), 'keep this');
});

test('a candidate snapshot refuses dependency folders and private project data', async t => {
  const root = await fixture(t);
  const {snapshotWorktree} = await import('../scripts/lib/clean-install.mjs');
  for (const file of ['engine/node_modules/extra/index.js', 'state/setup.json', 'PROFILE.json', 'Raw/private.mp4', '../escape.txt', 'engine/../Raw/private.mp4', 'Raw\\private.mp4']) {
    await assert.rejects(snapshotWorktree(path.join(root, 'source'), path.join(root, 'target'), [file]), /snapshot|outside/);
  }
});

test('a candidate snapshot copies exact public bytes without installed artifacts', async t => {
  const root = await fixture(t), source = path.join(root, 'source'), target = path.join(root, 'target');
  await fs.mkdir(path.join(source, 'engine'), {recursive: true});
  await fs.mkdir(path.join(source, 'scripts'));
  await fs.writeFile(path.join(source, 'engine', 'package.json'), '{"name":"example"}\n');
  await fs.writeFile(path.join(source, 'scripts', 'example.mjs'), 'export const value = 7;\n');
  const {snapshotWorktree, verifySnapshot} = await import('../scripts/lib/clean-install.mjs');
  const manifest = await snapshotWorktree(source, target, ['engine/package.json', 'scripts/example.mjs']);
  assert.equal(await fs.readFile(path.join(target, 'scripts', 'example.mjs'), 'utf8'), 'export const value = 7;\n');
  assert.equal(manifest.length, 2);
  assert.equal(await fs.stat(path.join(target, 'engine', 'node_modules')).catch(() => null), null);
  await verifySnapshot(source, target, manifest);
  await fs.writeFile(path.join(source, 'scripts', 'example.mjs'), 'export const value = 8;\n');
  await assert.rejects(verifySnapshot(source, target, manifest), /changed/);
});
