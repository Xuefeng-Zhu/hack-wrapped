export const WRAP_YEAR = 2026;

export interface Profile {
  username: string;
  name: string;
  avatarUrl: string | null;
  location: string | null;
  skills: string[];
  followers: number | null;
  totalProjects: number | null;
}

export interface Hackathon {
  name: string;
  url: string | null;
  startsAt: string | null;
  endsAt: string | null;
  submittedAt: string | null;
  prizes: string[];
}

export interface Project {
  slug: string;
  title: string;
  tagline: string | null;
  hackathons: Hackathon[];
  builtWith: string[];
  prizes: string[];
  likes: number | null;
  teamMembers: { username: string; name: string }[];
  teamSize: number | null;
  submittedAt: string | null;
  dateSource: 'submission' | 'publication' | 'creation' | 'deadline' | null;
  gallery?: GalleryImage[];
  videoUrl?: string | null;
}

export interface GalleryImage {
  thumbnail: string;
  full: string;
  alt: string | null;
}

export interface Portfolio {
  profile: Profile;
  projects: Project[];
  coverage: {
    projectsDiscovered: number;
    projectsScanned: number;
    projectLimitReached: boolean;
    unavailableProjects: string[];
    undatedProjects: string[];
    unavailableHistories: string[];
    hackathonsMissingDates: string[];
  };
}
