import { WRAP_YEAR } from '../model.ts';
import type { Portfolio, Project } from '../model.ts';

const DAY = 86_400_000;
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const byText = (a: string, b: string) => compare(a.toLowerCase(), b.toLowerCase()) || compare(a, b);
const sortedText = (items: string[]) => [...items].sort(byText);

function projectForYear(project: Project, year: number) {
  const exact = project.hackathons.flatMap(hackathon =>
    hackathon.submittedAt && Number(hackathon.submittedAt.slice(0, 4)) === year ? [hackathon.submittedAt] : []);
  if (Number(project.submittedAt?.slice(0, 4)) === year && project.submittedAt) {
    if (project.dateSource === 'submission' || exact.length === 0) return [{ ...project, submittedAt: project.submittedAt }];
  }
  const submittedAt = exact.sort(compare)[0];
  return submittedAt ? [{ ...project, submittedAt, dateSource: 'submission' as const }] : [];
}

export function summarizePortfolio(portfolio: Portfolio, year = WRAP_YEAR) {
  const projects = portfolio.projects.flatMap(project => projectForYear(project, year)).map(project => ({
    ...project,
    builtWith: sortedText(project.builtWith),
    prizes: sortedText(project.prizes),
    teamMembers: [...project.teamMembers].sort((a, b) => byText(a.username, b.username)),
    hackathons: project.hackathons
      .map(hackathon => ({ ...hackathon, prizes: sortedText(hackathon.prizes) }))
      .sort((a, b) => byText(a.url ?? a.name, b.url ?? b.name)),
  })).sort((a, b) => compare(a.submittedAt.slice(0, 10), b.submittedAt.slice(0, 10)) ||
    Date.parse(a.submittedAt) - Date.parse(b.submittedAt) || compare(a.slug, b.slug));

  const projectCount2025 = portfolio.projects.filter(project => projectForYear(project, year - 1).length > 0).length;
  const timeline = Array.from({ length: 12 }, (_, index) => ({
    month: `${year}-${String(index + 1).padStart(2, '0')}`,
    count: 0,
    projectSlugs: [] as string[],
  }));
  const tagCounts = new Map<string, number>();
  const hackathons = new Set<string>();
  let prizeCount = 0;
  let winningProjects = 0;
  let solo = 0;
  let team = 0;
  let mostLiked: { slug: string; title: string; likes: number } | null = null;
  let longestStreakWeeks = 0;
  let streak = 0;
  let previousWeek: number | null = null;
  let estimatedSubmissionDates = 0;

  for (const project of projects) {
    const date = project.submittedAt.slice(0, 10);
    const month = timeline[Number(date.slice(5, 7)) - 1];
    month.count++;
    month.projectSlugs.push(project.slug);
    if (project.dateSource !== 'submission') estimatedSubmissionDates++;
    if (project.teamSize === 1) solo++;
    if (project.teamSize !== null && project.teamSize > 1) team++;
    if (project.likes !== null && (mostLiked === null || project.likes > mostLiked.likes)) {
      mostLiked = { slug: project.slug, title: project.title, likes: project.likes };
    }

    for (const tag of new Set(project.builtWith.map(tag => tag.toLowerCase()))) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }

    let projectPrizes = 0;
    for (const hackathon of project.hackathons) {
      if (hackathon.submittedAt && Number(hackathon.submittedAt.slice(0, 4)) !== year) continue;
      hackathons.add((hackathon.url ?? hackathon.name).toLowerCase());
      projectPrizes += hackathon.prizes.length;
    }
    if (project.hackathons.length === 0) projectPrizes = project.prizes.length;
    prizeCount += projectPrizes;
    if (projectPrizes > 0) winningProjects++;

    // Jan 5, 1970 was a Monday. Compute weeks from the calendar date shown by Devpost.
    const week = Math.floor((Date.parse(date) / DAY - 4) / 7);
    if (week !== previousWeek) {
      streak = previousWeek !== null && week === previousWeek + 1 ? streak + 1 : 1;
      longestStreakWeeks = Math.max(longestStreakWeeks, streak);
      previousWeek = week;
    }
  }

  const busiest = [...timeline].sort((a, b) => b.count - a.count)[0];
  const ship = (project?: typeof projects[number]) => project
    ? { slug: project.slug, title: project.title, submittedAt: project.submittedAt }
    : null;
  const stats = {
    year,
    projectCount: projects.length,
    previousYear: { year: year - 1, projectCount: projectCount2025, difference: projects.length - projectCount2025 },
    hackathonCount: hackathons.size,
    prizeCount,
    winningProjects,
    topBuiltWith: [...tagCounts].sort(([a, countA], [b, countB]) => countB - countA || compare(a, b))
      .slice(0, 5).map(([tag, count]) => ({ tag, count })),
    soloVsTeam: { solo, team, unknown: projects.length - solo - team, soloShare: solo + team ? solo / (solo + team) : null },
    busiestMonth: busiest.count ? { month: busiest.month, count: busiest.count } : null,
    longestStreakWeeks,
    firstShip: ship(projects[0]),
    lastShip: ship(projects.at(-1)),
    mostLiked,
    estimatedSubmissionDates,
    timeline,
  };
  return {
    profile: { ...portfolio.profile, skills: sortedText(portfolio.profile.skills) },
    projects,
    coverage: {
      ...portfolio.coverage,
      unavailableProjects: sortedText(portfolio.coverage.unavailableProjects),
      unavailableHistories: sortedText(portfolio.coverage.unavailableHistories),
      undatedProjects: sortedText(portfolio.coverage.undatedProjects),
      hackathonsMissingDates: sortedText(portfolio.coverage.hackathonsMissingDates),
    },
    stats,
  };
}

export type WrapData = ReturnType<typeof summarizePortfolio>;
