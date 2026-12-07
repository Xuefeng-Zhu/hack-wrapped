import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createCopyGenerator, type GenerateCopy } from '../src/server/ai.ts';
import { openLocalDatabase } from '../src/server/db/local.ts';
import { wrapRepository } from '../src/server/db/wraps.ts';
import { handleWrapRequest } from '../src/server/http.ts';
import { createWrapService } from '../src/server/service.ts';
import { portfolio, project } from './helpers.ts';

const hour = 3_600_000;
const day = 24 * hour;
const start = Date.parse('2026-12-07T00:00:00Z');
let database: Awaited<ReturnType<typeof openLocalDatabase>>;

beforeAll(async () => { database = await openLocalDatabase(); }, 20_000);
afterAll(async () => { await database?.close(); });

function setup(settings: Parameters<typeof wrapRepository>[1] = {}) {
  let now = start;
  const scrape = vi.fn(async () => portfolio([project('ship', '2026-12-01')]));
  const generateCopy = vi.fn(createCopyGenerator({}));
  const repository = wrapRepository(database, settings);
  return { repository, scrape, generateCopy, advance(ms: number) { now += ms; },
    service: createWrapService({ repository, scrape, generateCopy, clock: () => new Date(now) }) };
}

describe('wrap cache and quota on PGlite', () => {
  it('skips scrape and AI while fresh, reuses an unchanged hash after expiry and retains old snapshots', async () => {
    const { service, scrape, generateCopy, advance } = setup({ ipLimit: 1 });
    const first = await service.generate('CacheUser', 'cache-ip');
    expect(await service.generate('cacheuser', 'cache-ip')).toEqual(first);
    expect(scrape).toHaveBeenCalledExactlyOnceWith('CacheUser');
    expect(generateCopy).toHaveBeenCalledTimes(1);

    advance(day);
    expect(await service.generate('cacheuser', 'cache-ip')).toEqual(first);
    expect(scrape).toHaveBeenCalledTimes(2);
    expect(generateCopy).toHaveBeenCalledTimes(1);

    advance(day + 1);
    scrape.mockResolvedValueOnce(portfolio([project('ship', '2026-12-01', { likes: 3 })]));
    const updated = await service.generate('cacheuser', 'cache-ip');
    expect(updated.id).not.toBe(first.id);
    expect(generateCopy).toHaveBeenCalledTimes(2);
    expect((await service.get(first.id))?.projects[0].likes).toBe(0);
    expect((await service.get(updated.id))?.projects[0].likes).toBe(3);
    const stored = await database.query<{ count: number }>("SELECT count(*)::int FROM projects WHERE username = 'cacheuser'");
    expect(stored.rows[0].count).toBe(1);
  });

  it('retries Gateway fallback after expiration and keeps the share ID when Gateway copy recovers', async () => {
    const { service, generateCopy, advance } = setup();
    const deterministic = createCopyGenerator({});
    const fallback: GenerateCopy = async data => ({ ...await deterministic(data), source: 'fallback' });
    generateCopy.mockImplementationOnce(fallback).mockImplementationOnce(fallback);
    const first = await service.generate('GatewayUser', 'gateway-ip');
    expect(await service.generate('gatewayuser', 'gateway-ip')).toEqual(first);
    expect(generateCopy).toHaveBeenCalledTimes(1);

    advance(day);
    expect(await service.generate('gatewayuser', 'gateway-ip')).toEqual(first);
    expect((await service.get(first.id))?.ai.source).toBe('fallback');

    advance(day);
    generateCopy.mockImplementationOnce(async data => ({
      ...await deterministic(data), source: 'gateway', yearInOneSentence: 'Recovered Gateway copy.',
    }));
    expect(await service.generate('gatewayuser', 'gateway-ip')).toEqual(first);
    expect((await service.get(first.id))?.ai).toMatchObject({
      source: 'gateway', yearInOneSentence: 'Recovered Gateway copy.',
    });

    advance(day);
    expect(await service.generate('gatewayuser', 'gateway-ip')).toEqual(first);
    expect(generateCopy).toHaveBeenCalledTimes(3);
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
    expect(generateCopy).toHaveBeenCalledTimes(1);
  });

  it('limits an IP on a rolling hour, counts failures, and releases the failed lease', async () => {
    await database.query('DELETE FROM generation_attempts');
    const { service, scrape, advance } = setup({ ipLimit: 1 });
    scrape.mockRejectedValueOnce(new Error('broken upstream'));
    await expect(service.generate('retryuser', 'limited-ip')).rejects.toMatchObject({ status: 502 });
    await expect(service.generate('retryuser', 'limited-ip')).rejects.toMatchObject({ status: 429, retryAfter: 3600 });
    advance(hour);
    await expect(service.generate('retryuser', 'limited-ip')).resolves.toHaveProperty('id');
    expect(scrape).toHaveBeenCalledTimes(2);
  });

  it('enforces a rolling global limit under concurrent requests from different IPs', async () => {
    await database.query('DELETE FROM generation_attempts');
    const { service, scrape, advance } = setup({ dailyLimit: 2 });
    const requests = await Promise.allSettled([
      service.generate('global-a', 'ip-a'), service.generate('global-b', 'ip-b'), service.generate('global-c', 'ip-c'),
    ]);
    expect(requests.filter(result => result.status === 'fulfilled')).toHaveLength(2);
    expect(requests.find(result => result.status === 'rejected')).toMatchObject({ reason: { status: 429, retryAfter: 86_400 } });
    expect(scrape).toHaveBeenCalledTimes(2);
    advance(day);
    await expect(service.generate('global-d', 'ip-d')).resolves.toHaveProperty('id');
  });

  it('serves JSON and both PNG dimensions; only JSON GET increments the view count', async () => {
    const { service } = setup();
    const request = (path: string, init?: RequestInit) =>
      handleWrapRequest(new Request(`http://localhost${path}`, init), 'http-ip', async () => service);
    expect((await request('/api/wrap', { method: 'POST', body: '{"username":"../x"}' })).status).toBe(400);
    const generated = await request('/api/wrap', { method: 'POST', body: '{"username":"httpuser"}' });
    expect(generated.status).toBe(200);
    const { id } = await generated.json();
    const api = `/api/wrap/${id}`;
    const get = await request(api);
    expect(await get.json()).toMatchObject({ viewCount: 1, ai: { source: 'mock' }, stats: { projectCount: 1 } });
    for (const [path, width, height] of [['og', 1200, 630], ['poster', 1080, 1920]]) {
      const image = await request(`${api}/${path}.png`);
      expect(image.status).toBe(200);
      expect(image.headers.get('content-type')).toBe('image/png');
      const png = Buffer.from(await image.arrayBuffer());
      expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(png.readUInt32BE(16)).toBe(width);
      expect(png.readUInt32BE(20)).toBe(height);
    }
    expect(await (await request(api)).json()).toMatchObject({ viewCount: 2 });
  }, 15_000);
});
