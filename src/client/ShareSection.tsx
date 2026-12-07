import { useRef, useState } from 'react';
import { Spark } from './Sky.tsx';

const formats = [
  { slug: 'og', label: 'Social card', width: 1200, height: 630 },
  { slug: 'poster', label: 'Story poster', width: 1080, height: 1920 },
];

export function ShareSection({ id, username, copyVersion }: { id: string; username: string; copyVersion: string }) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'manual'>('idle');
  const [failed, setFailed] = useState<string[]>([]);
  const manualLink = useRef<HTMLInputElement>(null);
  const link = new URL('?wrap=' + encodeURIComponent(id), window.location.href).href;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('manual');
      requestAnimationFrame(() => {
        manualLink.current?.focus();
        manualLink.current?.select();
      });
    }
  }

  return (
    <section className="story-section share-section" id="share" aria-labelledby="share-heading">
      <div className="share-intro">
        <Spark className="section-spark" />
        <h2 id="share-heading">Share your sky.</h2>
        <p>Send the full wrap, or save a PNG of your constellation.</p>
        <button className="button button--gold" type="button" onClick={() => void copyLink()}>
          {copyStatus === 'copied' ? 'Link copied' : 'Copy wrap link'} <span aria-hidden="true">{copyStatus === 'copied' ? '✓' : '↗'}</span>
        </button>
        <p className="sr-only" role="status">{copyStatus === 'copied' ? 'Wrap link copied to clipboard.' : ''}</p>
        {copyStatus === 'manual' && <label className="manual-link">Wrap link
          <input ref={manualLink} value={link} readOnly onFocus={event => event.target.select()} />
        </label>}
      </div>
      <div className="share-previews">
        {formats.map(({ slug, label, width, height }) => {
          const url = `/api/wrap/${id}/${slug}.png?copy=${encodeURIComponent(copyVersion)}`;
          return (
            <figure className={`share-preview share-preview--${slug}`} key={slug}>
              <div className="share-image" style={{ aspectRatio: `${width} / ${height}` }}>
                {failed.includes(url)
                  ? <p>Preview unavailable</p>
                  : <img key={url} src={url} alt={`${label} of @${username}’s 2026 constellation`} width={width} height={height}
                      loading="lazy" decoding="async" onError={() => setFailed(previous => [...previous, url])} />}
              </div>
              <figcaption>
                <div><strong>{label}</strong><span>{width} × {height}</span></div>
                <a className="download-link" href={url} download={`hack-wrapped-${username}-${slug}.png`}
                  aria-label={`Download ${label.toLowerCase()} PNG`}>PNG <span aria-hidden="true">↓</span></a>
              </figcaption>
            </figure>
          );
        })}
      </div>
    </section>
  );
}
