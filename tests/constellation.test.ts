import { describe, expect, it } from 'vitest';
import { constellation } from '../src/constellation.ts';
import { skyStats } from '../src/wrap-stats.ts';
import { project } from './helpers.ts';

describe('constellation', () => {
  const projects = Array.from({ length: 27 }, (_, index) => project(
    `ship-${index}`, `2026-10-${String(1 + Math.floor(index / 3)).padStart(2, '0')}`,
    { title: `Project ${index}`, likes: index === 1 ? 35 : 0, prizes: index === 0 ? ['First place'] : [] },
  ));

  it.each([
    { width: 679, height: 398, vertical: false },
    { width: 390, height: 545, vertical: true },
  ])('places dated projects and names deterministically in a $width × $height sky', size => {
    const options = { ...size, year: 2026, favorite: 'ship-1' };
    const layout = constellation({ ...options, projects });
    expect(constellation({ ...options, projects: [...projects].reverse() })).toEqual(layout);
    expect(layout.stars.map(star => star.project.submittedAt)).toEqual(projects.map(item => item.submittedAt));
    expect(layout.path.match(/ C /g)).toHaveLength(projects.length - 1);
    expect(layout.labels).toHaveLength(6);
    expect(layout.labels.slice(0, 2).map(label => label.slug)).toEqual(['ship-0', 'ship-1']);
    for (const [index, label] of layout.labels.entries()) {
      expect(label.x).toBeGreaterThanOrEqual(0);
      expect(label.y).toBeGreaterThanOrEqual(0);
      expect(label.x + label.width).toBeLessThanOrEqual(size.width);
      expect(label.y + label.height).toBeLessThanOrEqual(size.height);
      for (const other of layout.labels.slice(index + 1)) {
        const overlap = label.x < other.x + other.width && label.x + label.width > other.x &&
          label.y < other.y + other.height && label.y + label.height > other.y;
        expect(overlap).toBe(false);
      }
    }
  });

  it.each([
    { width: 343, height: 461, vertical: true },
    { width: 612, height: 360, vertical: false },
    { width: 1192, height: 485, vertical: false },
  ])('moves a star label away from reserved space in a $width × $height sky', size => {
    const options = { ...size, projects, year: 2026 };
    const original = constellation(options);
    const [firstLabel] = original.labels;
    const { labels, stars, path } = constellation({ ...options, reservedAreas: [firstLabel] });

    expect(stars.map(({ x, y }) => ({ x, y }))).toEqual(original.stars.map(({ x, y }) => ({ x, y })));
    expect(path).toBe(original.path);
    expect(labels.find(label => label.slug === firstLabel.slug)).toBeDefined();
    for (const label of labels) {
      expect(
        label.x >= firstLabel.x + firstLabel.width || label.x + label.width <= firstLabel.x ||
        label.y >= firstLabel.y + firstLabel.height || label.y + label.height <= firstLabel.y,
      ).toBe(true);
      expect(label.x).toBeGreaterThan(0);
      expect(label.y).toBeGreaterThan(0);
      expect(label.x + label.width).toBeLessThan(size.width);
      expect(label.y + label.height).toBeLessThan(size.height);
    }
  });

  it('sizes prize winners and liked projects and excludes prizes awarded in other years', () => {
    const pastPrize = project('past-prize', '2026-11-01', {
      prizes: ['Past prize'],
      hackathons: [{ name: 'Past event', url: null, startsAt: null, endsAt: null, submittedAt: '2025-12-01', prizes: ['Past prize'] }],
    });
    const layout = constellation({
      projects: [...projects, pastPrize, project('last-year', '2025-12-01')],
      year: 2026, width: 679, height: 398, vertical: false,
    });
    expect(layout.stars.filter(star => star.winner).map(star => star.project.slug)).toEqual(['ship-0']);
    expect(layout.stars[0].radius).toBeGreaterThan(layout.stars[1].radius);
    expect(layout.stars[1].radius).toBeGreaterThan(layout.stars[2].radius);
    expect(layout.stars).toHaveLength(28);
  });

  it('uses the right words for one project, hackathon or trophy', () => {
    expect(skyStats({ projectCount: 1, hackathonCount: 1, prizeCount: 1 })).toBe('1 glowing star · 1 hackathon · 1 trophy');
    expect(skyStats({ projectCount: 0, hackathonCount: 2, prizeCount: 2 })).toBe('0 glowing stars · 2 hackathons · 2 trophies');
  });
});
