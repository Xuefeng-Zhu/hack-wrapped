import { load } from 'cheerio';
import { z } from 'zod';
import type { GalleryImage, Hackathon, Profile, Project } from '../../model.ts';

export const DEVPOST = 'https://devpost.com';
export const usernamePattern = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const slugPattern = /^[a-z0-9][a-z0-9_-]{0,199}$/i;

const clean = (value: string | undefined) => value?.replace(/\s+/g, ' ').trim() || null;
const unique = (values: string[]) => [...new Map(values.map(value => [value.toLowerCase(), value])).values()];
const compact = <T>(values: (T | null | undefined)[]) => values.filter(value => value != null);

function httpsUrl(href?: string | null) {
  if (!href) return null;
  try {
    const url = new URL(href, DEVPOST);
    return url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

function parseCount(text?: string | null) {
  const digits = text?.match(/\b[\d,]+\b/)?.[0].replaceAll(',', '');
  if (!digits) return null;
  const count = Number(digits);
  return Number.isSafeInteger(count) ? count : null;
}

function parseDate(value?: string | null) {
  if (!value || !/^(?:\d{4}-\d{2}-\d{2})(?:T|$)/.test(value) || !z.iso.date().safeParse(value.slice(0, 10)).success) return null;
  return Number.isFinite(Date.parse(value)) ? value : null;
}

function userFromUrl(href?: string | null) {
  const url = httpsUrl(href);
  const name = url?.pathname.replace(/^\/|\/$/g, '');
  return url?.origin === DEVPOST && name && usernamePattern.test(name) ? name : null;
}

const GALLERY_LIMIT = 6;
const imageHosts = /(^|\.)cloudfront\.net$|(^|\.)devpost\.com$|(^|\.)amazonaws\.com$/i;

function galleryUrl(href?: string | null) {
  if (!href) return null;
  try {
    const url = new URL(href, 'https://devpost.com');
    if (url.protocol === 'http:' && !href.startsWith('//')) return null;
    url.protocol = 'https:';
    return imageHosts.test(url.hostname) && !/placeholder/i.test(url.pathname) ? url.href : null;
  } catch {
    return null;
  }
}

function youtubeUrl(src?: string | null) {
  const id = src?.match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]{6,20})/)?.[1];
  return id ? `https://www.youtube.com/watch?v=${id}` : null;
}

export interface ProjectLink {
  slug: string;
  likes: number | null;
}

export function parseProfile(html: string, username: string) {
  const $ = load(html);
  const heading = $('#portfolio-user-name').first();
  const name = clean(heading.clone().children('small').remove().end().text());
  if (!name) throw new Error('Devpost profile markup was not recognized.');

  const canonical = clean(heading.find('small').text())?.replace(/^\(|\)$/g, '');
  const profile: Profile = {
    username: canonical && usernamePattern.test(canonical) && canonical.toLowerCase() === username.toLowerCase()
      ? canonical
      : username,
    name,
    avatarUrl: httpsUrl($('#portfolio-user-photo img').first().attr('src'))?.href ?? null,
    location: clean($('#portfolio-user-links li').has('.ss-location').first().text()),
    skills: unique(compact($('.portfolio-tags .cp-tag').map((_, el) => clean($(el).text())).get())),
    followers: parseCount($('[data-followers-tab] .totals').first().text()),
    totalProjects: parseCount($('#portfolio-navigation li').filter((_, el) =>
      /\bprojects?\s*$/i.test($(el).text().trim())).first().find('.totals').text()),
  };

  const links = new Map<string, ProjectLink>();
  $('#software-entries a.link-to-software, #software-entries a.block-wrapper-link').each((_, el) => {
    const url = httpsUrl($(el).attr('href'));
    const slug = url?.pathname.match(/^\/software\/([^/]+)\/?$/)?.[1];
    if (url?.origin !== DEVPOST || !slug || !slugPattern.test(slug)) return;
    links.set(slug, {
      slug,
      likes: parseCount($(el).find('.like-count, [data-count="like"]').first().text()),
    });
  });

  const nextUrl = httpsUrl($('.pagination a[rel="next"]').first().attr('href'));
  const page = Number(nextUrl?.searchParams.get('page'));
  const nextPage = userFromUrl(nextUrl?.href)?.toLowerCase() === username.toLowerCase()
    && Number.isSafeInteger(page) && page > 1 ? page : null;
  return { profile, links: [...links.values()], nextPage };
}

