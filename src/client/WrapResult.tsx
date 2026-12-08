import { useEffect, useRef, useState } from 'react';
import { ArchetypeSeal } from '../CelestialMarks.tsx';
import { countLabel, plural } from '../wrap-stats.ts';
import type { WrapResultData } from './api.ts';
import { ConstellationMap, projectUrl, shipDate } from './ConstellationMap.tsx';
import { ShareSection } from './ShareSection.tsx';
import { SkyField, Spark, Star } from './Sky.tsx';

const month = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' });
const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 0 });

function statsInOrder(stats: WrapResultData['stats']) {
  const { solo, team, unknown, soloShare } = stats.soloVsTeam;
  return [
    { label: stats.projectCount === 1 ? 'Project shipped' : 'Projects shipped', value: stats.projectCount },
    { label: stats.hackathonCount === 1 ? 'Hackathon' : 'Hackathons', value: stats.hackathonCount },
    { label: countLabel(stats.prizeCount, 'Trophy won', 'Trophies won'), value: stats.prizeCount, detail: `Across ${plural(stats.winningProjects, 'project')}` },
    { label: 'Solo share', value: soloShare === null ? '—' : percent.format(soloShare), detail:
      soloShare === null ? 'No recorded team sizes' : `${solo} solo · ${team} on a team${unknown ? ` · ${unknown} unknown` : ''}` },
    { label: 'Busiest month', value: stats.busiestMonth ? month.format(new Date(`${stats.busiestMonth.month}-01T00:00:00Z`)) : '—',
      detail: stats.busiestMonth ? plural(stats.busiestMonth.count, 'project') : undefined },
    { label: 'Longest streak', value: stats.longestStreakWeeks, detail: stats.longestStreakWeeks === 1 ? 'week' : 'consecutive weeks' },
  ];
}

export function WrapResult({ wrap, copyUpdated }: { wrap: WrapResultData; copyUpdated?: boolean }) {
  const { ai, coverage, profile, projects, stats } = wrap;
  const title = useRef<HTMLHeadingElement>(null);
  const incomplete = coverage.projectLimitReached || coverage.unavailableProjects.length > 0 || coverage.undatedProjects.length > 0;
  const copyFade = copyUpdated ? ' copy-updated' : '';

  useEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
    document.title = `${profile.name || profile.username} · Hack Wrapped ${stats.year}`;
    return () => { document.title = 'Hack Wrapped 2026'; };
  }, [profile.name, profile.username, stats.year]);

  return (
    <main id="main" className="results" tabIndex={-1}>
      <section className="result-hero" aria-labelledby="result-title">
        <ConstellationMap projects={projects} stats={stats} ai={ai} intro={
          <div className="result-intro">
            <div>
              <p className="eyebrow"><Spark /> @{profile.username}</p>
              <h1 id="result-title" ref={title} tabIndex={-1}>Your {stats.year} Sky</h1>
              <p className="result-name">{profile.name || profile.username}’s Devpost year in review</p>
            </div>
            <div className={`archetype${copyFade}`}>
              <ArchetypeSeal name={ai.archetype.name} size={96} className="archetype-seal" />
              <div>
                <p className="eyebrow">Your archetype</p>
                <h2>{ai.archetype.name}</h2>
                <p>{ai.archetype.description}</p>
              </div>
            </div>
          </div>
        } />
      </section>

      <section className="story-section numbers" aria-labelledby="numbers-heading">
        <p className="eyebrow"><Spark /> The year in numbers</p>
        <h2 id="numbers-heading">What you shipped.</h2>
        <dl className="stats-grid">
          {statsInOrder(stats).map(({ label, value, detail }) => <div className="stat" key={label}>
            <dt>{label}</dt><dd>{value}{detail && <small>{detail}</small>}</dd>
          </div>)}
        </dl>
        {stats.topBuiltWith.length > 0 && <div className="top-tags">
          <h3>Top technologies</h3>
          <ul className="tag-list">
            {stats.topBuiltWith.map(({ tag, count }) => <li key={tag}>{tag} <span aria-label={plural(count, 'project')}>{count}</span></li>)}
          </ul>
        </div>}
        {(incomplete || stats.estimatedSubmissionDates > 0) && <p className="coverage-note">
          {incomplete && 'Some public projects could not be scanned or dated. '}
          {stats.estimatedSubmissionDates > 0 && `${plural(stats.estimatedSubmissionDates, 'project')} with estimated submission dates.`}
        </p>}
      </section>

      {(stats.firstShip || stats.lastShip || stats.mostLiked) && (
        <section className="story-section highlights" aria-labelledby="highlights-heading">
          <p className="eyebrow"><Spark /> Project highlights</p>
          <h2 id="highlights-heading">The stars that stood out.</h2>
          <div className="highlight-grid">
            {([
              ['First ship', stats.firstShip],
              ['Last ship', stats.lastShip],
              ['Most liked', stats.mostLiked],
            ] satisfies [string, typeof stats.firstShip | typeof stats.mostLiked][]).map(([label, project]) => project && (
              <article className="highlight" key={label}>
                <Star />
                <p className="eyebrow">{label}</p>
                <h3><a href={projectUrl(project.slug)}>{project.title} <span aria-hidden="true">↗</span></a></h3>
                <p>{'likes' in project ? plural(project.likes, 'like') : shipDate(project.submittedAt)}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="story-section letter" aria-labelledby="letter-heading">
        <SkyField />
        <div className="letter-content">
          <Spark className="section-spark" />
          <h2 id="letter-heading">A note on your {stats.year}.</h2>
          <p className="letter-greeting">Dear {profile.name || profile.username},</p>
          <LetterQuote text={ai.yearInOneSentence} className={`letter-quote${copyFade}`} />
          <ol className={`letter-chapters${copyFade}`} aria-label="Chapters of your year">{ai.chapters.map((chapter, index) =>
            <li key={index}><span>{['I', 'II', 'III'][index]}</span>{chapter}</li>)}</ol>
          <p className={`letter-signoff${copyFade}`}>Hack Wrapped{ai.source === 'gateway' && ' · Written with AI'}</p>
        </div>
      </section>

      <ShareSection id={wrap.id} username={profile.username} copyVersion={ai.source} />
    </main>
  );
}

const QUOTE_PREVIEW = 180;

function LetterQuote({ text, className }: { text: string; className: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > QUOTE_PREVIEW;
  const cut = text.lastIndexOf(' ', QUOTE_PREVIEW);
  const preview = long ? `${text.slice(0, cut > 0 ? cut : QUOTE_PREVIEW).replace(/[\s,;:—-]+$/, '')}…` : text;
  return (
    <>
      <p className={className}>{expanded || !long ? text : preview}</p>
      {long && (
        <button type="button" className="letter-more" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}
    </>
  );
}
