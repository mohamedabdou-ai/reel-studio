// Checks that every file pinned in versions.lock.json is still served with its pinned size, without downloading it.
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export function pinnedDownloads(value, name = '') {
  if (!value || typeof value !== 'object') return [];
  const own = typeof value.url === 'string' ? [{name, url: value.url, bytes: value.bytes ?? null}] : [];
  return own.concat(Object.entries(value).flatMap(([key, child]) => {
    const label = Array.isArray(value) ? child?.id ?? child?.file ?? key : key;
    return pinnedDownloads(child, name ? `${name}.${label}` : label);
  }));
}

async function problemOf({url, bytes}, {fetch: fetchImpl, timeoutMs}) {
  const response = await fetchImpl(url, {headers: {range: 'bytes=0-0'}, signal: AbortSignal.timeout(timeoutMs)});
  await response.body?.cancel().catch(() => {});
  if (!response.ok) return `HTTP ${response.status}`;
  const size = response.status === 206 ? response.headers.get('content-range')?.split('/')[1] : response.headers.get('content-length');
  return bytes !== null && Number(size) !== bytes ? `${size} bytes, expected ${bytes}` : null;
}

export async function checkDownloads(pins, {fetch: fetchImpl = globalThis.fetch, tries = 3, delayMs = 5000, timeoutMs = 30_000, parallel = 8, sleep = wait} = {}) {
  const queue = [...pins], broken = [];
  const worker = async () => {
    for (let pin = queue.shift(); pin; pin = queue.shift()) {
      let problem = null;
      for (let attempt = 1; attempt <= tries; attempt += 1) {
        problem = await problemOf(pin, {fetch: fetchImpl, timeoutMs}).catch(error => error.cause?.code ?? error.message);
        if (!problem) break;
        if (attempt < tries) await sleep(delayMs);
      }
      if (problem) broken.push({...pin, problem});
    }
  };
  await Promise.all(Array.from({length: parallel}, worker));
  return broken;
}
