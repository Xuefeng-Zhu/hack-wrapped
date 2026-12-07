import { constellation, monthPosition, MONTHS, skyDots, starPoints } from '../../constellation.ts';
import type { Wrap } from '../db/wraps.ts';

const gold = '#f1d49e';
const ink = '#f3e8d5';
const muted = '#c2bdd0';
const display = 'Cormorant Garamond';
const trim = (value: string, max: number) => {
  const characters = [...value];
  return characters.length > max ? characters.slice(0, max - 1).join('') + '…' : value;
};

const skies = {
  wide: skyDots(250, 1200, 630),
  portrait: skyDots(450, 1080, 1920),
};

function Chart({ wrap, portrait }: { wrap: Wrap; portrait: boolean }) {
  const width = portrait ? 888 : 525;
  const height = portrait ? 870 : 337;
  const nodes = constellation({ projects: wrap.projects, year: wrap.stats.year,
    favorite: wrap.stats.mostLiked?.slug, vertical: portrait });
  const placed = nodes.map(node => ({ ...node, x: width * node.x / 100, y: height * node.y / 100 }));
  const points = placed.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

  return (
    <div style={{ display: 'flex', position: 'relative', width, height, border: '1px solid #b89e7668',
      borderRadius: 16, overflow: 'hidden', background: 'linear-gradient(124deg, #3b58673b, #14182d24, #6b486050)' }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {MONTHS.map((name, index) => {
          const time = monthPosition(index) / 100;
          return <line key={name} x1={portrait ? 0 : width * time} y1={portrait ? height * time : 0}
            x2={portrait ? width : width * time} y2={portrait ? height * time : height}
            stroke="#c3b6ce" strokeOpacity=".22" strokeDasharray="1 5" />;
        })}
        <polyline points={points} fill="none" stroke="#f3dba8" strokeWidth={portrait ? 2 : 1.25} opacity=".74" />
        {placed.map(({ x, y, dense, winner, favorite, project }) => {
          const radius = (winner || favorite ? 13 : 7) * (portrait ? 1.55 : 1) * (dense ? 0.63 : 1);
          return <g key={project.slug}>
            <circle cx={x} cy={y} r={radius * 2.15} fill="#eabe78" opacity=".11" />
            <circle cx={x} cy={y} r={radius * 1.45} fill="#f9d39a" opacity=".16" />
            <polygon points={starPoints(x, y, radius)} fill="#ffe8bc" />
          </g>;
        })}
      </svg>
      {MONTHS.map((name, index) => (portrait || [0, 2, 4, 6, 8, 11].includes(index)) && (
        <div key={name} style={{ display: 'flex', position: 'absolute', fontSize: portrait ? 18 : 11,
          color: muted, letterSpacing: 1, textTransform: 'uppercase',
          left: portrait ? 15 : width * monthPosition(index) / 100 - 13,
          top: portrait ? height * monthPosition(index) / 100 - 11 : height - 24 }}>
          {name}
        </div>
      ))}
      {!nodes.length && <div style={{ display: 'flex', position: 'absolute', top: height / 2 - 22,
        left: 0, width: '100%', justifyContent: 'center', background: '#14182d', padding: 14,
        fontSize: portrait ? 22 : 15, color: muted }}>No recorded ships this year</div>}
    </div>
  );
}

export function wrapImageTemplate(wrap: Wrap, portrait: boolean) {
  const { profile, stats, ai } = wrap;
  const name = trim(profile.name || profile.username, portrait ? 44 : 34);
  const width = portrait ? 1080 : 1200;
  const height = portrait ? 1920 : 630;
  const margin = portrait ? 96 : 62;
  const statsRow = [
    { value: stats.projectCount, label: 'Projects' },
    { value: stats.hackathonCount, label: 'Hackathons' },
    { value: stats.prizeCount, label: 'Prizes' },
  ];

  return (
    <div style={{ display: 'flex', width, height, position: 'relative', color: ink, fontFamily: 'Roboto',
      background: 'linear-gradient(147deg, #0c1024 8%, #18243a 42%, #30233f 72%, #0b0d1c 98%)' }}>
      <div style={{ display: 'flex', position: 'absolute', inset: 0, width, height,
        background: 'radial-gradient(ellipse at 77% 66%, #79526869 0%, #33274500 58%)' }} />
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}
        style={{ position: 'absolute', left: 0, top: 0 }}>
        {skies[portrait ? 'portrait' : 'wide'].map(({ x, y, radius, opacity }, index) =>
          <circle key={index} cx={x} cy={y} r={radius} opacity={opacity} fill={index % 3 ? '#afbad6' : '#f7e4c3'} />)}
        <g fill="none" stroke="#cbb18a" strokeOpacity=".22">
          <circle cx={width * .8} cy={height * .47} r={portrait ? 335 : 217} />
          <circle cx={width * .8} cy={height * .47} r={portrait ? 365 : 237} strokeDasharray="1 11" />
        </g>
      </svg>
      <div style={{ display: 'flex', position: 'absolute', top: portrait ? 44 : 25, left: portrait ? 44 : 25,
        right: portrait ? 44 : 25, bottom: portrait ? 44 : 25, border: '1px solid #f1d49e55', borderRadius: portrait ? 24 : 14 }} />
      <div style={{ display: 'flex', position: 'absolute', top: portrait ? 90 : 55,
        left: margin, right: margin, alignItems: 'center', justifyContent: 'space-between', color: gold }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 13, fontSize: portrait ? 23 : 16, letterSpacing: 3 }}>
          <svg width={portrait ? 24 : 18} height={portrait ? 24 : 18} viewBox="0 0 24 24">
            <path d="M12 0c.9 7.3 4.7 11.1 12 12-7.3.9-11.1 4.7-12 12C11.1 16.7 7.3 12.9 0 12 7.3 11.1 11.1 7.3 12 0Z" fill={gold} />
          </svg>
          HACK WRAPPED {stats.year}
        </div>
        <div style={{ display: 'flex', fontSize: portrait ? 18 : 13, color: muted }}>DEVPOST YEAR IN REVIEW</div>
      </div>
      <div style={{ display: 'flex', position: 'absolute', flexDirection: 'column', left: margin,
        top: portrait ? 207 : 130, width: portrait ? 880 : 475 }}>
        <div style={{ display: 'flex', color: gold, fontSize: portrait ? 24 : 16 }}>@{profile.username}</div>
        <div style={{ display: 'flex', fontFamily: display, fontSize: portrait ? 124 : 82,
          lineHeight: .93, letterSpacing: portrait ? -4 : -3, marginTop: 12 }}>Your {stats.year} Sky</div>
        <div style={{ display: 'flex', fontFamily: display, fontSize: portrait ? 58 : 45,
          lineHeight: .94, marginTop: 13, overflowWrap: 'break-word' }}>{name}</div>
        <div style={{ display: 'flex', color: muted, fontSize: portrait ? 23 : 16, marginTop: portrait ? 34 : 22 }}>
          YOUR ARCHETYPE
        </div>
        <div style={{ display: 'flex', fontFamily: display, fontSize: portrait ? 53 : 35, color: gold,
          lineHeight: 1, marginTop: 5, overflowWrap: 'break-word' }}>{ai.archetype.name}</div>
      </div>
      <div style={{ display: 'flex', position: 'absolute', top: portrait ? 624 : 129, right: margin }}>
        <Chart wrap={wrap} portrait={portrait} />
      </div>
      <div style={{ display: 'flex', position: 'absolute', left: margin, right: margin,
        bottom: portrait ? 175 : 59, justifyContent: 'space-between', borderTop: '1px solid #f1d49e66',
        paddingTop: portrait ? 32 : 16 }}>
        {statsRow.map(({ value, label }) => (
          <div key={label} style={{ display: 'flex', alignItems: 'baseline', gap: portrait ? 15 : 11 }}>
            <div style={{ display: 'flex', color: gold, fontFamily: display, fontSize: portrait ? 68 : 43 }}>{value}</div>
            <div style={{ display: 'flex', color: ink, fontSize: portrait ? 23 : 16 }}>{label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
