import type { Wrap } from '../db/wraps.ts';

export function wrapImageTemplate(wrap: Wrap, portrait: boolean) {
  const name = [...wrap.profile.name].slice(0, 70).join('');
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      width: '100%',
      height: '100%',
      background: '#f7f7f7',
      color: '#181818',
      fontFamily: 'Roboto',
      padding: portrait ? 84 : 72,
      gap: 24,
    }}>
      <div style={{ fontSize: 36 }}>Hack Wrapped {wrap.stats.year}</div>
      <div style={{ fontSize: portrait ? 84 : 68, fontWeight: 700, overflowWrap: 'break-word' }}>{name}</div>
      <div style={{ fontSize: 34 }}>
        {wrap.stats.projectCount} {wrap.stats.projectCount === 1 ? 'project' : 'projects'} · {wrap.stats.hackathonCount} {wrap.stats.hackathonCount === 1 ? 'hackathon' : 'hackathons'}
      </div>
    </div>
  );
}
