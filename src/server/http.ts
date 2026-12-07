import { z } from 'zod';
import { usernamePattern } from './devpost/parse.ts';
import { ApiError } from './errors.ts';
import { renderWrapImage } from './images/render.ts';
import type { WrapService } from './service.ts';

const usernameBody = z.strictObject({ username: z.string().trim().regex(usernamePattern) });
const wrapPath = /^\/api\/wrap\/([^/]+)(?:\/(og|poster)\.png)?$/;
const uuid = z.uuidv4();

async function readBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, 'Send a JSON object with a Devpost username.');

  const decoder = new TextDecoder();
  let text = '';
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 1024) {
        await reader.cancel();
        throw new ApiError(413, 'The request body is too large.');
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, 'Send a JSON object with a Devpost username.');
  } finally {
    reader.releaseLock();
  }
}

const json = (data: unknown, status = 200, headers?: HeadersInit) => {
  const responseHeaders = new Headers(headers);
  responseHeaders.set('Cache-Control', 'no-store');
  return Response.json(data, { status, headers: responseHeaders });
};

export async function handleWrapRequest(request: Request, ip: string, getService: () => Promise<WrapService>) {
  try {
    const pathname = new URL(request.url).pathname;
    if (pathname === '/api/wrap') {
      if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
      const input = usernameBody.safeParse(await readBody(request));
      if (!input.success) throw new ApiError(400, 'Enter a valid Devpost username.');
      return json(await (await getService()).generate(input.data.username, ip));
    }

    const match = pathname.match(wrapPath);
    const id = uuid.safeParse(match?.[1]);
    if (!id.success) throw new ApiError(404, 'Wrap not found.');
    if (request.method !== 'GET') return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET' });
    const format = match?.[2];
    const wrap = await (await getService()).get(id.data, !format);
    if (!wrap) throw new ApiError(404, 'Wrap not found.');

    if (format === 'og' || format === 'poster') {
      return new Response(await renderWrapImage(wrap, format), {
        headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' },
      });
    }
    return json(wrap);
  } catch (error) {
    if (error instanceof ApiError) {
      return json({ error: error.message }, error.status,
        error.retryAfter ? { 'Retry-After': String(error.retryAfter) } : undefined);
    }
    console.error('Wrap request failed', { error });
    return json({ error: 'The wrap service is temporarily unavailable.' }, 500);
  }
}
