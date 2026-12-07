import { setTimeout as delay } from 'node:timers/promises';
import { WRAP_YEAR } from '../../model.ts';
import type { Hackathon, Portfolio, Project } from '../../model.ts';
import { ApiError } from '../errors.ts';
import { DEVPOST, mergeHistory, parseChallengeSchedule, parseHistory, parseProfile, parseProject } from './parse.ts';
import type { ProjectLink } from './parse.ts';

const MAX_PROJECTS = 40;
const MAX_HISTORY_PAGES = 8;
const USER_AGENT = 'Mozilla/5.0 (compatible; HackWrapped2026/1.0; public Devpost year-in-review)';

export async function scrapePortfolio(
  username: string,
  options: { fetcher?: typeof fetch; delayMs?: number; now?: Date } = {},
): Promise<Portfolio> {
  const { fetcher = fetch, delayMs = 200, now = new Date() } = options;
  const coreBudget = AbortSignal.timeout(43_000);
  const fullBudget = AbortSignal.timeout(46_000);
  let requested = false;

  async function get(path: string, budget = coreBudget) {
    try {
      if (requested) await delay(delayMs, undefined, { signal: budget });
      requested = true;
      let url = new URL(path, DEVPOST);
      const signal = AbortSignal.any([budget, AbortSignal.timeout(3500)]);
      for (let redirects = 0; redirects <= 2; redirects++) {
        const response = await fetcher(url, {
          headers: { 'User-Agent': USER_AGENT },
          redirect: 'manual',
          signal,
        });
        if (response.status === 404 || response.status === 410) return null;
        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location');
          await response.body?.cancel();
          if (!location) break;
          const target = new URL(location, url);
          if (target.origin !== url.origin || target.pathname.toLowerCase() !== url.pathname.toLowerCase()) break;
          url = target;
          continue;
        }
        if (response.status === 429) {
          await response.body?.cancel();
          throw new ApiError(503, 'Devpost is limiting requests. Try again in a minute.', 60);
        }
        if (!response.ok) {
          console.warn('Devpost request failed', { url: url.origin + url.pathname, status: response.status });
          await response.body?.cancel();
          break;
        }
        return await response.text();
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      console.warn('Devpost request interrupted', { path, reason: error instanceof Error ? error.name : undefined });
    }
    throw new ApiError(502, 'Devpost did not return an accessible page. Try again shortly.');
  }

  const firstPage = await get(`/${username}`);
  if (firstPage === null) throw new ApiError(404, 'Devpost profile not found.');
  const { profile, links: firstLinks, nextPage } = parseProfile(firstPage, username);
  const links = new Map(firstLinks.map(link => [link.slug, link]));
  let next = nextPage;
  let lastPage = 1;
  while (next !== null && next > lastPage && links.size < MAX_PROJECTS && lastPage < MAX_PROJECTS) {
    const page = await get(`/${profile.username}?page=${next}`);
    if (!page) throw new ApiError(502, 'A Devpost portfolio page was unavailable.');
    const parsed = parseProfile(page, username);
    lastPage = next;
    next = parsed.nextPage;
    for (const link of parsed.links) links.set(link.slug, link);
  }

  if (links.size === 0 && (profile.totalProjects ?? 0) > 0) {
    throw new ApiError(502, 'Devpost listed projects, but its portfolio markup did not expose project links.');
  }

  const projects: Project[] = [];
  const unavailableProjects: string[] = [];
  const unavailableHistories: string[] = [];

  async function readProject(link: ProjectLink) {
    const html = await get(`/software/${link.slug}`);
    if (!html) return null;
    const project = parseProject(html, link);
    if (project.hackathons.length === 0 && !html.includes('software_submission_history_url')) return project;

    const events: Hackathon[] = [];
    try {
      let page: number | null = 1;
      for (let index = 0; page !== null && index < MAX_HISTORY_PAGES; index++) {
        const history = await get(`/software/${link.slug}/submission_history${page === 1 ? '' : `?page=${page}`}`);
        if (!history) break;
        const result = parseHistory(history);
        events.push(...result.hackathons);
        page = result.nextPage;
      }
      if (page !== null) unavailableHistories.push(link.slug);
    } catch (error) {
      if (coreBudget.aborted || (error instanceof ApiError && error.status === 503)) throw error;
      unavailableHistories.push(link.slug);
    }
    return mergeHistory(project, events, now);
  }

  for (const link of [...links.values()].slice(0, MAX_PROJECTS)) {
    const project = await readProject(link);
    if (project) projects.push(project);
    else unavailableProjects.push(link.slug);
  }

  // The challenge landing page exposes start dates that submission history omits.
  const schedules = new Map<string, ReturnType<typeof parseChallengeSchedule>>();
  const currentEvents = projects.filter(project =>
    project.submittedAt?.startsWith(String(WRAP_YEAR)) ||
    project.hackathons.some(event => event.submittedAt?.startsWith(String(WRAP_YEAR)))).flatMap(project => project.hackathons);
  const scheduleUrls = new Set(currentEvents.filter(event => !event.startsAt || !event.endsAt).flatMap(event => event.url ? [event.url] : []));
  for (const url of scheduleUrls) {
    if (fullBudget.aborted) break;
    try {
      const page = await get(url, fullBudget);
      if (page) schedules.set(url, parseChallengeSchedule(page));
    } catch (error) {
      if (error instanceof ApiError && error.status === 503) break;
    }
  }

  for (const project of projects) {
    project.hackathons = project.hackathons.map(event => {
      const schedule = event.url ? schedules.get(event.url) : null;
      return { ...event, startsAt: event.startsAt ?? schedule?.startsAt ?? null, endsAt: event.endsAt ?? schedule?.endsAt ?? null };
    });
  }

  const eventsWithMissingDates = [...new Set(currentEvents
    .filter(event => {
      const schedule = event.url ? schedules.get(event.url) : null;
      return !(event.startsAt ?? schedule?.startsAt) || !(event.endsAt ?? schedule?.endsAt);
    }).map(event => event.name))].sort();

  return {
    profile,
    projects,
    coverage: {
      projectsDiscovered: Math.max(links.size, profile.totalProjects ?? 0),
      projectsScanned: projects.length,
      projectLimitReached: links.size > MAX_PROJECTS || (links.size >= MAX_PROJECTS && next !== null),
      unavailableProjects,
      undatedProjects: projects.filter(project => !project.submittedAt).map(project => project.slug),
      unavailableHistories,
      hackathonsMissingDates: eventsWithMissingDates,
    },
  };
}
