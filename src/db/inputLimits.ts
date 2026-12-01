export const META_INPUT_LIMIT = 2 * 1024 * 1024;
export const BACKUP_INPUT_LIMIT = 25 * 1024 * 1024;

function assertByteLimit(size: number, limit: number) {
  if (size > limit) throw new Error(`Dữ liệu vượt giới hạn ${limit / (1024 * 1024)} MiB.`);
}

export function assertTextLimit(text: string, limit: number) {
  assertByteLimit(text.length, limit);
  assertByteLimit(new TextEncoder().encode(text).byteLength, limit);
}

export function readInputFile(file: Blob, limit: number): Promise<string> {
  assertByteLimit(file.size, limit);
  return file.text();
}

// Keep the allowed external origin in sync with connect-src in public/_headers.
export function allowedMetaFeed(input: string, origin: string): URL {
  let url: URL;
  const invalid = () => new Error('Chỉ hỗ trợ URL HTTPS cùng website hoặc từ raw.githubusercontent.com.');
  try {
    url = new URL(input.trim());
  } catch {
    throw invalid();
  }
  if (
    url.protocol !== 'https:' || url.username || url.password ||
    (url.origin !== origin && url.origin !== 'https://raw.githubusercontent.com')
  ) {
    throw invalid();
  }
  return url;
}

export async function fetchMetaText(url: URL) {
  const response = await fetch(url, {
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  if (!response.body) throw new Error('Feed Meta không có nội dung.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    assertByteLimit(Number(response.headers.get('content-length')), META_INPUT_LIMIT);
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      assertByteLimit(bytes, META_INPUT_LIMIT);
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    // Also stop transmission when a response has no length or exceeds its declared length.
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
