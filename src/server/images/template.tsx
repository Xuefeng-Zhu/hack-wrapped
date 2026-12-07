import { ArchetypeSeal, sparkle } from '../../CelestialMarks.tsx';
import { ConstellationArtwork } from '../../ConstellationArtwork.tsx';
import { CosmicSky } from '../../CosmicSky.tsx';
import { constellation } from '../../constellation.ts';
import { skyStats } from '../../wrap-stats.ts';
import type { Wrap } from '../db/wraps.ts';

const gold = '#f1d49e';
const ink = '#f6e7cc';
const display = 'Cormorant Garamond';
const trim = (value: string, max: number) => {
  const characters = [...value];
  return characters.length > max ? characters.slice(0, max - 1).join('') + '…' : value;
};

export function wrapImageTemplate(wrap: Wrap, portrait: boolean) {
  const { profile, stats, ai } = wrap;
  const name = trim(profile.name || profile.username, portrait ? 42 : 31);
  const username = trim(profile.username, portrait ? 24 : 31);
  const archetype = trim(ai.archetype.name, 60);
  const width = portrait ? 1080 : 1200;
  const height = portrait ? 1920 : 630;
  const margin = portrait ? 72 : 64;
  const mapWidth = portrait ? 948 : 679;
  const mapHeight = portrait ? 1160 : 398;
  const layout = constellation({
    projects: wrap.projects, year: stats.year, favorite: stats.mostLiked?.slug,
    width: mapWidth, height: mapHeight, vertical: portrait,
  });

  return (
    <div style={{ display: 'flex', position: 'relative', width, height, color: ink, fontFamily: 'Roboto', backgroundColor: '#090f23' }}>
      <div style={{ display: 'flex', position: 'absolute', inset: 0 }}>
        <CosmicSky width={width} height={height} vertical={portrait} id="poster-sky" />
      </div>
      <div style={{ display: 'flex', position: 'absolute', top: portrait ? 56 : 38, left: margin, right: margin,
        alignItems: 'center', justifyContent: 'space-between', gap: 16, color: gold }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: portrait ? 16 : 11,
          fontSize: portrait ? 25 : 14, letterSpacing: portrait ? 4 : 2.6 }}>
          <svg width={portrait ? 24 : 16} height={portrait ? 24 : 16} viewBox="0 0 24 24"><path d={sparkle} fill={gold} /></svg>
          HACK WRAPPED {stats.year}
        </div>
        <div style={{ display: 'flex', color: '#d9c7bb', fontSize: portrait ? 24 : 14 }}>@{username}</div>
      </div>
      <div style={{ display: 'flex', position: 'absolute', top: portrait ? 110 : 74, left: margin, right: margin,
        height: 1, background: 'linear-gradient(90deg, #e8c68980, #cab09434 58%, #d5bc902c)' }} />
      <div style={{ display: 'flex', position: 'absolute', flexDirection: 'column',
        left: margin, top: portrait ? 152 : 161, width: portrait ? width - 2 * margin : 461,
        alignItems: portrait ? 'center' : 'flex-start', textAlign: portrait ? 'center' : 'left' }}>
        <div style={{ display: 'flex', fontFamily: display, fontSize: portrait ? 121 : 81, lineHeight: 1,
          letterSpacing: portrait ? -4 : -3.1, whiteSpace: 'nowrap' }}>Your {stats.year} Sky</div>
        <div style={{ display: 'flex', fontFamily: display, fontSize: portrait ? 49 : 35, color: '#d9c7c5',
          marginTop: portrait ? 8 : 7, lineHeight: 1.07, overflowWrap: 'break-word' }}>{name}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: portrait ? 16 : 13, marginTop: portrait ? 24 : 27 }}>
          <ArchetypeSeal name={ai.archetype.name} size={portrait ? 92 : 77} />
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left',
            maxWidth: portrait ? 700 : 355 }}>
            <div style={{ display: 'flex', color: '#d4b990', fontSize: portrait ? 19 : 10,
              letterSpacing: portrait ? 3 : 2.3, marginBottom: portrait ? 5 : 3 }}>YOUR ARCHETYPE</div>
            <div style={{ display: 'flex', color: gold, fontFamily: display, fontSize: portrait ? 47 : 33,
              lineHeight: 1.04, overflowWrap: 'break-word' }}>{archetype}</div>
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', position: 'absolute', top: portrait ? 451 : 95,
        left: portrait ? (width - mapWidth) / 2 : 470, width: mapWidth, height: mapHeight }}>
        <ConstellationArtwork layout={layout} width={mapWidth} height={mapHeight} id="poster-stars" />
        {!layout.stars.length && <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center',
          width: mapWidth, height: mapHeight, color: '#d9c7c5', fontSize: portrait ? 28 : 16 }}>No recorded projects this year</div>}
      </div>
      <div style={{ display: 'flex', position: 'absolute', alignItems: 'center', justifyContent: portrait ? 'center' : 'flex-start',
        left: margin, right: margin, bottom: portrait ? 62 : 37,
        fontSize: portrait ? 26 : 15, letterSpacing: portrait ? 3.6 : 2.45, color: gold,
        whiteSpace: 'nowrap' }}>
        {skyStats(stats).toUpperCase()}
      </div>
    </div>
  );
}
