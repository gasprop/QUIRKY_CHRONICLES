import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Song } from '../lib/types';
import { download, stopDownloads } from './downloads';

const song = (slug: string) => ({ slug, stems: ['vocals'], paths: { stems: { vocals: `${slug}.m4a` } } }) as unknown as Song;
const file = Uint8Array.from({ length: 100 }, (_, i) => i);

/** A server that sends ten bytes each time `step` is called, and honours Range. */
function server(ranges = true) {
  const requests: { name: string; from: number }[] = [];
  let feed: (() => void) | null = null;
  vi.stubGlobal('fetch', async (url: string, init: { signal: AbortSignal; headers?: { Range: string } }) => {
    const from = ranges && init.headers ? Number(/\d+/.exec(init.headers.Range)![0]) : 0;
    requests.push({ name: url.split('/').pop()!, from });
    let at = from;
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        init.signal.addEventListener('abort', () => c.error(new DOMException('stopped', 'AbortError')));
        feed = () => { if (init.signal.aborted || at >= 100) return; c.enqueue(file.slice(at, (at += 10))); if (at >= 100) c.close(); };
      },
    });
    return new Response(body, { status: from ? 206 : 200, headers: { 'content-length': String(100 - from) } });
  });
  const tick = () => new Promise((r) => setTimeout(r, 5));
  return { requests, async step(n: number) { for (let i = 0; i < n; i++) { await tick(); feed?.(); } await tick(); } };
}
const listen = (slug: string) => {
  const seen: number[] = [];
  const stop = new AbortController();
  const result = download(song(slug), 'v1', stop.signal, (f) => seen.push(f));
  result.catch(() => {});
  return { seen, stop, result };
};
const settle = () => new Promise((r) => setTimeout(r, 20));
afterEach(async () => { stopDownloads(); await settle(); vi.unstubAllGlobals(); });

describe('stem downloads', () => {
  it('pauses the song that was left, finishes it behind the new one, and carries on where it stopped', async () => {
    const net = server();
    const a = listen('a');
    await net.step(3);
    a.stop.abort();
    const b = listen('b');
    await net.step(10);
    expect((await b.result).bytes[0].byteLength).toBe(100);
    await net.step(1);
    expect(net.requests).toEqual([{ name: 'a.m4a', from: 0 }, { name: 'b.m4a', from: 0 }, { name: 'a.m4a', from: 30 }]);
    const again = listen('a');
    expect(again.seen[0]).toBeGreaterThanOrEqual(0.3);
    await net.step(8);
    expect(new Uint8Array((await again.result).bytes[0])).toEqual(file);
  });

  it('starts that file over when the host ignores the range', async () => {
    const net = server(false);
    const c = listen('c');
    await net.step(4);
    c.stop.abort();
    stopDownloads();
    await settle();
    const again = listen('c');
    await net.step(10);
    expect(new Uint8Array((await again.result).bytes[0])).toEqual(file);
  });
});
