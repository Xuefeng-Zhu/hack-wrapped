import { createHash } from 'node:crypto';
import type { Portfolio } from '../model.ts';
import { deterministicCopy } from './ai.ts';
import type { GenerateCopy, WrapCopy } from './ai.ts';
import type { WrapRepository } from './db/wraps.ts';
import { ApiError } from './errors.ts';
import { summarizePortfolio } from './stats.ts';

function withCopyStatus<T extends { ai: WrapCopy }>(wrap: T) {
  const aiStatus = wrap.ai.source === 'gateway' ? 'ready' : 'pending';
  return { ...wrap, aiStatus };
}

export function createWrapService({ repository, scrape, generateCopy, clock = () => new Date() }: {
  repository: WrapRepository;
  scrape: (username: string) => Promise<Portfolio>;
  generateCopy: GenerateCopy | null;
  clock?: () => Date;
}) {
  return {
    async get(id: string, countView = false) {
      const wrap = await repository.get(id, countView);
      return wrap && withCopyStatus(wrap);
    },

    async generate(requestedUsername: string, ip: string) {
      const username = requestedUsername.toLowerCase();
      const admission = await repository.admit(username, ip, clock());
      if (admission.kind === 'cached') return withCopyStatus({ id: admission.id, ai: admission.ai });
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
        const saved = await repository.save({ username, token, hash, data, ai: deterministicCopy(data), now: clock() });
        return withCopyStatus(saved);
      } finally {
        await repository.release(username, token).catch(() => {
          console.warn('Generation lease will expire automatically', { username });
        });
      }
    },

    async copy(id: string): Promise<{ aiStatus: 'ready' | 'pending' | 'fallback'; ai: WrapCopy }> {
      if (!generateCopy) {
        const wrap = await repository.get(id);
        if (!wrap) throw new ApiError(404, 'Wrap not found.');
        return { ai: wrap.ai, aiStatus: wrap.ai.source === 'gateway' ? 'ready' : 'fallback' };
      }

      const claim = await repository.claimCopy(id, clock());
      if (claim.kind === 'missing') throw new ApiError(404, 'Wrap not found.');
      if (claim.kind === 'limited') throw new ApiError(429, 'The AI copy limit was reached. Try again later.', claim.retryAfter);
      if (claim.kind !== 'claimed') return { ai: claim.ai, aiStatus: claim.kind };

      const result = await generateCopy(claim.data);
      await repository.completeCopy(id, result);
      return result.kind === 'generated'
        ? { ai: result.ai, aiStatus: 'ready' }
        : { ai: claim.ai, aiStatus: 'fallback' };
    },
  };
}

export type WrapService = ReturnType<typeof createWrapService>;
