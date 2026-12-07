function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

async function json(response: Response): Promise<unknown> {
  const payload: unknown = await response.json();
  if (response.ok) return payload;
  const message = isRecord(payload) && typeof payload.error === 'string' ? payload.error : `Request failed with status ${response.status}.`;
  throw new Error(message);
}

export async function generateWrap(username: string, signal: AbortSignal) {
  const result = await fetch('/api/wrap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username }),
    signal,
  });
  const payload = await json(result);
  if (!isRecord(payload) || typeof payload.id !== 'string') throw new Error('The server returned an invalid wrap ID.');
  return payload.id;
}

export async function readWrap(id: string, signal: AbortSignal) {
  const payload = await json(await fetch(`/api/wrap/${encodeURIComponent(id)}`, { signal }));
  if (!isRecord(payload) || typeof payload.id !== 'string' || !isRecord(payload.profile)
    || typeof payload.profile.username !== 'string') {
    throw new Error('The server returned an invalid wrap.');
  }
  return { id: payload.id, username: payload.profile.username, payload };
}
