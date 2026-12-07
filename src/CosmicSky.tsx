import { skyDots } from './constellation.ts';

const atmosphere = skyDots(435, 1000, 940);
const distantStars = skyDots(620, 1000, 955, 54);
const brightStars = skyDots(30, 1000, 905, 1678);

function ribbonPoint(t: number, vertical: boolean) {
  return {
    x: -95 + 1190 * t,
    y: (vertical ? 464 - 396 * t : 520 - 382 * t) +
      65 * Math.sin(t * 8.5 - .75) + 26 * Math.sin(t * 16.5 + .45),
  };
}

function auroraGeometry(vertical: boolean) {
  const points = Array.from({ length: 39 }, (_, i) => ribbonPoint(i / 38, vertical));
  const strand = (offset: number) => points.map(({ x, y }, i) =>
    `${x.toFixed(1)} ${(y + offset * (1 + .38 * Math.sin(i / 3.8))).toFixed(1)}`).join(' L ');
  const curtains = Array.from({ length: 231 }, (_, i) => {
    const t = i / 230;
    const { x, y } = ribbonPoint(t, vertical);
    const length = (21 + 77 * Math.sin(t * 7.6 + .3) ** 4 + 73 * Math.sin(t * 13.5 + .2) ** 2) *
      (vertical ? .76 : 1);
    const opacity = .008 + .08 * Math.sin(i * 1.63) ** 4 * Math.sin(t * 10 - .5) ** 2;
    return { x, y, length, opacity };
  });
  return { strands: [-120, -67, -32, 0, 44].map(offset => `M ${strand(offset)}`), curtains };
}

const ribbonLayers = Array.from({ length: 14 }, (_, i) => ({
  width: 9 + 195 * (1 - i / 14) ** 1.58,
  opacity: .014 + i * .0042,
}));
const faintLayers = ribbonLayers.filter((_, i) => i % 3 === 1);
const auroras = { wide: auroraGeometry(false), vertical: auroraGeometry(true) };
const farRidge = 'M0 851 27 855 51 850 80 855 112 871 140 875 165 872 193 863 213 858 252 867 286 879 311 872 336 855 360 850 395 827 423 837 451 852 483 851 515 865 548 874 578 867 605 858 622 856 653 865 690 877 727 870 756 857 778 851 803 833 828 841 853 848 882 859 908 853 931 843 952 850 974 844 1000 830V1000H0Z';
const mainRidge = 'M0 905 26 900 58 881 81 874 110 875 137 887 161 891 196 907 230 912 263 907 286 909 326 899 357 890 391 895 421 907 452 912 478 910 505 899 530 888 557 879 587 880 615 886 645 887 673 880 699 866 727 850 751 845 779 853 809 859 837 872 867 869 898 863 932 851 972 860 1000 868V1000H0Z';
const nearRidge = 'M0 966Q29 955 58 962C96 955 120 944 137 940S176 919 201 923 245 908 278 925 314 938 342 941 387 954 434 950 470 962 513 947 560 923 594 923 631 907 666 920 699 932 727 925 760 934 794 918 845 915 873 924 907 935 930 925 963 906 1000 912V1000H0Z';

