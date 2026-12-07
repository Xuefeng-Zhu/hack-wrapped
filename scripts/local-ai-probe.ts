// Local-only: the sandbox injects the provider key on the wire, so drop the SDK's placeholder header.
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: any, init: any = {}) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.includes('nebius.com')) {
    const headers = new Headers(init.headers);
    headers.delete('authorization');
    init = { ...init, headers };
  }
  return realFetch(input, init);
}) as typeof fetch;
import { scrapePortfolio } from '../src/server/devpost/scrape.ts';
import { summarizePortfolio } from '../src/server/stats.ts';
import { createCopyGenerator } from '../src/server/ai.ts';
const user = process.argv[2] ?? 'Xuefeng-Zhu';
const portfolio = await scrapePortfolio(user);
const data = summarizePortfolio(portfolio) as any;
console.log('projects', data.projects?.length);
const gen = createCopyGenerator(process.env)!;
const r = await gen(data);
console.log(JSON.stringify(r, null, 2));
