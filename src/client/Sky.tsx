import { sparkle } from '../CelestialMarks.tsx';
import { skyDots, starPoints } from '../constellation.ts';

const dots = skyDots(265, 1000, 690);
const backgroundStars = dots.map(({ x, y, radius, opacity }, index) =>
  <circle key={index} cx={x} cy={y} r={radius} opacity={opacity} fill={index % 3 ? '#a5aed0' : '#f7e4c3'} />);
const twinklingStars = dots.filter((_, index) => index % 23 === 0).map(({ x, y }, index) =>
  <circle key={index} cx={x} cy={y} r={1.5} fill="#f7e4c3" />);
const preview = [[180, 466], [260, 394], [323, 418], [420, 252], [547, 302], [660, 173], [735, 210], [817, 104]];
const previewLine = preview.map(point => point.join(',')).join(' ');
const star = starPoints(12, 12, 11);

export function Star({ className }: { className?: string }) {
  return <svg aria-hidden="true" className={className} viewBox="0 0 24 24"><polygon points={star} fill="currentColor" /></svg>;
}

export function Spark({ className }: { className?: string }) {
  return <svg aria-hidden="true" className={className} viewBox="0 0 24 24">
    <path d={sparkle} fill="currentColor" />
  </svg>;
}

export function SkyField({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`sky-field ${className}`}>
      <svg viewBox="0 0 1000 690" preserveAspectRatio="xMidYMid slice">
        {backgroundStars}
      </svg>
      <svg className="sky-twinkle" viewBox="0 0 1000 690" preserveAspectRatio="xMidYMid slice">
        {twinklingStars}
      </svg>
    </div>
  );
}

export function PreviewSky({ loading = false }: { loading?: boolean }) {
  return (
    <div className={`preview-sky ${loading ? 'preview-sky--loading' : ''}`} aria-hidden="true">
      <SkyField />
      <svg className="preview-drawing" viewBox="0 0 1000 690" preserveAspectRatio="xMidYMid slice">
        <g className="preview-orbits" fill="none" stroke="#cbb18a">
          <circle cx="501" cy="320" r="254" /><circle cx="501" cy="320" r="224" strokeDasharray="2 11" />
          <circle cx="501" cy="320" r="178" />
          <path d="M501 56v22m0 484v22M236 320h21m488 0h22" />
          <ellipse cx="501" cy="320" rx="344" ry="144" transform="rotate(-33 501 320)" />
        </g>
        <path d="M0 604C88 596 146 560 218 574s134 55 231 36 137-45 213-33 142-48 203-40 100 35 135 24v129H0Z" fill="#0b0d22" opacity=".86" />
        <path d="M0 633c105 17 141-11 204-6s131 18 216 2 110 22 199 2 101-29 155-20 130-16 226-16v95H0Z" fill="#080a18" />
        <polyline className="preview-line" points={previewLine} fill="none" stroke="#ead2a1" strokeWidth="1.6" pathLength="1" />
        {preview.map(([x, y], index) => (
          <g key={index} className="preview-node" style={{ animationDelay: `${index * 0.38}s` }}>
            <circle cx={x} cy={y} r={index % 3 === 1 ? 28 : 16} fill="#ecca8b" opacity=".11" />
            <polygon points={starPoints(x, y, index % 3 === 1 ? 17 : 9)} fill="#f9e6ba" />
          </g>
        ))}
      </svg>
    </div>
  );
}
