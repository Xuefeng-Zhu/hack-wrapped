import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCopyGenerator, deterministicCopy } from '../src/server/ai.ts';
import type { CopyGeneration, GenerateCopy } from '../src/server/ai.ts';
import { openLocalDatabase } from '../src/server/db/local.ts';
import { wrapRepository } from '../src/server/db/wraps.ts';
import { handleWrapRequest } from '../src/server/http.ts';
import { wrapImageTemplate } from '../src/server/images/template.tsx';
import { createWrapService } from '../src/server/service.ts';
import { portfolio, project } from './helpers.ts';

const hour = 3_600_000;
const day = 24 * hour;
const start = Date.parse('2026-12-07T00:00:00Z');
let database: Awaited<ReturnType<typeof openLocalDatabase>>;

beforeAll(async () => { database = await openLocalDatabase(); }, 20_000);
beforeEach(async () => { await database.query('TRUNCATE profiles, projects, wraps, generation_leases, generation_attempts'); });
afterAll(async () => { await database?.close(); });

const gatewayCopy = (data: Parameters<GenerateCopy>[0]): Extract<CopyGeneration, { kind: 'generated' }> => ({
  kind: 'generated', ai: { ...deterministicCopy(data), source: 'gateway',
    archetype: { name: 'The Pathfinder', description: 'You found room to experiment.' },
    yearInOneSentence: 'You found a new direction.' },
});

function setup(settings: Parameters<typeof wrapRepository>[1] = {}) {
  let now = start;
  const scrape = vi.fn(async () => portfolio([project('ship', '2026-12-01')]));
  const generateCopy = vi.fn<GenerateCopy>(async data => gatewayCopy(data));
  const repository = wrapRepository(database, settings);
  const clock = () => new Date(now);
  return { repository, scrape, generateCopy, clock, advance(ms: number) { now += ms; },
    service: createWrapService({ repository, scrape, generateCopy, clock }) };
}

