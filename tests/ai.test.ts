import { createServer } from 'node:http';
import { once } from 'node:events';
import { expect, it } from 'vitest';
import { createCopyGenerator } from '../src/server/ai.ts';
import { summarizePortfolio } from '../src/server/stats.ts';
import { portfolio, project } from './helpers.ts';

it('makes one structured Gateway call and falls back on mismatched project slugs', async () => {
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
    const output = requests.length === 1 ? copy : { ...copy, superlatives: [{ slug: 'invented', line: 'A project.' }] };
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({
      id: 'completion', object: 'chat.completion',
      choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(output) } }],
    }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server has no port.');
    const env = {
      OPENAI_BASE_URL: `http://127.0.0.1:${address.port}/v1`,
      OPENAI_API_KEY: 'test',
    };
    const data = summarizePortfolio(portfolio([project('ship', '2026-10-04')]));
    const disabled = createCopyGenerator({ ...env, AI_ENABLED: 'false' });
    expect(await disabled(data)).toEqual(await createCopyGenerator({})(data));
    expect(requests).toHaveLength(0);

    const generate = createCopyGenerator(env);
    expect(await generate(data)).toEqual({ ...copy, source: 'gateway' });
    expect(await generate(data)).toMatchObject({ superlatives: [{ slug: 'ship' }], source: 'fallback' });
    expect(paths).toEqual(['/v1/chat/completions', '/v1/chat/completions']);
    expect(requests).toHaveLength(2);
    expect(requests[0]).toMatchObject({
      model: 'gpt-4.1-mini',
      max_completion_tokens: 1000,
      response_format: { type: 'json_schema', json_schema: { strict: true } },
    });
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
