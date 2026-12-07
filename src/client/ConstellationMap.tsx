import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { constellation, MONTHS } from '../constellation.ts';
import type { Box } from '../constellation.ts';
import { ConstellationArtwork } from '../ConstellationArtwork.tsx';
import { CosmicSky } from '../CosmicSky.tsx';
import { skyStats } from '../wrap-stats.ts';
import type { WrapResultData } from './api.ts';

const mobile = window.matchMedia('(max-width: 680px)');
function subscribe(listener: () => void) {
  mobile.addEventListener('change', listener);
  return () => mobile.removeEventListener('change', listener);
}

const day = new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric', timeZone: 'UTC' });
export function shipDate(date: string) {
  return day.format(new Date(date.slice(0, 10) + 'T00:00:00Z'));
}

export const projectUrl = (slug: string) => `https://devpost.com/software/${encodeURIComponent(slug)}`;

export function ConstellationMap({ projects, stats, ai, intro }: Pick<WrapResultData, 'projects' | 'stats' | 'ai'> & { intro: ReactNode }) {
  const vertical = useSyncExternalStore(subscribe, () => mobile.matches);
  const [selected, setSelected] = useState(0);
  const buttons = useRef(new Map<number, HTMLButtonElement>());
  const map = useRef<HTMLDivElement>(null);
  const hint = useRef<HTMLSpanElement>(null);
  const [{ width, height, reservedAreas }, setMapGeometry] = useState<{ width: number; height: number; reservedAreas: Box[] }>({
    width: 1, height: 1, reservedAreas: [],
  });
  const favorite = stats.mostLiked?.slug;

  const layout = useMemo(() => constellation({ projects, year: stats.year, favorite, width, height, vertical, reservedAreas }),
    [projects, stats.year, favorite, width, height, vertical, reservedAreas]);
  const nodes = layout.stars;
  const hasStars = nodes.length > 0;

  useLayoutEffect(() => {
    const element = map.current;
    if (!element) return;
    const hintElement = hint.current;
    const measure = () => {
      const bounds = element.getBoundingClientRect();
      const caption = hintElement?.getBoundingClientRect();
      const clearance = 8;
      setMapGeometry({
        width: Math.max(1, Math.floor(bounds.width)),
        height: Math.max(1, Math.floor(bounds.height)),
        reservedAreas: caption ? [{
          x: caption.left - bounds.left - clearance, y: caption.top - bounds.top - clearance,
          width: caption.width + 2 * clearance, height: caption.height + 2 * clearance,
        }] : [],
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (hintElement) observer.observe(hintElement);
    return () => observer.disconnect();
  }, [hasStars, vertical]);

  const active = nodes[selected];
  const superlative = ai.superlatives.find(item => item.slug === active?.project.slug)?.line;
  const events = active?.project.hackathons.filter(event => !event.submittedAt || Number(event.submittedAt.slice(0, 4)) === stats.year);
  const teamSize = active?.project.teamSize;

  function move(event: KeyboardEvent<HTMLButtonElement>) {
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown': next = (selected + 1) % nodes.length; break;
      case 'ArrowLeft':
      case 'ArrowUp': next = (selected - 1 + nodes.length) % nodes.length; break;
      case 'Home': next = 0; break;
      case 'End': next = nodes.length - 1; break;
      default: return;
    }
    event.preventDefault();
    setSelected(next);
    buttons.current.get(next)?.focus();
  }

  return (
    <div className="constellation">
      <div className="sky-stage">
        <div className="result-sky">
          <CosmicSky width={vertical ? 390 : 1440} height={vertical ? 850 : 716} vertical={vertical}
            ridgeDepth={vertical ? .57 : 1} id="result-sky" />
        </div>
        <div className="sky-content">
          {intro}
          <figure aria-label="Your constellation" className="constellation-figure">
            {hasStars && <figcaption className="map-heading">
              <span ref={hint}>Choose a star to explore</span><span className="sr-only" id="map-help">. Use the arrow keys to move between stars.</span>
            </figcaption>}
            <div ref={map} className="map">
              {width > 1 && <ConstellationArtwork layout={layout} width={width} height={height} id="result-stars" />}
              {width > 1 && nodes.map(({ project, x, y, radius, winner, favorite: liked, month }, index) => {
                const next = nodes[index + 1];
                const previous = nodes[index - 1];
                const distance = (point: typeof next | undefined) => point ? Math.hypot(x - point.x, y - point.y) : Infinity;
                const size = Math.max(radius * 2 + 6, Math.min(44, distance(previous), distance(next)));
                return (
                  <button ref={element => { if (element) buttons.current.set(index, element); else buttons.current.delete(index); }}
                    key={project.slug} type="button" className="project-star"
                    style={{ left: x, top: y, width: size, height: size }}
                    aria-label={`${project.title}, ${MONTHS[month]}${winner ? ', prize winner' : ''}${liked ? ', most liked' : ''}`}
                    aria-pressed={selected === index} aria-controls="star-detail" aria-describedby="map-help" tabIndex={selected === index ? 0 : -1}
                    onClick={() => setSelected(index)} onKeyDown={move}>
                    <span aria-hidden="true" style={{ width: radius * 2 + 10, height: radius * 2 + 10 }} />
                  </button>
                );
              })}
              {nodes.length === 0 && <p className="map-empty">No dated {stats.year} projects appeared in this Devpost portfolio.</p>}
            </div>
          </figure>
          <p className="sky-stats">{skyStats(stats)}</p>
        </div>
      </div>
      {active && (
        <div className="star-detail" id="star-detail">
          <div className="star-detail-copy" aria-live="polite" aria-atomic="true">
            <p className="eyebrow">{shipDate(active.project.submittedAt)}
              {active.winner && <span> · Prize winner</span>}
              {active.favorite && <span> · Most liked</span>}
            </p>
            <h3><a href={projectUrl(active.project.slug)}>{active.project.title} <span aria-hidden="true">↗</span></a></h3>
            {active.project.tagline && <p>{active.project.tagline}</p>}
            {superlative && <p className="star-superlative">{superlative}</p>}
            {(!!active.project.gallery?.length || active.project.videoUrl) && <div className="star-gallery">
              {!!active.project.gallery?.length && <ul aria-label={`${active.project.title} gallery`}>
                {active.project.gallery.map((image, index) => <li key={image.thumbnail}>
                  <a href={image.full} target="_blank" rel="noopener noreferrer"
                    aria-label={`Open ${image.alt ?? `${active.project.title} screenshot ${index + 1}`} in a new tab`}>
                    <img src={image.thumbnail} alt={image.alt ?? `${active.project.title} screenshot ${index + 1}`}
                      loading="lazy" decoding="async" referrerPolicy="no-referrer"
                      onError={event => { event.currentTarget.closest('li')?.setAttribute('hidden', ''); }} />
                  </a>
                </li>)}
              </ul>}
              {active.project.videoUrl && <a className="star-video" href={active.project.videoUrl} target="_blank" rel="noopener noreferrer">
                <span aria-hidden="true">▶</span> Watch the demo
              </a>}
            </div>}
            {!!active.project.builtWith.length && <ul className="tag-list" aria-label="Built with">
              {active.project.builtWith.map(tag => <li key={tag}>{tag}</li>)}
            </ul>}
            {(!!events?.length || !!teamSize) && <dl className="star-meta">
              {!!events?.length && <div><dt>{events.length === 1 ? 'Hackathon' : 'Hackathons'}</dt>
                <dd>{events.map(event => event.name).join(' · ')}</dd></div>}
              {!!teamSize && <div><dt>Team</dt><dd>{teamSize === 1 ? 'Solo' : `${teamSize} builders`}</dd></div>}
            </dl>}
          </div>
          {nodes.length > 1 && <div className="star-nav">
            <button type="button" aria-label="Previous project" onClick={() => setSelected((selected - 1 + nodes.length) % nodes.length)}>‹</button>
            <span>{selected + 1} / {nodes.length}</span>
            <button type="button" aria-label="Next project" onClick={() => setSelected((selected + 1) % nodes.length)}>›</button>
          </div>}
        </div>
      )}
    </div>
  );
}