const personSchema = z.object({ name: z.string().optional(), url: z.string().optional() });
const structuredProject = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  dateCreated: z.string().optional(),
  datePublished: z.string().optional(),
  dateSubmitted: z.string().optional(),
  keywords: z.union([z.array(z.string()), z.string()]).optional(),
  author: z.union([z.array(personSchema), personSchema]).optional(),
});

function readJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function awards(values: string[]) {
  const names = unique(values);
  return names.length > 1 ? names.filter(name => !/^winners?$/i.test(name)) : names;
}

function challengeUrl(href?: string | null) {
  const url = httpsUrl(href);
  if (!url || !(url.hostname === 'devpost.com' || url.hostname.endsWith('.devpost.com'))) return null;
  url.search = '';
  url.hash = '';
  return url.href;
}

export function parseProject(html: string, link: ProjectLink): Project {
  const $ = load(html);
  const embedded = structuredProject.safeParse(readJson($('#software-json-ld').text()));
  const data = embedded.success ? embedded.data : undefined;
  const title = clean($('#app-title').text()) ?? clean(data?.name)
    ?? clean($('meta[property="og:title"]').attr('content'));
  if (!title || !($('#app-title').length || data?.name)) {
    throw new Error(`Devpost project markup was not recognized for ${link.slug}.`);
  }

  const members = new Map<string, Project['teamMembers'][number]>();
  const addMember = (href?: string, displayName?: string | null) => {
    const username = userFromUrl(href);
    if (username) members.set(username.toLowerCase(), { username, name: displayName ?? username });
  };
  $('#app-team .software-team-member, #app-team [itemprop="member"]').each((_, el) => {
    const element = $(el);
    const profileLink = element.find('a.user-profile-link').first();
    const name = element.find('a.user-profile-link').toArray().map(a => clean($(a).text())).find(Boolean);
    addMember(profileLink.attr('href'), name ?? clean(profileLink.find('img').attr('alt')));
  });
  const authors = data?.author ? [data.author].flat() : [];
  for (const author of authors) {
    const username = userFromUrl(author.url);
    if (username && !members.has(username.toLowerCase())) addMember(author.url, clean(author.name));
  }

  const hackathons: Hackathon[] = [];
  $('#submissions .software-list-with-thumbnail > li, #submissions [data-hackathon]').each((_, el) => {
    const entry = $(el);
    const anchor = entry.find('.software-list-content p a, a[data-hackathon-name]').first();
    const name = clean(anchor.text());
    if (!name) return;
    hackathons.push({
      name,
      url: challengeUrl(anchor.attr('href')),
      startsAt: parseDate(entry.find('[data-start-date]').first().attr('data-start-date')),
      endsAt: parseDate(entry.find('[data-end-date]').first().attr('data-end-date')),
      submittedAt: parseDate(entry.find('time[itemprop="dateSubmitted"], time[data-submitted-at]').first().attr('datetime')),
      prizes: awards(compact(entry.find('.prize, .winner, .winner-badge, [data-prize]').map((_, node) => {
        const badge = $(node);
        const awardName = badge.is('.winner') && badge.parent().is('li')
          ? clean(badge.parent().clone().find('.winner').remove().end().text())
          : null;
        return clean(badge.attr('data-prize')) ?? clean(badge.attr('title')) ?? awardName ?? clean(badge.text());
      }).get())),
    });
  });

  const tags = compact($('#built-with .cp-tag, #built-with li').map((_, el) => clean($(el).text())).get());
  const keywords = typeof data?.keywords === 'string' ? data.keywords.split(',') : data?.keywords ?? [];
  const submission = parseDate(data?.dateSubmitted)
    ?? parseDate($('time[itemprop="dateSubmitted"], time[data-submitted-at]').first().attr('datetime'));
  const started = $('.software-update .author').filter((_, el) => /\bstarted this project\b/i.test($(el).text()));
  const published = parseDate(data?.datePublished) ?? parseDate(started.first().find('time').attr('datetime'));
  const created = parseDate(data?.dateCreated);
  const likes = parseCount($('.like-counts, [data-count="like"], .like-count').first().text())
    ?? link.likes ?? ($('.like-counts').length ? 0 : null);
  const gallery: GalleryImage[] = [];
  const seen = new Set<string>();
  $('#gallery li').each((_, el) => {
    if (gallery.length >= GALLERY_LIMIT) return;
    const item = $(el);
    const img = item.find('img').first();
    const thumbnail = galleryUrl(img.attr('src') ?? img.attr('data-src'));
    if (!thumbnail || seen.has(thumbnail)) return;
    seen.add(thumbnail);
    gallery.push({ thumbnail, full: galleryUrl(item.find('a[data-lightbox], a').first().attr('href')) ?? thumbnail, alt: clean(img.attr('alt')) });
  });
  const videoUrl = youtubeUrl($('#gallery iframe').first().attr('src'));
  return {
    slug: link.slug,
    title,
    tagline: clean($('#app-title').siblings('.large').first().text()) ?? clean(data?.description)
      ?? clean($('meta[property="og:description"]').attr('content')),
    hackathons,
    builtWith: unique(compact((tags.length ? tags : keywords).map(clean))),
    prizes: awards(hackathons.flatMap(item => item.prizes)),
    likes,
    teamMembers: [...members.values()],
    teamSize: members.size || null,
    submittedAt: submission ?? published ?? created,
    dateSource: submission ? 'submission' : published ? 'publication' : created ? 'creation' : null,
    gallery,
    videoUrl,
  };
}

