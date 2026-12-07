import type { Project } from './model.ts';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

type SkyProject = Pick<Project, 'submittedAt' | 'slug' | 'title' | 'prizes' | 'likes'> & {
  hackathons: readonly Pick<Project['hackathons'][number], 'submittedAt' | 'prizes'>[];
};
type Point = { x: number; y: number };
export type Box = Point & { width: number; height: number };
type SkySize = { width: number; height: number; vertical: boolean };
type Label = Box & { slug: string; title: string; align: 'left' | 'center' | 'right' };

export function skySeed(value: string) {
  let seed = 2166136261;
  for (const character of value) seed = Math.imul(seed ^ (character.codePointAt(0) ?? 0), 16777619);
  return seed >>> 0;
}

function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function intersects(a: Box, b: Box) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

// A conservative estimate of the Cormorant advance widths, used by both renderers.
function fitLabel(title: string, maxWidth: number, fontSize: number) {
  const letters = Array.from(title, character => ({
    character,
    width: fontSize * ('ilI.,:!| '.includes(character) ? .29 :
      'MW@%&mw…'.includes(character) ? .83 : /[A-Z0-9]/.test(character) ? .66 :
        /[a-z()-]/.test(character) ? .52 : 1.04),
  }));
  const fullWidth = letters.reduce((total, letter) => total + letter.width, 0);
  if (fullWidth <= maxWidth) return { title, width: fullWidth };

  let width = 0;
  let text = '';
  for (const letter of letters) {
    if (width + letter.width > maxWidth - fontSize) break;
    width += letter.width;
    text += letter.character;
  }
  return { title: text.trimEnd() + '…', width: width + fontSize };
}

function traceStars(stars: Point[]) {
  const first = stars[0];
  if (!first) return { path: '', samples: [] };

  let path = `M ${first.x} ${first.y}`;
  const samples = [first];
  for (let i = 1; i < stars.length; i++) {
    const start = stars[i - 1];
    const end = stars[i];
    const before = stars[i - 2] ?? start;
    const after = stars[i + 1] ?? end;
    const controlA = { x: start.x + (end.x - before.x) / 7, y: start.y + (end.y - before.y) / 7 };
    const controlB = { x: end.x - (after.x - start.x) / 7, y: end.y - (after.y - start.y) / 7 };
    path += ` C ${controlA.x} ${controlA.y} ${controlB.x} ${controlB.y} ${end.x} ${end.y}`;
    const steps = Math.ceil(Math.hypot(end.x - start.x, end.y - start.y) / 4);
    for (let step = 1; step <= steps; step++) {
      const t = step / steps;
      const u = 1 - t;
      samples.push({
        x: u ** 3 * start.x + 3 * u ** 2 * t * controlA.x + 3 * u * t ** 2 * controlB.x + t ** 3 * end.x,
        y: u ** 3 * start.y + 3 * u ** 2 * t * controlA.y + 3 * u * t ** 2 * controlB.y + t ** 3 * end.y,
      });
    }
  }
  return { path, samples };
}

