import * as z from 'zod/mini';

const text = z.string();
const count = z.number();
const ranked = { slug: text, title: text };
const ship = z.nullable(z.object({ ...ranked, submittedAt: text }));
const copySchema = z.object({
  archetype: z.object({ name: text, description: text }),
  yearInOneSentence: text, chapters: z.array(text),
  superlatives: z.array(z.object({ slug: text, line: text })),
  source: z.enum(['gateway', 'mock', 'fallback']),
});
const wrapCopyStatus = z.enum(['pending', 'ready']);
const wrapSchema = z.object({
  id: z.uuid(),
  profile: z.object({ username: text, name: text }),
  projects: z.array(z.object({
    ...ranked, tagline: z.nullable(text), submittedAt: text,
    builtWith: z.array(text), prizes: z.array(text), teamSize: z.nullable(count), likes: z.nullable(count),
    hackathons: z.array(z.object({ name: text, submittedAt: z.nullable(text), prizes: z.array(text) })),
    gallery: z.optional(z.array(z.object({ thumbnail: text, full: text, alt: z.nullable(text) }))),
    videoUrl: z.optional(z.nullable(text)),
  })),
  stats: z.object({
    year: count, projectCount: count, hackathonCount: count, prizeCount: count, winningProjects: count,
    soloVsTeam: z.object({ solo: count, team: count, unknown: count, soloShare: z.nullable(count) }),
    busiestMonth: z.nullable(z.object({ month: text, count })),
    longestStreakWeeks: count, topBuiltWith: z.array(z.object({ tag: text, count })),
    firstShip: ship, lastShip: ship, mostLiked: z.nullable(z.object({ ...ranked, likes: count })),
    estimatedSubmissionDates: count,
  }),
  coverage: z.object({
    projectLimitReached: z.boolean(), unavailableProjects: z.array(text), undatedProjects: z.array(text),
  }),
  ai: copySchema,
  aiStatus: wrapCopyStatus,
});

export type WrapResultData = z.infer<typeof wrapSchema>;

export class WrapRequestError extends Error {
  constructor(readonly status: number, message: string, readonly retryAfter: number) {
    super(message);
  }
}

async function json(response: Response): Promise<unknown> {
  const data: unknown = await response.json().catch(() => null);
  if (response.ok) return data;
  const error = z.object({ error: text }).safeParse(data);
  throw new WrapRequestError(response.status, error.success ? error.data.error : 'The wrap service is temporarily unavailable.',
    Number(response.headers.get('Retry-After')) || 0);
}

export async function generateWrap(username: string, signal: AbortSignal) {
  const response = await fetch('/api/wrap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username }),
    signal,
  });
  const parsed = z.object({ id: z.uuid(), aiStatus: wrapCopyStatus }).safeParse(await json(response));
  if (!parsed.success) throw new Error('The server returned an invalid wrap ID.');
  return parsed.data;
}

export async function readWrap(id: string, signal: AbortSignal) {
  const response = await fetch(`/api/wrap/${encodeURIComponent(id)}`, { signal });
  const parsed = wrapSchema.safeParse(await json(response));
  if (!parsed.success) throw new Error('The server returned an incomplete wrap.');
  return parsed.data;
}

export async function requestWrapCopy(id: string, signal: AbortSignal) {
  const response = await fetch(`/api/wrap/${encodeURIComponent(id)}/copy`, { method: 'POST', signal });
  const parsed = z.object({ ai: copySchema, aiStatus: z.enum(['pending', 'ready', 'fallback']) }).safeParse(await json(response));
  if (!parsed.success) throw new Error('The server returned invalid wrap copy.');
  return parsed.data;
}
