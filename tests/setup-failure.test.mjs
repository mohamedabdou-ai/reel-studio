import test from 'node:test';
import assert from 'node:assert/strict';
import {SETUP_FAILURE_REASONS, classifySetupError, setupFailureHint, REASON_HINTS} from '../scripts/lib/setup-failure.mjs';

const withCode = (code, message = `${code}: something`) => Object.assign(new Error(message), {code});
const fetchFailed = code => Object.assign(new TypeError('fetch failed'), {cause: Object.assign(new Error('socket'), {code})});
const child = (message, outputTail) => Object.assign(new Error(message), {outputTail});

test('the reason list is fixed and every reason except unknown has a hint', () => {
  assert.deepEqual(SETUP_FAILURE_REASONS, ['network', 'timeout', 'disk-full', 'file-locked', 'path', 'hash', 'unavailable', 'missing-runtime', 'extract', 'unknown']);
  for (const reason of SETUP_FAILURE_REASONS.filter(reason => reason !== 'unknown')) assert.ok(REASON_HINTS[reason], reason);
});

test('real setup errors map to their reason', () => {
  const cases = [
    [Object.assign(new Error('x'), {reason: 'hash'}), 'hash'],
    [Object.assign(new Error('x'), {reason: 'not-a-reason', code: 'ENOSPC'}), 'disk-full'],
    [withCode('ENOSPC'), 'disk-full'],
    [withCode('EPERM'), 'file-locked'],
    [withCode('EBUSY'), 'file-locked'],
    [withCode('ENAMETOOLONG'), 'path'],
    [fetchFailed('ECONNRESET'), 'network'],
    [fetchFailed('UND_ERR_SOCKET'), 'network'],
    [child('npm-cli.js exited with code 1', 'npm error code EPERM\nnpm error syscall rename\nnpm error errno -4048'), 'file-locked'],
    [child('npm-cli.js exited with code 1', 'npm error code ENOSPC\nnpm error syscall write'), 'disk-full'],
    [child('npm-cli.js exited with code 1', 'npm error code ETIMEDOUT\nnpm error network request to https://registry.npmjs.org/x failed'), 'network'],
    [child('npm-cli.js exited with code 1', 'npm error code E404\nnpm error 404 Not Found'), 'unavailable'],
    [child('npm-cli.js exited with code 1', 'npm error code SELF_SIGNED_CERT_IN_CHAIN'), 'network'],
    [child('npm-cli.js exited with code 1', 'npm error code UNABLE_TO_VERIFY_LEAF_SIGNATURE'), 'network'],
    [child('npm-cli.js exited with code 1', 'npm error code CERT_HAS_EXPIRED'), 'network'],
    [child('npm-cli.js exited with code 1', 'npm error code E503\nnpm error 503 Service Unavailable'), 'network'],
    [child('npm-cli.js exited with code 1', 'npm error code ERR_STREAM_PREMATURE_CLOSE'), 'network'],
    [child('npm-cli.js exited with code 1', 'npm error code EINTEGRITY\nnpm error sha512-x integrity checksum failed'), 'hash'],
    [child('node exited with code 1', 'Error: getaddrinfo ENOTFOUND storage.googleapis.com'), 'network'],
    [new Error('whisper-cli.exe could not start because a required DLL is missing, most likely the Microsoft Visual C++ Redistributable (x64).'), 'missing-runtime'],
    [new Error('npm-cli.js did not finish within 3600 s and was stopped'), 'timeout'],
    [new Error('engine/node_modules must be a regular project-local directory, without junctions or symlinks.'), 'path'],
    [new Error('The render browser does not match its pinned SHA-256 (158.0.8127.2-remotion-v3); it was removed.'), 'hash'],
    [new Error('There is not enough space on the disk.'), 'disk-full'],
    [new Error('فيه package.json في D:\\ فوق فولدر الاستوديو، فالرندر هيدوّر على المتصفح برّه الفولدر.'), 'path'],
    [new Error('Download failed (HTTP 422)'), 'unavailable'],
    [new Error('7zr could not unpack ffmpeg-8.1.2-full_build.7z: ERROR: Data Error : ffmpeg.exe'), 'extract'],
    [new Error('The unpacked ffmpeg.exe did not run: Command failed'), 'extract'],
    [new Error('ffmpeg.exe is missing from ffmpeg-8.1.2-full_build.7z'), 'extract'],
    [new Error('ffprobe.exe is missing from ffmpeg-8.1.2-full_build.7z'), 'extract'],
    [child('install-ffmpeg.mjs exited with code 1', 'The unpacked ffmpeg.exe did not run: Command failed'), 'extract'],
    [new Error('worker did not run'), 'unknown'],
    [new Error('model.bin is missing from models.zip'), 'unknown'],
    [new Error('ffprobe.exe is missing from runtime.zip'), 'unknown'],
    [new Error('Missing required file: config.json'), 'unknown'],
    [new Error('7zr.exe exited with code 2'), 'extract'],
    [new Error('Unexpected FFmpeg version'), 'extract'],
    [new Error('Missing required filter: loudnorm'), 'extract'],
    [withCode('EEXIST', "EEXIST: file already exists, mkdir 'D:\\x\\Raw'"), 'unknown'],
    [withCode('constructor'), 'unknown'],
    [withCode('toString'), 'unknown'],
    [null, 'unknown'],
  ];
  for (const [error, reason] of cases) assert.equal(classifySetupError(error), reason, String(error?.message ?? error));
});

