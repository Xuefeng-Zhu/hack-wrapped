import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { generateWrap, readWrap, requestWrapCopy, WrapRequestError } from './api.ts';
import type { WrapResultData } from './api.ts';
import { PreviewSky, Spark } from './Sky.tsx';
import { WrapResult } from './WrapResult.tsx';

type Status =
  | { kind: 'idle' }
  | { kind: 'pending'; username: string | null }
  | { kind: 'error'; title: string; message: string }
  | { kind: 'ready'; wrap: WrapResultData; copyUpdated?: boolean };

const demoUsername = 'Xuefeng-Zhu';
const savedId = () => new URLSearchParams(window.location.search).get('wrap');

function requestFailure(error: unknown, shared: boolean): Extract<Status, { kind: 'error' }> {
  if (error instanceof WrapRequestError) {
    switch (error.status) {
      case 404:
        return shared
          ? { kind: 'error', title: 'Wrap not found', message: 'Check the shared link, or enter a Devpost username to make a new wrap.' }
          : { kind: 'error', title: 'Devpost profile not found', message: 'Check the spelling and try again. Your username is the last part of your Devpost profile URL.' };
      case 429: {
        const minutes = Math.ceil(error.retryAfter / 60);
        const wait = minutes > 60 ? `${Math.ceil(minutes / 60)} hours` : minutes === 1 ? 'a minute' : `${minutes} minutes`;
        return { kind: 'error', title: 'Generation limit reached',
          message: minutes > 0 ? `Try again in about ${wait}. You can still open a saved wrap from its shared link.` : error.message };
      }
      case 502:
      case 503:
      case 504:
        return { kind: 'error', title: 'Devpost is taking a while', message: error.message };
      case 409:
        return { kind: 'error', title: 'This wrap is already in progress', message: 'Try the same username again in a moment.' };
      case 400:
        return { kind: 'error', title: 'Check your username', message: error.message };
    }
  }
  return { kind: 'error', title: 'Something interrupted your wrap',
    message: error instanceof WrapRequestError ? error.message : 'Check your connection and try again.' };
}

export function App() {
  const [username, setUsername] = useState('');
  const [status, setStatus] = useState<Status>(() => savedId() ? { kind: 'pending', username: null } : { kind: 'idle' });
  const pending = useRef<AbortController>(null);
  const errorNotice = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function openSharedWrap() {
      pending.current?.abort();
      pending.current = null;
      const id = savedId();
      if (!id) {
        setStatus({ kind: 'idle' });
        return;
      }

      const controller = new AbortController();
      pending.current = controller;
      setStatus({ kind: 'pending', username: null });
      void readWrap(id, controller.signal).then(wrap => {
        if (!controller.signal.aborted) setStatus({ kind: 'ready', wrap });
      }).catch(error => {
        if (!controller.signal.aborted) setStatus(requestFailure(error, true));
      }).finally(() => {
        if (pending.current === controller) pending.current = null;
      });
    }

    openSharedWrap();
    window.addEventListener('popstate', openSharedWrap);
    return () => {
      window.removeEventListener('popstate', openSharedWrap);
      pending.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (status.kind === 'error') errorNotice.current?.focus();
  }, [status]);

  async function generate(requestedUsername: string) {
    if (pending.current) return;

    if (!/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(requestedUsername)) {
      setStatus({ kind: 'error', title: 'Check your username', message: 'Enter a Devpost username using letters, numbers, underscores or hyphens.' });
      return;
    }

    const controller = new AbortController();
    pending.current = controller;
    setStatus({ kind: 'pending', username: requestedUsername });
    try {
      const { id, aiStatus } = await generateWrap(requestedUsername, controller.signal);
      const wrap = await readWrap(id, controller.signal);
      if (controller.signal.aborted) return;
      const url = new URL(window.location.href);
      url.searchParams.set('wrap', id);
      url.hash = '';
      if (savedId()) window.history.replaceState(null, '', url);
      else window.history.pushState(null, '', url);
      setStatus({ kind: 'ready', wrap });

      if (aiStatus === 'pending' && wrap.aiStatus === 'pending') {
        const copy = await requestWrapCopy(id, controller.signal).catch(() => null);
        if (!controller.signal.aborted && copy?.aiStatus === 'ready') {
          setStatus({ kind: 'ready', wrap: { ...wrap, ai: copy.ai, aiStatus: 'ready' }, copyUpdated: true });
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) setStatus(requestFailure(error, false));
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void generate(username.trim());
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header">
        <a className="brand" href="./"><Spark /> <span>Hack Wrapped</span><span className="brand-year">2026</span></a>
        {status.kind === 'ready'
          ? <a className="header-link" href="./">Make your own <span aria-hidden="true">↗</span></a>
          : <span className="header-note">Devpost year in review</span>}
      </header>

      {status.kind === 'ready' ? <WrapResult key={status.wrap.id} wrap={status.wrap} copyUpdated={status.copyUpdated} /> : (
        <main id="main" className="landing" tabIndex={-1}>
          {status.kind === 'pending' ? (
            <section className="landing-copy loading-copy" role="status" aria-live="polite">
              <p className="eyebrow"><Spark /> {status.username ? `Reading @${status.username}` : 'Opening a saved wrap'}</p>
              <h1>{status.username ? <>Finding<br /><em>your stars.</em></> : <>Opening<br /><em>your sky.</em></>}</h1>
              <p className="landing-pitch">{status.username
                ? 'We’re reading public Devpost projects and putting your year in order. This can take up to a minute.'
                : 'We’re pulling the projects and highlights from this saved constellation.'}</p>
            </section>
          ) : (
            <section className="landing-copy">
              <p className="eyebrow"><Spark /> 2026 Devpost year in review</p>
              <h1>Your year.<br /><em>Written in stars.</em></h1>
              <p className="landing-pitch">Every project you shipped lights up a star. See the constellation you made across a year of hackathons, late nights, and first launches.</p>
              <form className="wrap-form" onSubmit={submit}>
                <label htmlFor="username">Devpost username</label>
                <div className="form-controls">
                  <div className="input-wrap">
                    <span aria-hidden="true">@</span>
                    <input id="username" name="username" value={username} onChange={event => setUsername(event.target.value)}
                      placeholder="your-username" required maxLength={64} autoCapitalize="none" autoComplete="off" spellCheck={false} />
                  </div>
                  <button className="button button--gold" type="submit">Reveal my sky <span aria-hidden="true">↗</span></button>
                </div>
                <button className="example-chip" type="button" onClick={() => {
                  setUsername(demoUsername);
                  void generate(demoUsername);
                }}>
                  <Spark /> Try {demoUsername}
                </button>
              </form>
              {status.kind === 'error' && <div className="error-notice" role="alert" tabIndex={-1} ref={errorNotice}>
                <strong>{status.title}</strong><p>{status.message}</p>
              </div>}
            </section>
          )}
          <div className="landing-art">
            <PreviewSky loading={status.kind === 'pending'} />
            <div className="art-label art-label--top" aria-hidden="true"><span>✧</span> The 2026 sky</div>
            <div className="art-label art-label--bottom" aria-hidden="true">
              <span>{status.kind === 'pending' ? 'Tracing your constellation' : 'One star for every project'}</span><span>JAN — DEC</span>
            </div>
          </div>
        </main>
      )}

      <footer className="site-footer"><span><Spark /> Hack Wrapped 2026</span><span>Made from public Devpost projects</span></footer>
    </div>
  );
}