export function constellation<T extends SkyProject>({
  projects, year, favorite, width, height, vertical, reservedAreas = [],
}: SkySize & { projects: readonly T[]; year: number; favorite?: string; reservedAreas?: readonly Box[] }) {
  const yearStart = Date.UTC(year, 0, 1);
  const yearLength = Date.UTC(year + 1, 0, 1) - yearStart;
  const dated = projects.flatMap(project => {
    const date = Date.parse(project.submittedAt?.slice(0, 10) ?? '');
    return date >= yearStart && date < yearStart + yearLength ? [{ project, date }] : [];
  }).sort((a, b) => a.date - b.date || a.project.slug.localeCompare(b.project.slug, 'en'));
  const seed = skySeed(dated.map(({ project, date }) => `${project.slug}:${date}`).join('|'));
  const random = seededRandom(seed);
  const phase = (random() - .5) * .56;
  const maxLikes = Math.max(1, ...dated.map(({ project }) => project.likes ?? 0));
  const scale = vertical ? Math.max(.82, width / 380) : Math.max(.83, Math.min(width / 720, 1.23));
  const fontSize = (vertical ? 15 : 18) * scale;
  const stars = dated.map(({ project, date }, index) => {
    const rank = dated.length > 1 ? index / (dated.length - 1) : .5;
    const elapsed = (date - yearStart) / yearLength;
    const time = .84 * rank + .16 * elapsed;
    const drift = (random() - .5) * .063 + Math.sin(rank * 17 + phase) * .028;
    const lane = vertical
      ? .50 + .22 * Math.sin(time * 2.85 * Math.PI - .55 + phase) + drift
      : .56 + .24 * Math.sin(time * 2.20 * Math.PI + .27 + phase) - .14 * time + drift;
    // Match the yearly prize rollup for projects entered in several years.
    const winner = project.hackathons.length
      ? project.hackathons.some(event => event.prizes.length > 0 &&
        (!event.submittedAt || Number(event.submittedAt.slice(0, 4)) === year))
      : project.prizes.length > 0;
    const brightness = Math.sqrt((project.likes ?? 0) / maxLikes);
    const liked = project.slug === favorite;

    const progress = dated.length === 1 ? .5 : .056 + time * .89;
    return {
      project, winner, favorite: liked, brightness, time,
      month: new Date(date).getUTCMonth(),
      x: Math.round((vertical ? lane : progress) * width * 10) / 10,
      y: Math.round((vertical ? progress : lane) * height * 10) / 10,
      radius: (winner ? 9 + 3.2 * brightness : 1.9 + 3.3 * brightness) * scale,
    };
  });
  const { path, samples } = traceStars(stars);
  const labels: Label[] = [];
  const obstacles: Box[] = stars.map(({ x, y, radius }) => {
    const clearance = radius + 3 * scale;
    return { x: x - clearance, y: y - clearance, width: 2 * clearance, height: 2 * clearance };
  });
  obstacles.push(...reservedAreas);
  // Space equally bright names along the trail so a busy stretch can still breathe.
  const remaining = [...stars];
  const labeledTimes: number[] = [];
  const distanceFromLabels = (time: number) => Math.min(1, ...labeledTimes.map(other => Math.abs(time - other)));
  while (remaining.length && labels.length < 6) {
    remaining.sort((a, b) => Number(b.winner) - Number(a.winner) || b.brightness - a.brightness ||
      Number(b.favorite) - Number(a.favorite) || distanceFromLabels(b.time) - distanceFromLabels(a.time));
    const [star] = remaining.splice(0, 1);
    const text = fitLabel(star.project.title, width * (vertical ? .53 : .35), fontSize);
    const labelHeight = fontSize * 1.18;
    const gap = star.radius + 7 * scale;
    const left = star.x - gap - text.width;
    const right = star.x + gap;
    const beside = star.y - labelHeight / 2;
    const above = star.y - labelHeight - gap;
    const below = star.y + gap;
    const centered = Math.max(8 * scale, Math.min(width - text.width - 8 * scale, star.x - text.width / 2));
    const sides: Array<[number, number, Label['align']]> = [[left, beside, 'right'], [right, beside, 'left']];
    if (star.x > width / 2) sides.reverse();
    const candidates: Array<[number, number, Label['align']]> = [
      ...sides,
      [centered, above, 'center'], [centered, below, 'center'],
      [left, above, 'right'], [right, above, 'left'], [left, below, 'right'], [right, below, 'left'],
    ];
    for (const [x, y, align] of candidates) {
      const padding = 3 * scale;
      const box = { x: x - padding, y: y - padding, width: text.width + 2 * padding, height: labelHeight + 2 * padding };
      if (box.x < padding || box.y < padding || box.x + box.width > width - padding || box.y + box.height > height - padding ||
        obstacles.some(other => intersects(box, other)) ||
        samples.some(point => point.x > box.x && point.x < box.x + box.width && point.y > box.y && point.y < box.y + box.height)) continue;

      labels.push({ slug: star.project.slug, title: text.title, x, y, width: text.width, height: labelHeight, align });
      obstacles.push(box);
      labeledTimes.push(star.time);
      break;
    }
  }
  const labeled = new Set(labels.map(label => label.slug));
  for (const star of stars) {
    if (!star.winner && !star.favorite && labeled.has(star.project.slug)) star.radius *= 1.28;
  }
  return { stars, path, labels, fontSize, scale };
}

export function starPoints(x: number, y: number, radius: number) {
  return Array.from({ length: 10 }, (_, index) => {
    const angle = index * Math.PI / 5 - Math.PI / 2;
    const length = index % 2 === 0 ? radius : radius * 0.46;
    return `${(x + Math.cos(angle) * length).toFixed(2)},${(y + Math.sin(angle) * length).toFixed(2)}`;
  }).join(' ');
}

export function skyDots(count: number, width: number, height: number, seed = 4891) {
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => ({
    x: Math.round(random() * width * 10) / 10,
    y: Math.round(random() * height * 10) / 10,
    radius: Math.round((0.42 + random() ** 4 * 1.35) * 100) / 100,
    opacity: Math.round((0.16 + random() ** 2 * 0.63) * 100) / 100,
  }));
}
