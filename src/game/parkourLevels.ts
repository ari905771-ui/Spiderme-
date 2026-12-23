export type ParkourPlatformKind =
  | 'start'
  | 'solid'
  | 'moving_x'
  | 'moving_y'
  | 'bounce'
  | 'checkpoint'
  | 'spinner'
  | 'lava'
  | 'finish';

export type ParkourBiomeId = 'metro' | 'desert' | 'forest' | 'snow' | 'cyber' | 'space';

export interface ParkourBiomeStyle {
  id: ParkourBiomeId;
  name: string;
  skyTopHex: string;
  skyHorizonHex: string;
  fogHex: string;
  solidHex: string;
  solidAltHex: string;
  accentHex: string;
  surface: 'stone' | 'wood' | 'metal';
}

export const PARKOUR_BIOMES: Record<ParkourBiomeId, ParkourBiomeStyle> = {
  metro: {
    id: 'metro',
    name: 'Metro Sky Obby',
    skyTopHex: '#1D4ED8',
    skyHorizonHex: '#93C5FD',
    fogHex: '#60A5FA',
    solidHex: '#E2E8F0',
    solidAltHex: '#334155',
    accentHex: '#F97316',
    surface: 'stone',
  },
  desert: {
    id: 'desert',
    name: 'Canyon Ruin Obby',
    skyTopHex: '#EA580C',
    skyHorizonHex: '#FDE68A',
    fogHex: '#F59E0B',
    solidHex: '#D97706',
    solidAltHex: '#92400E',
    accentHex: '#22D3EE',
    surface: 'stone',
  },
  forest: {
    id: 'forest',
    name: 'Canopy Tree Obby',
    skyTopHex: '#0284C7',
    skyHorizonHex: '#BAE6FD',
    fogHex: '#7DD3FC',
    solidHex: '#78350F',
    solidAltHex: '#15803D',
    accentHex: '#FACC15',
    surface: 'wood',
  },
  snow: {
    id: 'snow',
    name: 'Frost Peak Obby',
    skyTopHex: '#38BDF8',
    skyHorizonHex: '#F1F5F9',
    fogHex: '#CBD5E1',
    solidHex: '#E0F2FE',
    solidAltHex: '#64748B',
    accentHex: '#0EA5E9',
    surface: 'stone',
  },
  cyber: {
    id: 'cyber',
    name: 'Neon Tower Obby',
    skyTopHex: '#0F172A',
    skyHorizonHex: '#4C1D95',
    fogHex: '#1E1B4B',
    solidHex: '#1E293B',
    solidAltHex: '#312E81',
    accentHex: '#EC4899',
    surface: 'metal',
  },
  space: {
    id: 'space',
    name: 'Orbit Citadel Obby',
    skyTopHex: '#020617',
    skyHorizonHex: '#1E3A8A',
    fogHex: '#0F172A',
    solidHex: '#334155',
    solidAltHex: '#475569',
    accentHex: '#38BDF8',
    surface: 'metal',
  },
};

export interface ParkourPlatformDef {
  id: number;
  kind: ParkourPlatformKind;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  colorHex: string;
  moveAmp?: number;
  moveSpeed?: number;
  phase?: number;
  spinSpeed?: number;
  hasCoins?: boolean;
  checkpointIndex?: number;
}

export interface ParkourLevelData {
  level: number;
  title: string;
  biome: ParkourBiomeStyle;
  difficultyLabel: string;
  rewardCoins: number;
  rewardXp: number;
  platforms: ParkourPlatformDef[];
  killY: number;
  totalCheckpoints: number;
}

const BIOME_ORDER: ParkourBiomeId[] = ['metro', 'desert', 'forest', 'snow', 'cyber', 'space'];

