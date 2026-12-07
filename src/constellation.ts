import type { Project } from './model.ts';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthPosition = (index: number) => 7 + (86 * index) / 11;

const lanes = [65, 43, 58, 29, 48, 38, 67, 50, 69, 43, 49, 28];

type SkyProject = Pick<Project, 'submittedAt' | 'slug' | 'prizes'> & {
  hackathons: readonly Pick<Project['hackathons'][number], 'submittedAt' | 'prizes'>[];
};

export function constellation<ProjectStar extends SkyProject>({
  projects, year, favorite, vertical = false,
}: { projects: readonly ProjectStar[]; year: number; favorite?: string; vertical?: boolean }) {
  const byMonth = Array.from({ length: 12 }, () => new Array<ProjectStar>());
  for (const project of projects) {
    byMonth[Number(project.submittedAt?.slice(5, 7)) - 1]?.push(project);
  }

  return byMonth.flatMap((group, month) => group.map((project, index) => {
    const dense = group.length > 8;
    const laneCount = Math.min(group.length, 8);
    const timeIndex = dense ? Math.floor(index / laneCount) : index;
    const timeCount = dense ? Math.ceil(group.length / laneCount) : group.length;
    const time = monthPosition(month) + ((timeIndex + 0.5) / timeCount - 0.5) * 5.8;
    const lane = laneCount === 1 ? lanes[month] : 14 + 72 * ((index + month) % laneCount) / (laneCount - 1);
    // Match the yearly prize rollup. A prize from a different year's entry stays off the map.
    const winner = project.hackathons.length
      ? project.hackathons.some(event => event.prizes.length > 0 &&
        (!event.submittedAt || Number(event.submittedAt.slice(0, 4)) === year))
      : project.prizes.length > 0;
    return { project, month, dense, winner, favorite: project.slug === favorite,
      x: vertical ? lane : time, y: vertical ? time : lane };
  }));
}

export function starPoints(x: number, y: number, radius: number) {
  return Array.from({ length: 10 }, (_, index) => {
    const angle = index * Math.PI / 5 - Math.PI / 2;
    const length = index % 2 === 0 ? radius : radius * 0.46;
    return `${(x + Math.cos(angle) * length).toFixed(2)},${(y + Math.sin(angle) * length).toFixed(2)}`;
  }).join(' ');
}

export function skyDots(count: number, width: number, height: number) {
  let state = 4891;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return Array.from({ length: count }, () => ({
    x: Math.round(random() * width * 10) / 10,
    y: Math.round(random() * height * 10) / 10,
    radius: Math.round((0.42 + random() ** 4 * 1.35) * 100) / 100,
    opacity: Math.round((0.16 + random() ** 2 * 0.63) * 100) / 100,
  }));
}
