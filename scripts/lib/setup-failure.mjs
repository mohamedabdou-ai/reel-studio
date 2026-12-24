// Turns a stopped setup step's error into one word from a fixed list. The word drives the hint in the status line,
// the assistant's troubleshooting and the stop statistic; it never carries a path, a name or free text.
export const SETUP_FAILURE_REASONS = Object.freeze(['network', 'timeout', 'disk-full', 'file-locked', 'path', 'hash', 'unavailable', 'missing-runtime', 'extract', 'unknown']);

export const NETWORK_CODES = Object.freeze(['ECONNRESET', 'ECONNREFUSED', 'ECONNABORTED', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'EPIPE', 'ENETUNREACH', 'EHOSTUNREACH',
  'UND_ERR_SOCKET', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_CLOSED']);

const CODES = Object.freeze({
  ENOSPC: 'disk-full', EPERM: 'file-locked', EBUSY: 'file-locked', EACCES: 'file-locked', ENAMETOOLONG: 'path',
  ...Object.fromEntries(NETWORK_CODES.map(code => [code, 'network'])),
});

const MISSING_PYTHON = /\bPython was not found\b|\bspawn (?:python3?|py)(?:\.exe)? ENOENT\b|\bNo module named ['"]?pip\b/i;
const OLD_BROWSER_PATH = /package\.json.*فوق/i;
const errorText = error => [error?.message ?? error, error?.outputTail, error?.stderr].join('\n');

// Checked over the message and the captured child-process output; the first match wins.
const PATTERNS = [
  ['disk-full', /\bENOSPC\b|not enough space on the disk|no space left on device|\[(?:WinError 112|Errno 28)\]/i],
  ['missing-runtime', /Visual C\+\+ Redistributable|0xC0000135|\b3221225781\b|-1073741515\b|\b(?:VCRUNTIME|MSVCP)140(?:_\d+)?\.dll (?:was not found|is missing)/i],
  ['missing-runtime', MISSING_PYTHON],
  ['timeout', /did not finish within \d+ s|subprocess\.TimeoutExpired\b/i],
  ['file-locked', /\b(?:EPERM|EBUSY|EACCES)\b|operation not permitted|resource busy or locked|being used by another process/i],
  ['file-locked', /ENOTEMPTY: directory not empty, (?:rmdir|rename)\b|file was already in use|\[(?:WinError (?:5|32|33)|Errno 13)\]/i],
  ['path', OLD_BROWSER_PATH],
  ['path', /\bENAMETOOLONG\b|path too long|must be a regular project-local directory|\[(?:WinError 206|Errno 36)\]|filename or extension is too long/i],
  ['hash', /SHA-256|\bEINTEGRITY\b|SHA256 mismatch|integrity checksum failed|do not match the hashes from the requirements file|Whisper binary\/DLL hashes differ/i],
  ['network', new RegExp('\\b(?:' + NETWORK_CODES.join('|') + ')\\b', 'i')],
  ['network', /\b(?:EAI_FAIL|EPROTO|E5\d\d|ERR_SOCKET_TIMEOUT|ERR_STREAM_PREMATURE_CLOSE|ERR_(?:SSL|TLS)_[A-Z_]+|UND_ERR_[A-Z_]+|CERT_HAS_EXPIRED|(?:DEPTH_ZERO_)?SELF_SIGNED_CERT(?:_IN_CHAIN)?|UNABLE_TO_(?:VERIFY|GET)_[A-Z_]+)\b|socket hang up|fetch failed|getaddrinfo|network request/i],
  ['network', /\bE(?:CONNECTION|IDLE|RESPONSE|TRANSFER)TIMEOUT\b|invalid response (?:body )?while trying to fetch|invalid json response body at https?:/i],
  // pip can end with "No matching distribution" after failing to reach its index.
  ['network', /\b(?:ReadTimeoutError|ConnectTimeoutError|ProxyError|CERTIFICATE_VERIFY_FAILED|IncompleteRead)\b|read timed out|max retries exceeded with url|failed to establish a new connection/i],
  ['extract', /\b(?:TAR_BAD_ARCHIVE|Z_DATA_ERROR|BadZipFile)\b|end of central directory record could not be found|no whisper-cli\.exe found in the installed archive/i],
  ['extract', /\b7zr(?:\.exe)?\b.*(?:failed|exited)|Unexpected FFmpeg version|Missing required filter/i],
  // Installer messages may arrive without their reason through a child process.
  ['extract', /\b7zr could not unpack\b|\bThe unpacked ffmpeg\.exe did not run\b|\bff(?:mpeg|probe)\.exe is missing from ffmpeg-[^\r\n]+-full_build\.7z\b/i],
  ['unavailable', /\bHTTP 4\d\d\b|\bE4\d\d\b|\bETARGET\b|no matching (?:version|distribution) found for|could not find a version that satisfies the requirement/i],
];

const codeOf = error => [error?.code, error?.cause?.code, error?.cause?.cause?.code].find(code => typeof code === 'string');

export function classifySetupError(error) {
  if (SETUP_FAILURE_REASONS.includes(error?.reason)) return error.reason;
  const code = codeOf(error);
  if (code === 'ETIMEDOUT' && /^spawn(?:Sync)?\b/.test(error?.syscall)) return 'timeout';
  if (code && Object.hasOwn(CODES, code)) return CODES[code];
  const text = [code, errorText(error)].join('\n');
  for (const [reason, pattern] of PATTERNS) if (pattern.test(text)) return reason;
  return 'unknown';
}

export const REASON_HINTS = Object.freeze({
  network: 'النت قطع أو بطيء أثناء التنزيل. اللي اتنزّل محفوظ، شغّل setup تاني وهيكمّل من مكانه.',
  timeout: 'الخطوة أخدت وقت أطول من المسموح. شغّل setup تاني وهيكمّل من مكانه.',
  'disk-full': 'المساحة خلصت على القرص. فضّي مساحة وشغّل setup تاني.',
  'file-locked': 'تعذّر تعديل ملف. احفظ شغلك وأغلق محرّر الاستوديو وأي برنامج يستخدم ملفاته. انتظر انتهاء فحص الحماية ومزامنة OneDrive، ثم شغّل setup من جديد.',
  path: 'مسار فولدر الاستوديو طويل أو فيه مشكلة. انقله لمكان قصير زي D:\\ReelStudio وشغّل setup تاني.',
  hash: 'الملف اللي نزل مش مطابق للنسخة المعتمدة (ممكن بروكسي أو برنامج حماية غيّره). شغّل setup تاني، ولو اتكرر ابعت رسالة الخطأ.',
  unavailable: 'الملف مش متاح عند مصدره دلوقتي. جرّب بعد شوية، ولو فضل كده ابعت رسالة الخطأ.',
  'missing-runtime': 'غالبًا تحتاج مكتبة Microsoft Visual C++ (x64). نزّلها من https://aka.ms/vs/17/release/vc_redist.x64.exe واختر التثبيت أو الإصلاح، ثم شغّل setup من جديد.',
  extract: 'فك الملف فشل. شغّل setup تاني، ولو اتكرر ابعت رسالة الخطأ.',
});

// Save the specific hint before discarding the child output. The reason vocabulary stays unchanged.
export function setupErrorHint(error, reason) {
  if (typeof error?.hint === 'string' && error.hint) return error.hint;
  if (reason === 'missing-runtime' && MISSING_PYTHON.test(errorText(error))) return 'تأكّد إن Python وpip متاحين للخطوة دي، ثم شغّل setup من جديد.';
  return null;
}

export function setupFailureHint(state) {
  if (state?.step === 'browser' && OLD_BROWSER_PATH.test(state.hint || state.error)) return 'شغّل setup من جديد في نفس المجلد. الاستوديو هيجهّز المتصفح داخله.';
  if (typeof state?.hint === 'string' && state.hint) return state.hint;
  if (Object.hasOwn(REASON_HINTS, state?.reason)) return REASON_HINTS[state.reason];
  return `${state?.error}. شغّل setup تاني وهيكمّل من مكانه.`;
}