const historySchema = z.object({
  submissions: z.array(z.object({
    draft: z.boolean().optional(),
    submitted_at: z.string().nullish(),
    challenge: z.object({
      title: z.string(),
      url: z.string().nullish(),
      submissions_start_at: z.string().nullish(),
      submissions_end_at: z.string().nullish(),
    }),
  })),
  meta: z.object({ page: z.number(), per_page: z.number().positive(), total_count: z.number() }).optional(),
});

export function parseHistory(text: string) {
  const data = historySchema.parse(readJson(text));
  return {
    hackathons: data.submissions.filter(item => item.draft !== true).map(({ challenge, submitted_at }): Hackathon => ({
      name: clean(challenge.title) ?? challenge.title,
      url: challengeUrl(challenge.url),
      startsAt: parseDate(challenge.submissions_start_at),
      endsAt: parseDate(challenge.submissions_end_at),
      submittedAt: parseDate(submitted_at),
      prizes: [],
    })),
    nextPage: data.meta && data.meta.page * data.meta.per_page < data.meta.total_count ? data.meta.page + 1 : null,
  };
}

export function mergeHistory(project: Project, history: Hackathon[], now: Date): Project {
  const hackathons = [...project.hackathons];
  for (const entry of history) {
    const index = hackathons.findIndex(hackathon =>
      (entry.url && hackathon.url === entry.url) || hackathon.name.toLowerCase() === entry.name.toLowerCase());
    if (index < 0) {
      hackathons.push(entry);
      continue;
    }
    const current = hackathons[index];
    hackathons[index] = {
      ...current,
      url: current.url ?? entry.url,
      startsAt: entry.startsAt ?? current.startsAt,
      endsAt: entry.endsAt ?? current.endsAt,
      submittedAt: entry.submittedAt ?? current.submittedAt,
    };
  }

  const earliest = (dates: (string | null)[]) => compact(dates)
    .filter(date => Date.parse(date) <= now.getTime())
    .sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;
  const exact = earliest(hackathons.map(item => item.submittedAt));
  const deadline = earliest(hackathons.map(item => item.endsAt));
  return {
    ...project,
    hackathons,
    submittedAt: project.dateSource === 'submission' ? project.submittedAt : exact ?? project.submittedAt ?? deadline,
    dateSource: project.dateSource === 'submission' || exact ? 'submission' : project.dateSource ?? (deadline ? 'deadline' : null),
  };
}

export function parseChallengeSchedule(html: string) {
  const $ = load(html);
  const schema = z.object({
    '@type': z.union([z.string(), z.array(z.string())]),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
  });
  for (const node of $('script[type="application/ld+json"]').toArray()) {
    const data = schema.safeParse(readJson($(node).text()));
    if (data.success && [data.data['@type']].flat().includes('Event')) {
      return { startsAt: parseDate(data.data.startDate), endsAt: parseDate(data.data.endDate) };
    }
  }
  return null;
}