function seededRandom(seed: number): () => number {
  let s = (seed * 1664525 + 1013904223) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const TOTAL_PARKOUR_LEVELS = 50;

export function getParkourBiomeForLevel(levelNum: number): ParkourBiomeStyle {
  const clamped = Math.max(1, Math.min(TOTAL_PARKOUR_LEVELS, Math.floor(levelNum)));
  const idx = Math.floor((clamped - 1) / 9) % BIOME_ORDER.length;
  return PARKOUR_BIOMES[BIOME_ORDER[idx]];
}

export function generateParkourLevel(levelNum: number): ParkourLevelData {
  const level = Math.max(1, Math.min(TOTAL_PARKOUR_LEVELS, Math.floor(levelNum)));
  const biome = getParkourBiomeForLevel(level);
  const rand = seededRandom(level * 9973 + 42);

  // Progression tuning across Levels 1..50 (every gap stays mathematically reachable!)
  const t = (level - 1) / (TOTAL_PARKOUR_LEVELS - 1); // 0..1
  const platformCount = 9 + Math.min(18, Math.floor(level * 0.36));
  const difficultyLabel =
    level <= 10 ? 'Mudah' : level <= 22 ? 'Menengah' : level <= 36 ? 'Sulit' : 'Master';

  const platforms: ParkourPlatformDef[] = [];
  let cx = 0;
  let cy = 0;
  let cz = 0;
  let minY = 0;
  let checkpointIndex = 0;

  // Start pad
  platforms.push({
    id: 0,
    kind: 'start',
    x: 0,
    y: 0,
    z: 0,
    w: 5.8,
    h: 1.0,
    d: 5.8,
    colorHex: biome.solidHex,
  });

  const palette = ['#38BDF8', '#FACC15', '#34D399', '#F472B6', '#A78BFA', biome.accentHex];

  for (let i = 1; i <= platformCount; i += 1) {
    const isCheckpoint = i % 5 === 0 && i < platformCount - 1;
    let kind: ParkourPlatformKind = 'solid';

    if (isCheckpoint) {
      kind = 'checkpoint';
    } else {
      const r = rand();
      if (level >= 3 && r < 0.14 + t * 0.1) kind = 'moving_x';
      else if (level >= 6 && r < 0.24 + t * 0.08) kind = 'bounce';
      else if (level >= 8 && r < 0.34 + t * 0.1) kind = 'spinner';
      else if (level >= 10 && r < 0.44 + t * 0.09) kind = 'moving_y';
      else if (level >= 5 && r < 0.54 + t * 0.1) kind = 'lava';
      else kind = 'solid';
    }

    const prev = platforms[platforms.length - 1];
    const baseW = isCheckpoint ? 5.2 : Math.max(2.15, 4.1 - t * 1.45 - (kind === 'solid' && i > 2 ? rand() * 0.45 : 0));
    const baseD = isCheckpoint ? 4.8 : kind === 'lava' ? 4.4 : kind === 'spinner' ? 4.2 : Math.max(2.25, 4.0 - t * 1.15);

    // Safe reachable horizontal gap between edges (max jump reach single ~8.1m, double ~14.5m)
    const gap = Math.min(4.6, 1.9 + t * 1.9 + rand() * 0.85);
    const prevWasBounce = prev.kind === 'bounce';

    const dy = prevWasBounce
      ? 3.0 + rand() * 1.1
      : isCheckpoint
        ? 0.2
        : (rand() - 0.32) * (1.2 + t * 0.9);
    const clampedDy = prevWasBounce ? dy : Math.max(-1.4, Math.min(1.65, dy));

    const maxLateral = Math.min(3.8, 1.4 + t * 2.2);
    const dx = isCheckpoint ? -cx * 0.5 : (rand() - 0.5) * 2 * maxLateral;

    cx = Math.max(-7.5, Math.min(7.5, cx + dx));
    cy += clampedDy;
    cz -= prev.d * 0.5 + gap + baseD * 0.5;
    minY = Math.min(minY, cy);

    if (isCheckpoint) checkpointIndex += 1;

    const colorHex =
      kind === 'checkpoint'
        ? '#10B981'
        : kind === 'bounce'
          ? '#FACC15'
          : kind === 'lava'
            ? '#DC2626'
            : i % 2 === 0
              ? biome.solidHex
              : palette[(level + i) % palette.length];

    platforms.push({
      id: i,
      kind,
      x: Number(cx.toFixed(2)),
      y: Number(cy.toFixed(2)),
      z: Number(cz.toFixed(2)),
      w: Number(baseW.toFixed(2)),
      h: 0.9,
      d: Number(baseD.toFixed(2)),
      colorHex,
      moveAmp: kind === 'moving_x' ? 2.1 + t * 1.4 : kind === 'moving_y' ? 1.35 + t * 0.8 : undefined,
      moveSpeed: kind === 'moving_x' || kind === 'moving_y' ? 1.15 + t * 0.95 + rand() * 0.35 : undefined,
      phase: rand() * Math.PI * 2,
      spinSpeed: kind === 'spinner' ? (1.6 + t * 1.5) * (rand() < 0.5 ? 1 : -1) : undefined,
      hasCoins: !isCheckpoint && kind !== 'lava' && rand() < 0.58,
      checkpointIndex: isCheckpoint ? checkpointIndex : undefined,
    });
  }

  // Finish Portal Platform
  const last = platforms[platforms.length - 1];
  const finishD = 6.2;
  const finishGap = last.kind === 'bounce' ? 3.2 : 2.3;
  const finishY = last.kind === 'bounce' ? last.y + 3.1 : last.y + 0.4;
  platforms.push({
    id: platformCount + 1,
    kind: 'finish',
    x: last.x,
    y: Number(finishY.toFixed(2)),
    z: Number((last.z - last.d * 0.5 - finishGap - finishD * 0.5).toFixed(2)),
    w: 6.2,
    h: 1.0,
    d: finishD,
    colorHex: '#F59E0B',
  });

  return {
    level,
    title: `Stage ${level}: ${biome.name}`,
    biome,
    difficultyLabel,
    rewardCoins: 65 + level * 15,
    rewardXp: 55 + level * 12,
    platforms,
    killY: minY - 12,
    totalCheckpoints: checkpointIndex,
  };
}
