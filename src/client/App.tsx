import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { generateWrap, readWrap } from './api.ts';
import { WrapResult } from './WrapResult.tsx';
import type { WrapResultData } from './WrapResult.tsx';

type Status =
  | { kind: 'idle' }
  | { kind: 'pending' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; wrap: WrapResultData };

export function App() {
  const [username, setUsername] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const pending = useRef<AbortController>(null);

  useEffect(() => () => pending.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setStatus({ kind: 'pending' });
    try {
      const id = await generateWrap(username.trim(), controller.signal);
      const wrap = await readWrap(id, controller.signal);
      setStatus({ kind: 'ready', wrap });
    } catch (error) {
      if (!controller.signal.aborted) {
        setStatus({ kind: 'error', message: error instanceof Error ? error.message : 'Unable to load the wrap.' });
      }
    } finally {
      pending.current = null;
    }
  }

  return (
    <main>
      <h1>Hack Wrapped 2026</h1>
      <form onSubmit={submit}>
        <label htmlFor="username">Devpost username</label>
        <div className="form-controls">
          <input id="username" name="username" value={username} onChange={event => setUsername(event.target.value)}
            required maxLength={64} autoCapitalize="none" autoComplete="off" spellCheck={false} />
          <button type="submit" disabled={status.kind === 'pending'}>Generate wrap</button>
        </div>
      </form>
      {status.kind === 'pending' && <p role="status">Reading Devpost. This can take up to a minute.</p>}
      {status.kind === 'error' && <p role="alert">{status.message}</p>}
      {status.kind === 'ready' && <WrapResult wrap={status.wrap} />}
    </main>
  );
}
