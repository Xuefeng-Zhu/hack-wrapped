import type { Config, Context } from '@netlify/functions';
import { createCopyGenerator } from '../../src/server/ai.ts';
import { openNetlifyDatabase } from '../../src/server/db/netlify.ts';
import { wrapRepository } from '../../src/server/db/wraps.ts';
import { scrapePortfolio } from '../../src/server/devpost/scrape.ts';
import { handleWrapRequest } from '../../src/server/http.ts';
import { createWrapService } from '../../src/server/service.ts';
import type { WrapService } from '../../src/server/service.ts';

let service: WrapService | undefined;

export default function handler(request: Request, context: Context) {
  return handleWrapRequest(request, context.ip, async () => {
    service ??= createWrapService({
      repository: wrapRepository(openNetlifyDatabase(), { ipSalt: process.env.RATE_LIMIT_IP_SALT }),
      scrape: scrapePortfolio,
      generateCopy: createCopyGenerator(),
    });
    return service;
  });
}

export const config: Config = {
  path: ['/api/wrap', '/api/wrap/:id', '/api/wrap/:id/copy', '/api/wrap/:id/og.png', '/api/wrap/:id/poster.png'],
  method: ['GET', 'POST'],
};
