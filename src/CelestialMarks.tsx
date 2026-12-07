import { skySeed } from './constellation.ts';

export const sparkle = 'M12 0C13.1 8.1 15.9 10.8 24 12 15.9 13.2 13.1 15.9 12 24 10.9 15.9 8.1 13.2 0 12 8.1 10.8 10.9 8.1 12 0Z';

const glyphs = {
  builder: {
    lines: 'M48 23 69 36V60L48 73 27 60V36ZM27 36 48 49 69 36M48 49V73M38 30 59 43V55M38 43V55L48 61 59 55',
    stars: [[48, 23], [27, 36], [69, 36], [48, 49], [48, 73]],
  },
  collaborator: {
    lines: 'M47 32 39 23 28 24 21 35 25 50 48 72 71 50 75 35 68 24 57 23 48 32 39 43 48 54 57 43 48 32M25 50l14-7m18 0 14 7M48 54v18',
    stars: [[28, 24], [68, 24], [25, 50], [71, 50], [48, 32], [48, 72]],
  },
  observer: {
    lines: 'M47 24a24 24 0 1 0 25 36A26 26 0 0 1 47 24ZM51 64 59 53 57 41 69 29 73 40M36 38l-5 16 6 9',
    stars: [[47, 24], [72, 60], [59, 53], [69, 29], [73, 40], [37, 63]],
  },
  owl: {
    lines: 'M27 27 39 34 48 30 57 34 69 27 65 48 68 61 57 71 48 77 39 71 28 61 31 48ZM48 54l-4-6 4-4 4 4Zm-13-1 8 7 5 11 5-11 8-7M34 39l8 1 2 5m18-6-8 1-2 5',
    stars: [[27, 27], [69, 27], [38, 42], [58, 42], [48, 71]],
  },
  navigator: {
    lines: 'M48 23 55 41 73 48 55 55 48 73 41 55 23 48 41 41ZM48 23v50M23 48h50M33 33l8 8m14 14 8 8m0-30-8 8M41 55l-8 8',
    stars: [[48, 23], [73, 48], [48, 73], [23, 48], [48, 48]],
  },
  innovator: {
    lines: 'M52 21 28 51h18l-4 24 26-33H50ZM38 30l-8-4m36 40 5 4M27 64l-6 3m50-32 5-4',
    stars: [[52, 21], [28, 51], [42, 75], [68, 42], [21, 67], [76, 31]],
  },
};

function archetypeGlyph(name: string) {
  const title = name.toLowerCase();
  if (/owl|night/.test(title)) return glyphs.owl;
  if (/collaborat|team|connector|community/.test(title)) return glyphs.collaborator;
  if (/observer|watch|stargaz/.test(title)) return glyphs.observer;
  if (/builder|architect|maker|engineer|craft/.test(title)) return glyphs.builder;
  if (/explor|navigat|pathfind/.test(title)) return glyphs.navigator;
  if (/innovat|invent|spark|vision/.test(title)) return glyphs.innovator;
  const choices = Object.values(glyphs);
  return choices[skySeed(title) % choices.length];
}

export function ArchetypeSeal({ name, size, className }: { name: string; size: number; className?: string }) {
  const { lines, stars } = archetypeGlyph(name);
  return (
    <svg aria-hidden="true" className={className} width={size} height={size} viewBox="0 0 96 96" fill="none">
      <circle cx="48" cy="48" r="34" fill="#56719a" opacity=".08" />
      <g stroke="#e9c58a">
        <circle cx="48" cy="48" r="40" opacity=".65" strokeWidth=".85" />
        <circle cx="48" cy="48" r="36.5" opacity=".62" strokeDasharray=".8 3.4" />
        <circle cx="48" cy="48" r="31" opacity=".26" strokeWidth=".8" />
        <ellipse cx="48" cy="48" rx="46" ry="31" transform="rotate(-33 48 48)" opacity=".36" strokeWidth=".7" />
        <path d="M48 2 51 8 48 12 45 8ZM94 48 88 51 84 48 88 45ZM48 94 45 88 48 84 51 88ZM2 48 8 45 12 48 8 51Z" opacity=".85" strokeWidth=".8" />
        <path d="M17 17l5 5m52 52 5 5m0-62-5 5M22 74l-5 5" opacity=".67" strokeWidth=".82" />
        <path d={lines} strokeWidth="1.25" strokeLinejoin="round" strokeLinecap="round" />
      </g>
      {stars.map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r={i === 0 ? 2.35 : 1.55} fill="#ffdfa6" />)}
      <circle cx="83" cy="21" r="2.8" fill="#f6d19a" /><circle cx="13" cy="75" r="2" fill="#f6d19a" />
    </svg>
  );
}