test('npm child output distinguishes transport, cleanup, unavailable versions and broken archives', () => {
  const cases = [
    ['network', 'npm error code ECONNABORTED', 'npm error code ENETUNREACH', 'npm error code EHOSTUNREACH', 'npm error code EPIPE',
      'npm error code ECONNECTIONTIMEOUT', 'npm error code EIDLETIMEOUT', 'npm error code ERESPONSETIMEOUT', 'npm error code ETRANSFERTIMEOUT',
      'npm error code ERR_TLS_CERT_ALTNAME_INVALID', 'npm error Invalid response body while trying to fetch https://registry.npmjs.org/x',
      'npm error invalid json response body at https://registry.npmjs.org/x reason: Unexpected token <'],
    ['file-locked', 'npm error ENOTEMPTY: directory not empty, rmdir C:\\studio\\engine\\node_modules\\react',
      "npm error It's possible that the file was already in use (by a text editor or antivirus), or that you lack permissions to access it."],
    ['unavailable', 'npm error code ETARGET', 'npm error notarget No matching version found for x@1.0.0.'],
    ['extract', 'npm error TAR_BAD_ARCHIVE: Unrecognized archive format', 'npm error code Z_DATA_ERROR\nnpm error zlib: incorrect header check'],
    ['hash', 'npm error sha512-aaaa integrity checksum failed when using sha512'],
    ['unknown', 'npm error code ERESOLVE\nnpm error unable to resolve dependency tree',
      'npm error code EUSAGE\nnpm error npm ci can only install packages when your package.json and package-lock.json are in sync.',
      'npm error Exit handler never called!', 'npm error code ENOENT', 'npm error code ENOTEMPTY'],
  ];
  for (const [reason, ...messages] of cases) {
    const wrong = messages.filter(text => classifySetupError(child('npm-cli.js exited with code 1', text)) !== reason);
    assert.deepEqual(wrong, [], reason);
  }
});

test('pip, Windows and whisper.cpp errors keep a specific reason even in a child process', () => {
  const cases = [
    ['network', 'pip._vendor.urllib3.exceptions.ReadTimeoutError: HTTPSConnectionPool: Read timed out.',
      'Max retries exceeded with url: /simple/x/', 'Failed to establish a new connection: [Errno 11001]',
      'Connection broken: IncompleteRead(500 bytes read, 120 more expected)', 'ProxyError: Cannot connect to proxy.',
      'SSLError: [SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed\nERROR: No matching distribution found for x'],
    ['unavailable', 'ERROR: Could not find a version that satisfies the requirement torch==2.8.0',
      'ERROR: No matching distribution found for torch==2.8.0'],
    ['hash', 'ERROR: THESE PACKAGES DO NOT MATCH THE HASHES FROM THE REQUIREMENTS FILE.',
      'Whisper binary/DLL hashes differ from the installation manifest or saved runtime. Reinstall or inspect before execution.',
      'SHA256 mismatch for medium.bin: expected 01, received 02.'],
    ['extract', 'zipfile.BadZipFile: File is not a zip file', 'End of Central Directory record could not be found.',
      'No whisper-cli.exe found in the installed archive.'],
    ['disk-full', 'OSError: [WinError 112]', 'OSError: [Errno 28]'],
    ['file-locked', 'PermissionError: [WinError 5] Access is denied', 'PermissionError: [WinError 32]', 'PermissionError: [Errno 13] Permission denied'],
    ['path', 'OSError: [WinError 206] The filename or extension is too long', 'OSError: [Errno 36] File name too long'],
    ['timeout', 'subprocess.TimeoutExpired: Command timed out after 30 seconds'],
    ['missing-runtime', 'whisper-cli.exe exited with code -1073741515', 'VCRUNTIME140_1.dll was not found', 'MSVCP140.dll is missing'],
    ['unknown', 'subprocess-exited-with-error', 'error: metadata-generation-failed', 'whisper --help failed: unexpected option',
      'Loaded MSVCP140.dll', 'Could not create the dedicated Python runtime.', 'ModuleNotFoundError: No module named torch'],
  ];
  for (const [reason, ...messages] of cases) {
    const wrong = messages.filter(text => classifySetupError(child('installer exited with code 1', text)) !== reason);
    assert.deepEqual(wrong, [], reason);
  }
});

test('locked files and a likely missing Visual C++ runtime give safe recovery steps', () => {
  const locked = setupFailureHint({reason: 'file-locked'});
  assert.match(locked, /أغلق|اقفل/);
  assert.match(locked, /محرّر|محرر/);
  assert.doesNotMatch(locked, /استثني/);
  const runtime = setupFailureHint({reason: 'missing-runtime'});
  assert.match(runtime, /https:\/\/aka\.ms\/vs\/17\/release\/vc_redist\.x64\.exe/);
  assert.match(runtime, /إصلاح/);
});

test('the status hint prefers a ready line, then the reason hint, then the old line', () => {
  assert.equal(setupFailureHint({reason: 'disk-full', hint: 'سطر جاهز', error: 'x'}), 'سطر جاهز');
  assert.equal(setupFailureHint({reason: 'network', error: 'x'}), REASON_HINTS.network);
  assert.equal(setupFailureHint({reason: 'constructor', error: 'x'}), 'x. شغّل setup تاني وهيكمّل من مكانه.');
  const old = 'install-ffmpeg.mjs exited with code 1. شغّل setup تاني وهيكمّل من مكانه.';
  assert.equal(setupFailureHint({reason: 'unknown', error: 'install-ffmpeg.mjs exited with code 1'}), old);
  assert.equal(setupFailureHint({error: 'install-ffmpeg.mjs exited with code 1'}), old, 'a state saved by an older studio keeps its line');
});
