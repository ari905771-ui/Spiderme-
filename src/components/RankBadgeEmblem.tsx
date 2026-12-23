import type { RankTierId } from '../game/types';

interface RankBadgeEmblemProps {
  tierId: RankTierId;
  size?: number;
  className?: string;
}

const PALETTES: Record<
  RankTierId,
  {
    metalLight: string;
    metalMid: string;
    metalDark: string;
    wingHex: string;
    gemTop: string;
    gemBottom: string;
    auraHex: string;
  }
> = {
  silver: {
    metalLight: '#F8FAFC',
    metalMid: '#94A3B8',
    metalDark: '#475569',
    wingHex: '#CBD5E1',
    gemTop: '#7DD3FC',
    gemBottom: '#0284C7',
    auraHex: '#94A3B8',
  },
  golden: {
    metalLight: '#FEF08A',
    metalMid: '#F59E0B',
    metalDark: '#92400E',
    wingHex: '#FCD34D',
    gemTop: '#FDBA74',
    gemBottom: '#EA580C',
    auraHex: '#FBBF24',
  },
  epic: {
    metalLight: '#E9D5FF',
    metalMid: '#A855F7',
    metalDark: '#581C87',
    wingHex: '#C084FC',
    gemTop: '#F0ABFC',
    gemBottom: '#9333EA',
    auraHex: '#C084FC',
  },
  elite: {
    metalLight: '#A7F3D0',
    metalMid: '#10B981',
    metalDark: '#064E3B',
    wingHex: '#34D399',
    gemTop: '#FDA4AF',
    gemBottom: '#E11D48',
    auraHex: '#34D399',
  },
  menor: {
    metalLight: '#FFF1F2',
    metalMid: '#FB7185',
    metalDark: '#9F1239',
    wingHex: '#FDE047',
    gemTop: '#67E8F9',
    gemBottom: '#EC4899',
    auraHex: '#F472B6',
  },
};

export function RankBadgeEmblem({ tierId, size = 48, className = '' }: RankBadgeEmblemProps) {
  const p = PALETTES[tierId] || PALETTES.silver;
  const uid = `rk_${tierId}_${size}`;
  const isHigh = tierId === 'epic' || tierId === 'elite' || tierId === 'menor';
  const isMenor = tierId === 'menor';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-label={`Logo Rank ${tierId}`}
    >
      <defs>
        <linearGradient id={`${uid}_shield`} x1="20" y1="18" x2="100" y2="105" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={p.metalLight} />
          <stop offset="48%" stopColor={p.metalMid} />
          <stop offset="100%" stopColor={p.metalDark} />
        </linearGradient>
        <linearGradient id={`${uid}_gem`} x1="60" y1="42" x2="60" y2="82" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={p.gemTop} />
          <stop offset="100%" stopColor={p.gemBottom} />
        </linearGradient>
        <radialGradient id={`${uid}_aura`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={p.auraHex} stopOpacity="0.45" />
          <stop offset="100%" stopColor={p.auraHex} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Radiant Halo */}
      <circle cx="60" cy="60" r="54" fill={`url(#${uid}_aura)`} />

      {/* Outer Ornamental Wings */}
      <path
        d="M28 46 C14 34, 8 24, 6 16 C16 20, 26 26, 36 36 Z"
        fill={p.wingHex}
        stroke={p.metalDark}
        strokeWidth="1.8"
      />
      <path
        d="M26 58 C12 52, 6 44, 4 36 C15 39, 24 44, 34 52 Z"
        fill={p.metalMid}
        stroke={p.metalDark}
        strokeWidth="1.6"
      />
      <path
        d="M92 46 C106 34, 112 24, 114 16 C104 20, 94 26, 84 36 Z"
        fill={p.wingHex}
        stroke={p.metalDark}
        strokeWidth="1.8"
      />
      <path
        d="M94 58 C108 52, 114 44, 116 36 C105 39, 96 44, 86 52 Z"
        fill={p.metalMid}
        stroke={p.metalDark}
        strokeWidth="1.6"
      />

      {/* Extra Phoenix Lower Wings for Epic, Elite, Menor */}
      {isHigh && (
        <>
          <path
            d="M32 72 C18 72, 10 66, 8 58 C18 60, 26 62, 36 66 Z"
            fill={p.metalLight}
            stroke={p.metalDark}
            strokeWidth="1.4"
          />
          <path
            d="M88 72 C102 72, 110 66, 112 58 C102 60, 94 62, 84 66 Z"
            fill={p.metalLight}
            stroke={p.metalDark}
            strokeWidth="1.4"
          />
        </>
      )}

      {/* Menor Royal Wreath & Star Sparks */}
      {isMenor && (
        <>
          <circle cx="60" cy="60" r="46" stroke="#FDE047" strokeWidth="1.5" strokeDasharray="4 4" opacity="0.85" />
          <path d="M60 4 L63 11 L70 12 L64 16 L66 23 L60 19 L54 23 L56 16 L50 12 L57 11 Z" fill="#FDE047" />
          <circle cx="20" cy="22" r="2.6" fill="#67E8F9" />
          <circle cx="100" cy="22" r="2.6" fill="#67E8F9" />
          <circle cx="24" cy="92" r="2.2" fill="#FDE047" />
          <circle cx="96" cy="92" r="2.2" fill="#FDE047" />
        </>
      )}

      {/* Top Royal Crown / Filigree Crest */}
      <path
        d={
          isMenor
            ? 'M38 30 L45 14 L54 24 L60 10 L66 24 L75 14 L82 30 Z'
            : isHigh
            ? 'M41 31 L48 16 L60 25 L72 16 L79 31 Z'
            : 'M45 32 L52 21 L60 27 L68 21 L75 32 Z'
        }
        fill={`url(#${uid}_shield)`}
        stroke={p.metalDark}
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Primary Shield Chassis */}
      <path
        d="M32 32 L60 24 L88 32 L85 68 C83 84, 72 96, 60 105 C48 96, 37 84, 35 68 Z"
        fill={`url(#${uid}_shield)`}
        stroke={p.metalDark}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />

      {/* Inner Recessed Frame */}
      <path
        d="M39 38 L60 32 L81 38 L78.5 66 C77 79, 68 89, 60 96 C52 89, 43 79, 41.5 66 Z"
        fill="#0B1222"
        stroke={p.metalLight}
        strokeWidth="1.4"
        opacity="0.92"
      />

      {/* Filigree Inner Accent Chevrons */}
      <path d="M44 50 L60 40 L76 50" stroke={p.wingHex} strokeWidth="2" strokeLinecap="round" opacity="0.8" />
      <path d="M46 74 L60 85 L74 74" stroke={p.wingHex} strokeWidth="2" strokeLinecap="round" opacity="0.8" />

      {/* Centerpiece Faceted Gem */}
      <polygon
        points="60,44 73,59 60,78 47,59"
        fill={`url(#${uid}_gem)`}
        stroke={p.metalLight}
        strokeWidth="1.8"
      />
      <polygon points="60,44 73,59 60,59" fill="#FFFFFF" opacity="0.35" />
      <polygon points="60,44 47,59 60,59" fill="#FFFFFF" opacity="0.18" />

      {/* Bottom Ribbon Finial */}
      <path
        d="M44 96 L60 110 L76 96 L68 94 L60 102 L52 94 Z"
        fill={p.wingHex}
        stroke={p.metalDark}
        strokeWidth="1.5"
      />
    </svg>
  );
}
