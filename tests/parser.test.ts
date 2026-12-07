import { describe, expect, it } from 'vitest';
import { mergeHistory, parseChallengeSchedule, parseHistory, parseProfile, parseProject } from '../src/server/devpost/parse.ts';
import { scrapePortfolio } from '../src/server/devpost/scrape.ts';
import { fixture } from './helpers.ts';

const now = new Date('2026-12-07T08:30:00Z');

describe('Devpost parser', () => {
  it('reads profile fields and traverses the real second page', () => {
    const first = parseProfile(fixture('profile-Xuefeng-Zhu.html'), 'xuefeng-zhu');
    const second = parseProfile(fixture('profile-Xuefeng-Zhu-page-2.html'), 'Xuefeng-Zhu');
    expect(first.profile).toMatchObject({
      username: 'Xuefeng-Zhu', name: 'Xuefeng Zhu', location: 'United States', followers: 10, totalProjects: 36,
      skills: ['angular.js', 'flask', 'mongodb', 'sql', 'node.js', 'jquery'],
    });
    expect(first.profile.avatarUrl).toMatch(/^https:\/\/.*\/profile\.jpeg$/);
    expect(first.nextPage).toBe(2);
    expect(second.nextPage).toBeNull();
    expect(first.links).toContainEqual({ slug: 'daycloser', likes: 0 });
    expect(second.links.map(link => link.slug)).toContain('browser-history-audit');
    expect(new Set([...first.links, ...second.links].map(link => link.slug)).size).toBe(36);
  });

  it('reads real project details and separates publication from the hackathon deadline', () => {
    const parsed = parseProject(fixture('project-daycloser.html'), { slug: 'daycloser', likes: 0 });
    const { hackathons } = parseHistory(fixture('daycloser-history.json'));
    const merged = mergeHistory(parsed, hackathons, now);
    expect(merged).toMatchObject({
      title: 'DayCloser',
      tagline: expect.stringContaining('paid bookings'),
      likes: 0,
      teamSize: 1,
      teamMembers: [{ username: 'Xuefeng-Zhu', name: 'Xuefeng Zhu' }],
      submittedAt: '2026-11-12T11:44:23-05:00',
      dateSource: 'publication',
      hackathons: [{ name: 'PayPal AI Hackathon', endsAt: '2026-11-12T15:00:00-05:00', submittedAt: null }],
    });
    expect(merged.builtWith).toContain('paypal-server-sdk');
    expect(merged.videoUrl).toBe('https://www.youtube.com/watch?v=GNiuuLHwJGw');
    expect(merged.gallery?.length).toBeGreaterThan(0);
    expect(merged.gallery?.length).toBeLessThanOrEqual(6);
    expect(merged.gallery?.[0]).toEqual({
      thumbnail: 'https://d112y698adiu2z.cloudfront.net/photos/production/software_photos/005/868/391/datas/gallery.jpg',
      full: 'https://d112y698adiu2z.cloudfront.net/photos/production/software_photos/005/868/391/datas/original.jpg',
      alt: 'DayCloser – screenshot 1',
    });
    expect(parseChallengeSchedule(fixture('challenge-paypal.html'))).toEqual({
      startsAt: '2026-10-01T12:15:00.000-04:00', endsAt: '2026-11-12T15:00:00.000-05:00',
    });
  });

  it('extracts the prize name beside the winner badge and retains both hackathons on a multi-entry project', () => {
    const winner = parseProject(fixture('project-browser-history-audit.html'), { slug: 'browser-history-audit', likes: 0 });
    expect(winner.prizes).toEqual(['Third Prize Winner']);
    expect(winner.hackathons[0].prizes).toEqual(winner.prizes);

    const parsed = parseProject(fixture('project-secondshow.html'), { slug: 'secondshow', likes: 0 });
    const { hackathons } = parseHistory(fixture('secondshow-history.json'));
    const project = mergeHistory(parsed, hackathons, now);
    expect(project.hackathons.map(event => event.name)).toEqual([
      'Nebius x NVIDIA Global AI Hackathon', 'Qloo Agentic Hackathon',
    ]);
    expect(project.hackathons.every(event => event.endsAt)).toBe(true);
  });

  it('ignores drafts and stale or malformed timestamps and prefers explicit submissions', () => {
    const project = parseProject(`
      <h1 id="app-title">Project</h1>
      <script id="software-json-ld" type="application/ld+json">{"dateCreated":"2026-02-30"}</script>
      <div class="software-update"><p class="author">Updated the project <time datetime="2026-02-01"></time></p></div>
    `, { slug: 'project', likes: null });
    expect(project.submittedAt).toBeNull();
    expect(project.teamSize).toBeNull();

    const { hackathons, nextPage } = parseHistory(JSON.stringify({
      submissions: [
        { draft: true, submitted_at: '2026-04-01', challenge: { title: 'Draft' } },
        { draft: false, submitted_at: '2026-04-02', challenge: { title: 'Published' } },
      ],
      meta: { page: 1, per_page: 2, total_count: 3 },
    }));
    expect(nextPage).toBe(2);
    expect(mergeHistory(project, hackathons, now)).toMatchObject({
      submittedAt: '2026-04-02', dateSource: 'submission', hackathons: [{ name: 'Published' }],
    });
  });

  it('walks profile pages before scanning up to 40 projects in groups of four', async () => {
    const requested: string[] = [];
    let active = 0;
    let peak = 0;
    const profile = (start: number, count: number, next = '') => `
      <h1 id="portfolio-user-name">Builder <small>(builder)</small></h1>
      <div id="software-entries">${Array.from({ length: count }, (_, i) =>
        `<a href="/software/project-${start + i}" class="link-to-software"></a>`).join('')}</div>
      ${next}
    `;
    const fetcher: typeof fetch = async (request, init) => {
      const url = new URL(String(request));
      active++;
      peak = Math.max(peak, active);
      expect(new Headers(init?.headers).get('user-agent')).toContain('HackWrapped2026');
      requested.push(url.pathname + url.search);
      await Promise.resolve();
      active--;
      if (url.pathname === '/builder') {
        return new Response(url.search
          ? profile(23, 23)
          : profile(0, 23, '<ul class="pagination"><li><a rel="next" href="/builder?page=2">Next</a></li></ul>'));
      }
      return new Response(fixture('project-everedu.html'));
    };
    const data = await scrapePortfolio('builder', { fetcher, delayMs: 0, now });
    expect(requested.slice(0, 2)).toEqual(['/builder', '/builder?page=2']);
    expect(requested).toHaveLength(42);
    expect(peak).toBe(4);
    expect(data.coverage).toMatchObject({ projectsDiscovered: 46, projectsScanned: 40, projectLimitReached: true });
  });

  it('keeps completed projects and reports outstanding projects when the scan reaches its deadline', async () => {
    const profile = `
      <h1 id="portfolio-user-name">Builder <small>(builder)</small></h1>
      <div id="software-entries">${Array.from({ length: 6 }, (_, i) =>
        `<a href="/software/project-${i}" class="link-to-software"></a>`).join('')}</div>
    `;
    const fetcher: typeof fetch = async (request, init) => {
      const { pathname } = new URL(String(request));
      if (pathname === '/builder') return new Response(profile);
      if (pathname === '/software/project-0') return new Response(fixture('project-everedu.html'));
      const signal = init?.signal;
      if (!signal) throw new Error('Expected a timeout signal for project fetches');
      signal.throwIfAborted();
      return new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
    };

    const data = await scrapePortfolio('builder', { fetcher, delayMs: 0, now, projectBudgetMs: 120 });
    expect(data.projects.map(project => project.slug)).toEqual(['project-0']);
    expect(data.coverage).toMatchObject({
      projectsDiscovered: 6,
      projectsScanned: 1,
      projectLimitReached: false,
      unavailableProjects: ['project-1', 'project-2', 'project-3', 'project-4', 'project-5'],
    });
  });
});
