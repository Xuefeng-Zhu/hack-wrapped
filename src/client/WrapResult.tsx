import type { readWrap } from './api.ts';

export type WrapResultData = Awaited<ReturnType<typeof readWrap>>;

export function WrapResult({ wrap }: { wrap: WrapResultData }) {
  const endpoint = `/api/wrap/${wrap.id}`;
  return (
    <section aria-label="Wrap result">
      <h2>{wrap.username}</h2>
      <p>
        <a href={endpoint}>JSON</a>{' · '}
        <a href={`${endpoint}/og.png`}>Share image</a>{' · '}
        <a href={`${endpoint}/poster.png`}>Story poster</a>
      </p>
      <pre tabIndex={0}>{JSON.stringify(wrap.payload, null, 2)}</pre>
    </section>
  );
}
