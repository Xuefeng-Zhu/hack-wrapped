import { createHash } from 'node:crypto';
import type { Portfolio } from '../model.ts';
import type { GenerateCopy } from './ai.ts';
import type { WrapRepository } from './db/wraps.ts';
import { ApiError } from './errors.ts';
import { summarizePortfolio } from './stats.ts';

export function createWrapService({ repository, scrape, generateCopy, clock = () => new Date() }: {
  repository: WrapRepository;
  scrape: (username: string) => Promise<Portfolio>;
  generateCopy: GenerateCopy;
  clock?: () => Date;
}) {
  return {
    get: repository.get,

    async generate(requestedUsername: string, ip: string) {
      const username = requestedUsername.toLowerCase();
      const admission = await repository.admit(username, ip, clock());
      if (admission.kind === 'cached') return { id: admission.id };
      if (admission.kind === 'busy') throw new ApiError(409, 'A wrap is already being generated for this username.', admission.retryAfter);
      if (admission.kind === 'limited') throw new ApiError(429, 'The generation limit was reached. Try again later.', admission.retryAfter);

      const { token } = admission;
      try {
        let portfolio: Portfolio;
        try {
          portfolio = await scrape(requestedUsername);
        } catch (error) {
          if (error instanceof ApiError) throw error;
          console.warn('Devpost parsing failed', { username, message: error instanceof Error ? error.message : undefined });
          throw new ApiError(502, 'Devpost returned an unexpected page. Try again later.');
        }

        const data = summarizePortfolio(portfolio);
        const hash = createHash('sha256').update(JSON.stringify(data)).digest('hex');
        const savedSource = await repository.savedCopySource(username, hash);
        const ai = !savedSource || savedSource === 'fallback' ? await generateCopy(data) : null;
        return { id: await repository.save({ username, token, hash, data, ai, now: clock() }) };
      } finally {
        await repository.release(username, token).catch(() => {
          console.warn('Generation lease will expire automatically', { username });
        });
      }
    },
  };
}

export type WrapService = ReturnType<typeof createWrapService>;
