import { createServer } from 'node:http';
import { once } from 'node:events';
import { expect, it, vi } from 'vitest';
import { createCopyGenerator } from '../src/server/ai.ts';
import { summarizePortfolio } from '../src/server/stats.ts';
import { portfolio, project } from './helpers.ts';

it('makes structured Gateway calls and reports why it falls back', async () => {
  const copy = {
    archetype: { name: 'Builder', description: 'You built a project.' },
    superlatives: [{ slug: 'ship', line: 'Most likely to ship.' }],
    yearInOneSentence: 'You shipped a project.',
    chapters: ['Start', 'Build', 'Ship'],
  };
  const requests: unknown[] = [];
  const paths: (string | undefined)[] = [];
  const server = createServer(async (request, response) => {
    paths.push(request.url);
    request.setEncoding('utf8');
    let body = '';
    for await (const chunk of request) body += chunk;
    requests.push(JSON.parse(body));
    if (requests.length === 3) {
      response.writeHead(429, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ error: { message: 'Rate limit details' } }));
      return;
    }
    const output = requests.length === 1 ? copy : { ...copy, superlatives: [{ slug: 'invented', line: 'A project.' }] };
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({
      id: 'completion', object: 'chat.completion',
      choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(output) } }],
    }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server has no port.');
    const env = {
      OPENAI_BASE_URL: `http://127.0.0.1:${address.port}/v1`,
      OPENAI_API_KEY: 'test',
    };
    const data = summarizePortfolio(portfolio([project('ship', '2026-10-04')]));
    expect(createCopyGenerator({ ...env, AI_ENABLED: 'false' })).toBeNull();
    expect(createCopyGenerator({})).toBeNull();
    expect(requests).toHaveLength(0);

    const generate = createCopyGenerator(env);
    if (!generate) throw new Error('Local Gateway configuration is missing.');
    expect(await generate(data)).toEqual({ kind: 'generated', ai: { ...copy, source: 'gateway' } });
    expect(await generate(data)).toEqual({ kind: 'failed', error: { errorType: 'SlugMismatchError', status: null, elapsedMs: expect.any(Number), message: expect.any(String) } });
    expect(await generate(data)).toEqual({ kind: 'failed', error: { errorType: 'RateLimitError', status: 429, elapsedMs: expect.any(Number), message: expect.any(String) } });
    expect(warn.mock.calls).toEqual([
      ['AI Gateway copy fell back to deterministic text', { errorType: 'SlugMismatchError', status: null, elapsedMs: expect.any(Number), message: expect.any(String) }],
      ['AI Gateway copy fell back to deterministic text', { errorType: 'RateLimitError', status: 429, elapsedMs: expect.any(Number), message: expect.any(String) }],
    ]);
    expect(paths).toEqual(Array(3).fill('/v1/chat/completions'));
    expect(requests).toHaveLength(3);
    expect(requests[0]).toMatchObject({
      model: 'gpt-4.1-mini',
      max_completion_tokens: 1000,
      response_format: { type: 'json_schema', json_schema: { strict: true } },
    });
  } finally {
    warn.mockRestore();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
