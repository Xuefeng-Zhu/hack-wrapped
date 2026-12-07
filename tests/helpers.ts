import { readFileSync } from 'node:fs';
import type { Portfolio, Project } from '../src/model.ts';

export const fixture = (name: string) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');

export function project(slug: string, submittedAt: string, overrides: Partial<Project> = {}): Project {
  return {
    slug,
    title: slug,
    tagline: null,
    hackathons: [],
    builtWith: [],
    prizes: [],
    likes: 0,
    teamMembers: [],
    teamSize: 1,
    submittedAt,
    dateSource: 'submission',
    ...overrides,
  };
}

export function portfolio(projects: Project[]): Portfolio {
  return {
    profile: { username: 'builder', name: 'Builder', avatarUrl: null, location: null, skills: [], followers: 0, totalProjects: projects.length },
    projects,
    coverage: {
      projectsDiscovered: projects.length,
      projectsScanned: projects.length,
      projectLimitReached: false,
      unavailableProjects: [],
      undatedProjects: [],
      unavailableHistories: [],
      hackathonsMissingDates: [],
    },
  };
}