export function CosmicSky({ width, height, vertical, id, ridgeDepth = 1 }: {
  width: number; height: number; vertical: boolean; id: string; ridgeDepth?: number;
}) {
  const fill = (name: string) => `url(#${id}-${name})`;
  const { strands, curtains } = auroras[vertical ? 'vertical' : 'wide'];
  const stretch = vertical ? 1000 * width / height : 1000 * height / width;
  const starScale = vertical ? { x: 1000 / stretch, y: 1 } : { x: 1, y: 1000 / stretch };
  return (
    <svg aria-hidden="true" width={width} height={height} viewBox="0 0 1000 1000" preserveAspectRatio="none">
      <defs>
        <linearGradient id={`${id}-night`} x1="0%" x2="28%" y1="0%" y2="100%">
          <stop stopColor="#090f23" /><stop offset=".39" stopColor="#131d3a" />
          <stop offset=".68" stopColor="#252344" /><stop offset="1" stopColor="#302139" />
        </linearGradient>
        <radialGradient id={`${id}-blue`} cx="26%" cy="45%" r="59%" gradientTransform="translate(0 .11) scale(1 .76)">
          <stop stopColor="#2c4b7c" stopOpacity=".52" /><stop offset=".54" stopColor="#263966" stopOpacity=".29" />
          <stop offset="1" stopColor="#24305c" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-violet`} cx="75%" cy="74%" r="61%" gradientTransform="translate(0 .33) scale(1 .55)">
          <stop stopColor="#8b5cab" stopOpacity=".55" /><stop offset=".54" stopColor="#654488" stopOpacity=".28" />
          <stop offset="1" stopColor="#463766" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-horizon`} cx="79%" cy="85%" r="73%" gradientTransform="translate(0 .62) scale(1 .27)">
          <stop stopColor="#f3a87c" stopOpacity=".57" /><stop offset=".26" stopColor="#b6748b" stopOpacity=".38" />
          <stop offset=".63" stopColor="#845378" stopOpacity=".20" /><stop offset="1" stopColor="#845378" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-last-light`} cx="81%" cy="91%" r="36%" gradientTransform="translate(0 .74) scale(1 .19)">
          <stop stopColor="#ffbc92" stopOpacity=".36" /><stop offset=".43" stopColor="#f1ad92" stopOpacity=".15" />
          <stop offset="1" stopColor="#e58772" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-ribbon`} x1="0%" x2="100%" y1="65%" y2="20%">
          <stop stopColor="#3c8d82" stopOpacity=".27" /><stop offset=".19" stopColor="#5ac8a5" stopOpacity=".82" />
          <stop offset=".37" stopColor="#368e88" stopOpacity=".22" /><stop offset=".61" stopColor="#559cae" stopOpacity=".54" />
          <stop offset=".83" stopColor="#7ce1b4" stopOpacity=".89" /><stop offset="1" stopColor="#53bc94" stopOpacity=".05" />
        </linearGradient>
        <linearGradient id={`${id}-filament`} x1="0" x2="0" y1="0%" y2="100%">
          <stop stopColor="#5bbb9f" stopOpacity="0" /><stop offset=".35" stopColor="#75cbb4" stopOpacity=".26" />
          <stop offset=".82" stopColor="#7ae6bc" stopOpacity=".88" /><stop offset="1" stopColor="#97e3bd" stopOpacity=".1" />
        </linearGradient>
        <radialGradient id={`${id}-vignette`} cx="53%" cy="48%" r="69%">
          <stop offset=".29" stopColor="#080c1d" stopOpacity="0" />
          <stop offset=".73" stopColor="#080b1a" stopOpacity=".14" /><stop offset="1" stopColor="#080b1a" stopOpacity=".63" />
        </radialGradient>
        <linearGradient id={`${id}-far`} x1="5%" x2="94%" y1="20%" y2="85%">
          <stop stopColor="#202441" /><stop offset=".6" stopColor="#312643" /><stop offset="1" stopColor="#3d2940" />
        </linearGradient>
        <linearGradient id={`${id}-main`} x1="26%" x2="54%" y1="0%" y2="100%">
          <stop stopColor="#191c34" /><stop offset="1" stopColor="#0a0c1b" />
        </linearGradient>
        <linearGradient id={`${id}-near`} x1="0%" x2="0%" y1="0%" y2="100%">
          <stop stopColor="#101329" /><stop offset=".9" stopColor="#090b18" />
        </linearGradient>
      </defs>
      <rect width="1000" height="1000" fill={fill('night')} />
      <rect width="1000" height="1000" fill={fill('blue')} />
      <rect width="1000" height="1000" fill={fill('violet')} />
      <rect width="1000" height="1000" fill={fill('horizon')} />
      <rect width="1000" height="1000" fill={fill('last-light')} />
      <g fill="none" stroke={fill('ribbon')} strokeLinecap="round">
        {strands.map((path, i) => (
          <g key={i} opacity={[.29, .36, .55, 1, .22][i]}>
            {(i === 3 ? ribbonLayers : faintLayers).map(({ width: strokeWidth, opacity }) => (
              <path key={strokeWidth} d={path} strokeWidth={i === 3 ? strokeWidth : strokeWidth * .61}
                opacity={i === 3 ? opacity : opacity * 2.2} />
            ))}
          </g>
        ))}
      </g>
      {curtains.map(({ x, y, length, opacity }, i) =>
        <path key={i} d={`M${x - length * .24} ${y - length} Q${x - length * .08} ${y - length * .5} ${x} ${y + 7}`}
          fill="none" stroke={fill('filament')} strokeWidth={i % 7 === 0 ? 3.9 : 1.6} opacity={opacity} />)}
      {distantStars.map(({ x, y, radius, opacity }, i) =>
        <ellipse key={i} cx={x} cy={y} rx={radius * starScale.x * .49} ry={radius * starScale.y * .49}
          fill={i % 4 ? '#9fafd9' : '#ebc7bc'} opacity={opacity * .37} />)}
      {atmosphere.map(({ x, y, radius, opacity }, i) =>
        <ellipse key={i} cx={x} cy={y} rx={radius * starScale.x * .94} ry={radius * starScale.y * .94}
          fill={i % 3 ? '#c2ccec' : '#f5d8ab'} opacity={opacity * .82} />)}
      {brightStars.map(({ x, y, radius, opacity }, i) => <g key={i} opacity={opacity * 1.1}>
        <ellipse cx={x} cy={y} rx={radius * 4.3 * starScale.x} ry={radius * 4.3 * starScale.y} fill="#f1ce9b" opacity=".14" />
        <ellipse cx={x} cy={y} rx={radius * 1.45 * starScale.x} ry={radius * 1.45 * starScale.y} fill="#fff0ce" />
      </g>)}
      <rect width="1000" height="1000" fill={fill('vignette')} />
      <g transform={`translate(0 ${1000 * (1 - ridgeDepth)}) scale(1 ${ridgeDepth})`}>
        <path d={farRidge} fill={fill('far')} />
        <path d={mainRidge} fill={fill('main')} />
        <path d={nearRidge} fill={fill('near')} />
      </g>
    </svg>
  );
}
