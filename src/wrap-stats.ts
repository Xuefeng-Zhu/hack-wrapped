export const countLabel = (count: number, singular: string, multiple = singular + 's') =>
  count === 1 ? singular : multiple;

export const plural = (count: number, singular: string, multiple = singular + 's') =>
  `${count} ${countLabel(count, singular, multiple)}`;

export function skyStats({ projectCount, hackathonCount, prizeCount }: {
  projectCount: number; hackathonCount: number; prizeCount: number;
}) {
  return [plural(projectCount, 'glowing star'), plural(hackathonCount, 'hackathon'), plural(prizeCount, 'trophy', 'trophies')].join(' · ');
}
