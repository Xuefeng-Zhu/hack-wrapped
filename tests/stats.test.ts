import { expect, it } from 'vitest';
import { summarizePortfolio } from '../src/server/stats.ts';
import { portfolio, project } from './helpers.ts';

it('counts distinct hackathons and tags, calendar months and rolling Monday-to-Sunday streaks', () => {
  const event = { name: 'Round one', url: 'https://round.devpost.com/', startsAt: null, endsAt: null, submittedAt: null, prizes: [] };
  const data = portfolio([
    project('late', '2026-02-02T20:00:00-05:00', { teamSize: null, likes: 2, builtWith: ['Zig'] }),
    project('old', '2025-12-30'),
    project('first', '2026-01-25T23:30:00-08:00', { builtWith: ['TypeScript', 'typescript'], likes: 2, hackathons: [{ ...event, prizes: ['First'] }] }),
    project('middle', '2026-01-26', { teamSize: 2, likes: 1, builtWith: ['typescript', 'React'], hackathons: [event], dateSource: 'publication' }),
    project('same-week', '2026-02-03', { builtWith: ['React', 'Go', 'SQL', 'Rust'] }),
    project('older', '2015-01-01'),
    project('unknown', '2026-02-10', { submittedAt: null }),
  ]);
  const { stats, projects } = summarizePortfolio(data);
  expect(projects.map(item => item.slug)).toEqual(['first', 'middle', 'late', 'same-week']);
  expect(stats).toMatchObject({
    projectCount: 4,
    previousYear: { year: 2025, projectCount: 1, difference: 3 },
    hackathonCount: 1,
    prizeCount: 1,
    winningProjects: 1,
    topBuiltWith: [
      { tag: 'react', count: 2 }, { tag: 'typescript', count: 2 },
      { tag: 'go', count: 1 }, { tag: 'rust', count: 1 }, { tag: 'sql', count: 1 },
    ],
    soloVsTeam: { solo: 2, team: 1, unknown: 1, soloShare: 2 / 3 },
    busiestMonth: { month: '2026-01', count: 2 },
    longestStreakWeeks: 3,
    firstShip: { slug: 'first' },
    lastShip: { slug: 'same-week' },
    mostLiked: { slug: 'first', likes: 2 },
    estimatedSubmissionDates: 1,
  });
  expect(stats.timeline).toHaveLength(12);
  expect(stats.timeline[1]).toEqual({ month: '2026-02', count: 2, projectSlugs: ['late', 'same-week'] });
});

it('handles an empty year and a project with explicit submissions in two different years', () => {
  const empty = summarizePortfolio(portfolio([])).stats;
  expect(empty).toMatchObject({ busiestMonth: null, firstShip: null, lastShip: null, mostLiked: null, longestStreakWeeks: 0 });
  const event = { name: 'Later', url: null, startsAt: null, endsAt: null, submittedAt: '2026-10-04', prizes: [] };
  const result = summarizePortfolio(portfolio([project('repeat', '2025-10-04', {
    hackathons: [{ ...event, name: 'Earlier', submittedAt: '2025-10-04' }, event],
  })]));
  expect(result.stats).toMatchObject({ projectCount: 1, hackathonCount: 1, previousYear: { projectCount: 1 } });
});