describe('wrap cache and quota on PGlite', () => {
  it('saves fallback without contacting AI, reuses an unchanged hash, and retains old snapshots', async () => {
    const { service, scrape, generateCopy, advance } = setup({ ipLimit: 1 });
    const first = await service.generate('CacheUser', 'cache-ip');
    expect(first).toMatchObject({ aiStatus: 'pending', ai: { source: 'fallback', archetype: { name: 'The Builder' } } });
    expect(await service.get(first.id)).toMatchObject({ ai: first.ai, stats: { projectCount: 1 } });
    expect(await service.generate('cacheuser', 'cache-ip')).toEqual(first);
    expect(scrape).toHaveBeenCalledExactlyOnceWith('CacheUser');
    expect(generateCopy).not.toHaveBeenCalled();

    const copy = await service.copy(first.id);
    const cached = { id: first.id, ...copy };
    expect(copy).toMatchObject({ aiStatus: 'ready', ai: { source: 'gateway' } });
    expect(await service.generate('cacheuser', 'cache-ip')).toEqual(cached);

    advance(day);
    expect(await service.generate('cacheuser', 'cache-ip')).toEqual(cached);
    expect(scrape).toHaveBeenCalledTimes(2);
    expect(generateCopy).toHaveBeenCalledTimes(1);

    advance(day + 1);
    scrape.mockResolvedValueOnce(portfolio([project('ship', '2026-12-01', { likes: 3 })]));
    const updated = await service.generate('cacheuser', 'cache-ip');
    expect(updated.id).not.toBe(first.id);
    expect(updated.aiStatus).toBe('pending');
    expect(generateCopy).toHaveBeenCalledTimes(1);
    expect((await service.get(first.id))?.projects[0].likes).toBe(0);
    expect((await service.get(updated.id))?.projects[0].likes).toBe(3);
    const stored = await database.query<{ count: number }>("SELECT count(*)::int FROM projects WHERE username = 'cacheuser'");
    expect(stored.rows[0].count).toBe(1);
  });

  it('keeps fallback and records a Gateway failure without calling AI again for the same wrap', async () => {
    const { service, generateCopy, advance } = setup();
    const error = { errorType: 'APIConnectionTimeoutError', status: null, elapsedMs: 20_001 };
    generateCopy.mockResolvedValueOnce({ kind: 'failed', error });
    const first = await service.generate('GatewayUser', 'gateway-ip');
    const fallback = { aiStatus: 'fallback', ai: first.ai };
    expect(await service.copy(first.id)).toEqual(fallback);
    expect(await service.copy(first.id)).toEqual(fallback);
    const saved = await database.query('SELECT ai_error FROM wraps WHERE id = $1', [first.id]);
    expect(saved.rows).toEqual([{ ai_error: error }]);

    advance(day);
    expect(await service.generate('gatewayuser', 'gateway-ip')).toEqual(first);
    expect(await service.copy(first.id)).toEqual(fallback);
    expect(generateCopy).toHaveBeenCalledTimes(1);
  });

  it('uses no quota when disabled and returns cached Gateway copy even when disabled', async () => {
    const { repository, scrape, clock, service, generateCopy } = setup();
    const disabled = createWrapService({ repository, scrape, clock, generateCopy: createCopyGenerator({
      AI_ENABLED: 'false', OPENAI_API_KEY: 'test', OPENAI_BASE_URL: 'http://127.0.0.1',
    }) });
    const first = await disabled.generate('disabled', 'disabled-ip');
    expect(await disabled.copy(first.id)).toEqual({ aiStatus: 'fallback', ai: first.ai });
    const saved = await database.query('SELECT ai_started_at FROM wraps WHERE id = $1', [first.id]);
    expect(saved.rows).toEqual([{ ai_started_at: null }]);
    const ready = await service.copy(first.id);
    expect(ready.aiStatus).toBe('ready');
    expect(await disabled.copy(first.id)).toEqual(ready);
    expect(generateCopy).toHaveBeenCalledTimes(1);
  });

  it('returns pending during an existing copy call, then serves that saved copy to retries', async () => {
    const { service, generateCopy, scrape } = setup();
    const { id, ai } = await service.generate('concurrentcopy', 'copy-ip');
    let finish = () => {};
    let started = () => {};
    const entered = new Promise<void>(resolve => { started = resolve; });
    generateCopy.mockImplementationOnce(data => {
      started();
      return new Promise(resolve => { finish = () => resolve(gatewayCopy(data)); });
    });
    const copyRequest = () => handleWrapRequest(new Request(`http://localhost/api/wrap/${id}/copy`, { method: 'POST' }),
      'copy-ip', async () => service);
    const request = copyRequest();
    await entered;
    try {
      const duplicate = await copyRequest();
      expect(duplicate.status).toBe(202);
      expect(await duplicate.json()).toEqual({ aiStatus: 'pending', ai });
      expect(await service.get(id)).toMatchObject({ ai, aiStatus: 'pending' });
    } finally {
      finish();
    }
    const ready = await (await request).json();
    expect(ready).toMatchObject({ aiStatus: 'ready', ai: { source: 'gateway' } });
    expect(await (await copyRequest()).json()).toEqual(ready);
    expect(generateCopy).toHaveBeenCalledTimes(1);
    expect(scrape).toHaveBeenCalledTimes(1);
  });

  it('serializes concurrent generations for the same username', async () => {
    const { service, scrape, generateCopy } = setup();
    let finish = () => {};
    let started = () => {};
    const entered = new Promise<void>(resolve => { started = resolve; });
    scrape.mockImplementationOnce(() => {
      started();
      return new Promise(resolve => { finish = () => resolve(portfolio([])); });
    });
    const request = service.generate('busyuser', 'busy-ip');
    await entered;
    try {
      await expect(service.generate('BUSYUSER', 'another-ip')).rejects.toMatchObject({ status: 409, retryAfter: 2 });
    } finally {
      finish();
    }
    const wrap = await request;
    expect(await service.generate('busyuser', 'another-ip')).toEqual(wrap);
    expect(scrape).toHaveBeenCalledTimes(1);
    expect(generateCopy).not.toHaveBeenCalled();
  });

  it('limits an IP on a rolling hour, counts failures, and releases the failed lease', async () => {
    const { service, scrape, advance } = setup({ ipLimit: 1 });
    scrape.mockRejectedValueOnce(new Error('broken upstream'));
    await expect(service.generate('retryuser', 'limited-ip')).rejects.toMatchObject({ status: 502 });
    await expect(service.generate('retryuser', 'limited-ip')).rejects.toMatchObject({ status: 429, retryAfter: 3600 });
    advance(hour);
    await expect(service.generate('retryuser', 'limited-ip')).resolves.toHaveProperty('id');
    expect(scrape).toHaveBeenCalledTimes(2);
  });

  it('enforces a rolling 30-call global quota under concurrency, including failed calls', async () => {
    const { service, generateCopy, advance } = setup();
    generateCopy.mockResolvedValueOnce({ kind: 'failed', error: { errorType: 'RateLimitError', status: 429, elapsedMs: 50 } });
    const wraps = await Promise.all(Array.from({ length: 31 }, (_, index) => service.generate(`global-${index}`, `ip-${index}`)));
    expect(generateCopy).not.toHaveBeenCalled();
    const requests = await Promise.allSettled(wraps.map(({ id }) => service.copy(id)));
    expect(requests.filter(result => result.status === 'fulfilled')).toHaveLength(30);
    expect(requests).toContainEqual(expect.objectContaining({ value: expect.objectContaining({ aiStatus: 'fallback' }) }));
    const denied = requests.findIndex(result => result.status === 'rejected');
    expect(requests[denied]).toMatchObject({ reason: { status: 429, retryAfter: 86_400 } });
    expect(generateCopy).toHaveBeenCalledTimes(30);
    expect(await service.get(wraps[denied].id)).toMatchObject({ aiStatus: 'pending' });
    await expect(service.generate('extra-wrap', 'extra-ip')).resolves.toHaveProperty('aiStatus', 'pending');
    advance(day);
    await expect(service.copy(wraps[denied].id)).resolves.toHaveProperty('aiStatus', 'ready');
    expect(generateCopy).toHaveBeenCalledTimes(31);
  });

  it('serves both PNGs with copy-aware validators and only increments views for JSON GET', async () => {
    const { service, scrape } = setup();
    scrape.mockResolvedValueOnce(portfolio([project('ship', '2026-12-01', { prizes: ['First place'] })]));
    const request = (path: string, init?: RequestInit) =>
      handleWrapRequest(new Request(`http://localhost${path}`, init), 'http-ip', async () => service);
    expect((await request('/api/wrap', { method: 'POST', body: '{"username":"../x"}' })).status).toBe(400);
    const generated = await request('/api/wrap', { method: 'POST', body: '{"username":"httpuser"}' });
    expect(generated.status).toBe(200);
    const { id, aiStatus } = await generated.json();
    expect(aiStatus).toBe('pending');
    const api = `/api/wrap/${id}`;
    expect((await request(`${api}/copy`)).headers.get('Allow')).toBe('POST');
    expect((await request('/api/wrap/ce9dd944-91c9-4ac0-a47c-b6670109bf98/copy', { method: 'POST' })).status).toBe(404);
    const get = await request(api);
    expect(await get.json()).toMatchObject({ viewCount: 1, ai: { source: 'fallback' }, stats: { projectCount: 1, prizeCount: 1 } });
    const fallbackWrap = await service.get(id);
    if (!fallbackWrap) throw new Error('Expected a saved wrap.');
    const images = [];
    for (const { format, width, height } of [{ format: 'og', width: 1200, height: 630 }, { format: 'poster', width: 1080, height: 1920 }]) {
      expect(renderToStaticMarkup(wrapImageTemplate(fallbackWrap, format === 'poster'))).toContain('1 TROPHY');
      const url = `${api}/${format}.png`;
      const image = await request(url);
      expect(image.status).toBe(200);
      expect(image.headers.get('content-type')).toBe('image/png');
      expect(image.headers.get('cache-control')).toContain('no-cache');
      const png = Buffer.from(await image.arrayBuffer());
      expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(png.readUInt32BE(16)).toBe(width);
      expect(png.readUInt32BE(20)).toBe(height);
      const tag = image.headers.get('etag');
      if (!tag) throw new Error('Expected a PNG ETag.');
      expect((await request(url, { headers: { 'If-None-Match': tag } })).status).toBe(304);
      images.push({ url, tag, png });
    }
    const generatedCopy = await request(`${api}/copy`, { method: 'POST' });
    expect(generatedCopy.status).toBe(200);
    expect(await generatedCopy.json()).toMatchObject({ aiStatus: 'ready', ai: { archetype: { name: 'The Pathfinder' } } });
    for (const { url, tag, png } of images) {
      const image = await request(url, { headers: { 'If-None-Match': tag } });
      expect(image.status).toBe(200);
      expect(image.headers.get('etag')).not.toBe(tag);
      expect(Buffer.from(await image.arrayBuffer()).equals(png)).toBe(false);
    }
    expect(await (await request(api)).json()).toMatchObject({ viewCount: 2, aiStatus: 'ready' });
  }, 45_000);
});
