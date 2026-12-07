import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { KeyboardEvent } from 'react';
import { constellation, monthPosition, MONTHS } from '../constellation.ts';
import type { WrapResultData } from './api.ts';
import { SkyField, Star } from './Sky.tsx';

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

export function ConstellationMap({ projects, stats, ai }: Pick<WrapResultData, 'projects' | 'stats' | 'ai'>) {
  const vertical = useSyncExternalStore(subscribe, () => mobile.matches);
  const [selected, setSelected] = useState(0);
  const buttons = useRef(new Map<number, HTMLButtonElement>());
  const favorite = stats.mostLiked?.slug;
  const nodes = useMemo(() => constellation({ projects, year: stats.year, favorite, vertical }),
    [projects, stats.year, favorite, vertical]);
  const active = nodes[selected];
  const points = nodes.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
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
    <figure className="constellation" aria-labelledby="constellation-title">
      <figcaption className="map-heading">
        <h2 id="constellation-title">Your constellation</h2>
        {nodes.length > 0 && <span>
          Choose a star to explore<span className="sr-only" id="map-help">. Use the arrow keys to move between stars.</span>
        </span>}
      </figcaption>
      <div className={`map ${vertical ? 'map--vertical' : ''}`}>
        <SkyField />
        <svg className="map-lines" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
          {MONTHS.map((month, index) => {
            const position = monthPosition(index);
            return <line key={month} x1={vertical ? 0 : position} x2={vertical ? 100 : position}
              y1={vertical ? position : 0} y2={vertical ? position : 100} vectorEffect="non-scaling-stroke" />;
          })}
          <polyline points={points} fill="none" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="map-months" aria-hidden="true">
          {MONTHS.map((month, index) => <span key={month} style={vertical ? { top: `${monthPosition(index)}%` } : { left: `${monthPosition(index)}%` }}>{month}</span>)}
        </div>
        {nodes.map(({ project, x, y, dense, winner, favorite: liked, month }, index) => (
          <button ref={element => { if (element) buttons.current.set(index, element); else buttons.current.delete(index); }}
            key={project.slug} type="button"
            className={`project-star${winner || liked ? ' project-star--bright' : ''}${dense ? ' project-star--dense' : ''}`}
            style={{ left: `${x}%`, top: `${y}%` }}
            aria-label={`${project.title}, ${MONTHS[month]}${winner ? ', prize winner' : ''}${liked ? ', most liked' : ''}`}
            aria-pressed={selected === index} aria-controls="star-detail" aria-describedby="map-help" tabIndex={selected === index ? 0 : -1}
            onClick={() => setSelected(index)} onKeyDown={move}>
            <Star />
            {selected === index && <span aria-hidden="true" className={`star-label ${x > 63 ? 'star-label--left' : ''}`}>
              {project.title}
            </span>}
          </button>
        ))}
        {nodes.length === 0 && <p className="map-empty">No dated {stats.year} projects appeared in this Devpost portfolio.</p>}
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
    </figure>
  );
}
