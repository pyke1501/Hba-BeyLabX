import { afterEach, describe, expect, it, vi } from 'vitest';
import { allowedMetaFeed, fetchMetaText, META_INPUT_LIMIT, readInputFile } from './inputLimits';
import { parseImportJson, parseQuickMetaText, validateMetaSnapshotJson } from './storage';

const origin = 'https://example.com';
const rawFeed = 'https://raw.githubusercontent.com/owner/repo/main/meta.json';

afterEach(() => vi.unstubAllGlobals());

describe('Giới hạn dữ liệu nhập', () => {
  it('cho phép đúng origin HTTPS và từ chối URL chứa thông tin đăng nhập', () => {
    expect(allowedMetaFeed(rawFeed, origin).href).toBe(rawFeed);
    expect(allowedMetaFeed(origin + '/meta.json', origin).origin).toBe(origin);
    for (const url of ['data:,{}', 'http://example.com/meta.json', 'https://example.com.evil.test',
      'https://user@example.com/meta.json', 'https://raw.githubusercontent.com:444/meta.json']) {
      expect(() => allowedMetaFeed(url, origin)).toThrow(/HTTPS/);
    }
  });

  it('kiểm tra số byte trước khi đọc file hoặc phân tích dữ liệu', async () => {
    const file = new Blob(['Việt']);
    expect(() => readInputFile(file, 4)).toThrow(/vượt giới hạn/);
    await expect(readInputFile(file, file.size)).resolves.toBe('Việt');
    const oversizedMeta = 'ế'.repeat(META_INPUT_LIMIT / 2);
    expect(() => validateMetaSnapshotJson(oversizedMeta)).toThrow(/2 MiB/);
    expect(() => parseQuickMetaText(oversizedMeta)).toThrow(/2 MiB/);
    expect(() => parseImportJson('ế'.repeat(10 * 1024 * 1024))).toThrow(/25 MiB/);
  });

  it('chặn redirect và thông tin đăng nhập, đọc đúng ký tự UTF-8 qua hai chunk', async () => {
    const bytes = new TextEncoder().encode('ế');
    const response = new Response(new ReadableStream({
      start(stream) {
        stream.enqueue(bytes.slice(0, 1));
        stream.enqueue(bytes.slice(1));
        stream.close();
      },
    }));
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchMetaText(new URL(rawFeed))).resolves.toBe('ế');
    expect(fetchMock).toHaveBeenCalledWith(new URL(rawFeed), expect.objectContaining({
      credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: expect.any(AbortSignal),
    }));
  });

  it('ngừng tải feed quá lớn kể cả khi không có Content-Length', async () => {
    const cancel = vi.fn();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new ReadableStream({
      start(stream) { stream.enqueue(new Uint8Array(META_INPUT_LIMIT + 1)); },
      cancel,
    }))));
    await expect(fetchMetaText(new URL(rawFeed))).rejects.toThrow(/2 MiB/);
    expect(cancel).toHaveBeenCalledOnce();
  });
});
