import { sparkle } from './CelestialMarks.tsx';
import type { constellation } from './constellation.ts';

export function ConstellationArtwork({ layout, width, height, id }: {
  layout: ReturnType<typeof constellation>; width: number; height: number; id: string;
}) {
  const { path, stars, labels, fontSize, scale } = layout;
  return (
    <div aria-hidden="true" className="constellation-artwork"
      style={{ display: 'flex', position: 'absolute', inset: 0, width, height, pointerEvents: 'none' }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <defs>
          <radialGradient id={`${id}-glow`}>
            <stop stopColor="#ffe7b0" stopOpacity=".8" />
            <stop offset=".19" stopColor="#fed69e" stopOpacity=".55" />
            <stop offset=".43" stopColor="#ffcf86" stopOpacity=".23" />
            <stop offset="1" stopColor="#ffb96a" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}-trail`} x1="0%" x2="100%" y1="100%" y2="1%">
            <stop stopColor="#deba8a" stopOpacity=".76" />
            <stop offset=".48" stopColor="#f4ddb2" />
            <stop offset="1" stopColor="#f0cb9b" stopOpacity=".82" />
          </linearGradient>
        </defs>
        {path && <g fill="none" strokeLinejoin="round" strokeLinecap="round">
          <path d={path} stroke="#eabd82" strokeWidth={4.8 * scale} opacity=".09" />
          <path d={path} stroke="#eabd82" strokeWidth={2.5 * scale} opacity=".15" />
          <path d={path} stroke={`url(#${id}-trail)`} strokeWidth={.91 * scale} opacity=".8" />
        </g>}
        {stars.map(({ x, y, radius, winner, brightness, project }) => (
          <g key={project.slug}>
            <circle cx={x} cy={y} r={radius * (winner ? 3.35 : 3.85)} opacity={winner ? .93 : .32 + .58 * brightness}
              fill={`url(#${id}-glow)`} />
            {winner
              ? <path d={sparkle} fill="#fff0c9" transform={`translate(${x - radius} ${y - radius}) scale(${radius / 12})`} />
              : <circle cx={x} cy={y} r={radius} fill={brightness > .46 ? '#fff0ca' : '#f5dcae'} />}
          </g>
        ))}
      </svg>
      {labels.map(({ slug, title, x, y, width: labelWidth, height: labelHeight, align }) => (
        <div key={slug} className="constellation-name" style={{ display: 'flex', position: 'absolute',
          left: x, top: y, width: labelWidth, height: labelHeight, alignItems: 'center',
          justifyContent: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center',
          fontFamily: 'Cormorant Garamond', fontSize, lineHeight: 1, whiteSpace: 'nowrap', color: '#fff0d8' }}>
          {title}
        </div>
      ))}
    </div>
  );
}
