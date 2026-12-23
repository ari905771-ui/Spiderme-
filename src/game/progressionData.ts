import type {
  AchievementDef,
  ActiveBiomeId,
  BattlePassTier,
  DailyRewardItem,
  LeaderboardRow,
  LuckySpinSlice,
  MapBiomeDef,
  MissionDef,
  PowerupDef,
  RankTierDef,
  RankTierId,
  RunSummary,
} from './types';

export const RANK_TIERS: RankTierDef[] = [
  {
    id: 'silver',
    name: 'Silver',
    subtitle: 'Divisi Pelari Perak',
    minRp: 0,
    maxRp: 999,
    accentHex: '#94A3B8',
    rewardCoins: 300,
  },
  {
    id: 'golden',
    name: 'Golden',
    subtitle: 'Divisi Cahaya Emas',
    minRp: 1000,
    maxRp: 2499,
    accentHex: '#FBBF24',
    rewardCoins: 650,
  },
  {
    id: 'epic',
    name: 'Epic',
    subtitle: 'Divisi Kristal Ungu',
    minRp: 2500,
    maxRp: 4499,
    accentHex: '#C084FC',
    rewardCoins: 1100,
  },
  {
    id: 'elite',
    name: 'Elite',
    subtitle: 'Divisi Garda Zamrud',
    minRp: 4500,
    maxRp: 6999,
    accentHex: '#34D399',
    rewardCoins: 1800,
  },
  {
    id: 'menor',
    name: 'Menor',
    subtitle: 'Divisi Mahkota Agung Menor',
    minRp: 7000,
    maxRp: 999999,
    accentHex: '#FB7185',
    rewardCoins: 3500,
  },
];

export function getRankTierForRp(rp: number): RankTierDef {
  const safeRp = Math.max(0, Math.floor(rp));
  for (let i = RANK_TIERS.length - 1; i >= 0; i -= 1) {
    if (safeRp >= RANK_TIERS[i].minRp) return RANK_TIERS[i];
  }
  return RANK_TIERS[0];
}

export function getNextRankTier(tierId: RankTierId): RankTierDef | null {
  const idx = RANK_TIERS.findIndex((t) => t.id === tierId);
  if (idx < 0 || idx >= RANK_TIERS.length - 1) return null;
  return RANK_TIERS[idx + 1];
}

export function calculateRankedDelta(score: number, distance: number, currentRp: number, duelWon?: boolean): number {
  if (duelWon === true) {
    return Math.min(260, 110 + Math.floor(score / 450));
  }
  if (duelWon === false) {
    return currentRp >= 1000 ? -25 : 15;
  }
  const performance = Math.floor(score / 180 + distance / 18);
  if (score < 1200 && currentRp >= 1000) {
    return -20;
  }
  return Math.max(15, Math.min(240, performance));
}

export const MAP_BIOMES: MapBiomeDef[] = [
  {
    id: 'city',
    name: 'Metro Skyline',
    subtitle: 'Jalan raya kota, bus ekspres & kereta cepat',
    modelFile: 'city.glb',
    skyTopHex: '#0F172A',
    skyHorizonHex: '#38BDF8',
    fogHex: '#1E293B',
    trackHex: '#1E293B',
    laneLineHex: '#38BDF8',
    accentHex: '#F97316',
    defaultWeather: 'clear',
  },
  {
    id: 'desert',
    name: 'Red Canyon',
    subtitle: 'Ngarai pasir keemasan, kaktus & badai debu',
    modelFile: 'desert.glb',
    skyTopHex: '#7C2D12',
    skyHorizonHex: '#FBBF24',
    fogHex: '#92400E',
    trackHex: '#78350F',
    laneLineHex: '#FDE047',
    accentHex: '#F59E0B',
    defaultWeather: 'sandstorm',
  },
  {
    id: 'forest',
    name: 'Emerald Canopy',
    subtitle: 'Jembatan kayu hutan pinus & hujan tropis',
    modelFile: 'forest.glb',
    skyTopHex: '#064E3B',
    skyHorizonHex: '#34D399',
    fogHex: '#065F46',
    trackHex: '#14532D',
    laneLineHex: '#6EE7B7',
    accentHex: '#10B981',
    defaultWeather: 'rain',
  },
  {
    id: 'snow',
    name: 'Glacier Ridge',
    subtitle: 'Lintasan es kristal & hujan salju lebat',
    modelFile: 'snow.glb',
    skyTopHex: '#0C4A6E',
    skyHorizonHex: '#E0F2FE',
    fogHex: '#38BDF8',
    trackHex: '#0F3A56',
    laneLineHex: '#BAE6FD',
    accentHex: '#E0F2FE',
    defaultWeather: 'snow',
  },
  {
    id: 'cyberpunk',
    name: 'Hyper District',
    subtitle: 'Monorel neon magenta, hologram & badai listrik',
    modelFile: 'cyberpunk.glb',
    skyTopHex: '#1E1B4B',
    skyHorizonHex: '#EC4899',
    fogHex: '#311042',
    trackHex: '#111827',
    laneLineHex: '#EC4899',
    accentHex: '#22D3EE',
    defaultWeather: 'neon_storm',
  },
  {
    id: 'space',
    name: 'Orbital Starway',
    subtitle: 'Jembatan stasiun luar angkasa & hujan meteor',
    modelFile: 'space.glb',
    skyTopHex: '#020617',
    skyHorizonHex: '#6366F1',
    fogHex: '#090D24',
    trackHex: '#0F172A',
    laneLineHex: '#818CF8',
    accentHex: '#38BDF8',
    defaultWeather: 'meteor_dust',
  },
];

export const ACTIVE_BIOME_IDS: ActiveBiomeId[] = ['city', 'desert', 'forest', 'snow', 'cyberpunk', 'space'];

export function getMapBiomeDef(id: ActiveBiomeId): MapBiomeDef {
  return MAP_BIOMES.find((m) => m.id === id) || MAP_BIOMES[0];
}

export const POWERUPS: PowerupDef[] = [
  {
    id: 'magnet',
    name: 'Coin Magnet',
    description: 'Menarik seluruh koin dari 3 jalur secara otomatis.',
    shopPrice: 180,
    upgradeBaseCost: 220,
    baseDurationSec: 8,
    colorHex: '#38BDF8',
    isConsumable: false,
  },
  {
    id: 'double_coin',
    name: 'Double Coin',
    description: 'Menggandakan setiap koin yang diambil selama aktif.',
    shopPrice: 220,
    upgradeBaseCost: 260,
    baseDurationSec: 10,
    colorHex: '#FACC15',
    isConsumable: false,
  },
  {
    id: 'shield',
    name: 'Energy Shield',
    description: 'Melindungi dari 1 benturan rintangan dengan gelombang kejut.',
    shopPrice: 240,
    upgradeBaseCost: 280,
    baseDurationSec: 12,
    colorHex: '#34D399',
    isConsumable: false,
  },
  {
    id: 'speed_boost',
    name: 'Speed Boost',
    description: 'Akselerasi turbo kebal rintangan dan pengganda skor.',
    shopPrice: 260,
    upgradeBaseCost: 300,
    baseDurationSec: 6,
    colorHex: '#F97316',
    isConsumable: false,
  },
  {
    id: 'hoverboard',
    name: 'Hoverboard',
    description: 'Tekan tombol Board atau H untuk meluncur & menahan 1 tabrakan.',
    shopPrice: 150,
    upgradeBaseCost: 240,
    baseDurationSec: 14,
    colorHex: '#A855F7',
    isConsumable: true,
  },
  {
    id: 'revive_token',
    name: 'Revive Token',
    description: 'Bangkit kembali di lokasi terakhir saat game over.',
    shopPrice: 350,
    upgradeBaseCost: 0,
    baseDurationSec: 0,
    colorHex: '#EC4899',
    isConsumable: true,
  },
  {
    id: 'xp_booster',
    name: 'XP Booster',
    description: 'Meningkatkan perolehan XP 2x lipat sepanjang sesi lari.',
    shopPrice: 200,
    upgradeBaseCost: 250,
    baseDurationSec: 15,
    colorHex: '#6366F1',
    isConsumable: false,
  },
];

export const MISSIONS: MissionDef[] = [
  { id: 'd_dist', period: 'daily', title: 'Lari sejauh 600m', metric: 'distance', target: 600, rewardCoins: 180, rewardXp: 120 },
  { id: 'd_coins', period: 'daily', title: 'Kumpulkan 75 koin', metric: 'coins', target: 75, rewardCoins: 200, rewardXp: 140 },
  { id: 'd_jumps', period: 'daily', title: 'Lakukan 20 lompatan', metric: 'jumps', target: 20, rewardCoins: 150, rewardXp: 100 },
  { id: 'w_dist', period: 'weekly', title: 'Tempuh total 4.500m', metric: 'distance', target: 4500, rewardCoins: 650, rewardXp: 450 },
  { id: 'w_power', period: 'weekly', title: 'Ambil 18 power-up', metric: 'powerups', target: 18, rewardCoins: 550, rewardXp: 380 },
  { id: 'm_runs', period: 'monthly', title: 'Selesaikan 25 sesi lari', metric: 'runs', target: 25, rewardCoins: 1800, rewardXp: 1200 },
  { id: 'm_score', period: 'monthly', title: 'Raih total skor 50.000', metric: 'score', target: 50000, rewardCoins: 2200, rewardXp: 1500 },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'ach_first_run', title: 'Langkah Pertama', description: 'Selesaikan 1 sesi lari pertama.', metric: 'totalRuns', target: 1, rewardCoins: 150, rewardXp: 100 },
  { id: 'ach_500m', title: 'Pelari Kota', description: 'Capai jarak terbaik 500m dalam 1 lari.', metric: 'bestDistance', target: 500, rewardCoins: 300, rewardXp: 220 },
  { id: 'ach_1500m', title: 'Penjelajah Tanpa Batas', description: 'Capai jarak terbaik 1.500m dalam 1 lari.', metric: 'bestDistance', target: 1500, rewardCoins: 900, rewardXp: 600 },
  { id: 'ach_coins_500', title: 'Kolektor Emas', description: 'Kumpulkan total 500 koin sepanjang masa.', metric: 'totalCoinsEarned', target: 500, rewardCoins: 350, rewardXp: 250 },
  { id: 'ach_score_10k', title: 'Skor Elit', description: 'Cetak skor terbaik minimal 10.000.', metric: 'highScore', target: 10000, rewardCoins: 700, rewardXp: 500 },
  { id: 'ach_lv5', title: 'Veteran Dash', description: 'Capai Akun Level 5.', metric: 'level', target: 5, rewardCoins: 500, rewardXp: 300 },
  { id: 'ach_squad', title: 'Skuad Lengkap', description: 'Buka seluruh 6 karakter utama.', metric: 'unlockedCharacters', target: 6, rewardCoins: 1500, rewardXp: 900 },
];

export const DAILY_REWARDS: DailyRewardItem[] = [
  { day: 1, label: '250 Koin', coins: 250 },
  { day: 2, label: '400 Koin', coins: 400 },
  { day: 3, label: '300 Koin + 1 Revive', coins: 300, reviveTokens: 1 },
  { day: 4, label: '600 Koin', coins: 600 },
  { day: 5, label: '500 Koin + 2 XP Boost', coins: 500, xpBoosters: 2 },
  { day: 6, label: '900 Koin', coins: 900 },
  { day: 7, label: '1.800 Koin + 2 Revive', coins: 1800, reviveTokens: 2 },
];

export const LUCKY_SPIN_SLICES: LuckySpinSlice[] = [
  { id: 'spin_100', label: '100 Koin', coins: 100, colorHex: '#0EA5E9' },
  { id: 'spin_250', label: '250 Koin', coins: 250, colorHex: '#6366F1' },
  { id: 'spin_rev', label: '1 Revive Token', coins: 50, reviveTokens: 1, colorHex: '#EC4899' },
  { id: 'spin_500', label: '500 Koin', coins: 500, colorHex: '#10B981' },
  { id: 'spin_xp', label: '2 XP Booster', coins: 80, xpBoosters: 2, colorHex: '#8B5CF6' },
  { id: 'spin_150', label: '150 Koin', coins: 150, colorHex: '#F97316' },
  { id: 'spin_1000', label: 'JACKPOT 1.000', coins: 1000, colorHex: '#FACC15' },
  { id: 'spin_350', label: '350 Koin', coins: 350, colorHex: '#14B8A6' },
];

export const BATTLE_PASS_TIERS: BattlePassTier[] = Array.from({ length: 12 }, (_, idx) => {
  const tier = idx + 1;
  return {
    tier,
    xpRequired: tier * 350,
    freeRewardLabel: `${150 + tier * 60} Koin`,
    freeCoins: 150 + tier * 60,
    premiumRewardLabel: `${400 + tier * 120} Koin`,
    premiumCoins: 400 + tier * 120,
  };
});

export interface TopUpPackageDef {
  id: 'pack_starter' | 'pack_turbo' | 'pack_ultimate';
  name: string;
  priceIdr: number;
  coins: number;
  bonusCoins: number;
  grantVip: 1 | 2 | 3;
  tagline: string;
}

export const TOPUP_PACKAGES: TopUpPackageDef[] = [
  {
    id: 'pack_starter',
    name: 'Dash Starter Pack',
    priceIdr: 15000,
    coins: 600,
    bonusCoins: 150,
    grantVip: 1,
    tagline: '750 Total Koin + Status VIP 1',
  },
  {
    id: 'pack_turbo',
    name: 'Turbo Pro Bundle',
    priceIdr: 45000,
    coins: 2000,
    bonusCoins: 600,
    grantVip: 2,
    tagline: '2.600 Total Koin + Status VIP 2',
  },
  {
    id: 'pack_ultimate',
    name: 'Ultimate Champion Vault',
    priceIdr: 129000,
    coins: 6000,
    bonusCoins: 2000,
    grantVip: 3,
    tagline: '8.000 Total Koin + VIP 3 + Battle Pass',
  },
];

export const SEEDED_RIVALS: LeaderboardRow[] = [
  { uid: 'npc_aria', playerName: 'AriaBlitz', characterId: 'ninja', highScore: 28400, bestDistance: 1940, rankPoints: 7420, level: 11, vipLevel: 2, isFriend: true },
  { uid: 'npc_zoro', playerName: 'VoltTitan', characterId: 'robot', highScore: 22150, bestDistance: 1520, rankPoints: 5180, level: 9, vipLevel: 1, isFriend: true },
  { uid: 'npc_mika', playerName: 'MikaSky', characterId: 'runner', highScore: 16800, bestDistance: 1180, rankPoints: 3250, level: 7, vipLevel: 0 },
  { uid: 'npc_drax', playerName: 'DraxPulse', characterId: 'robot', highScore: 12450, bestDistance: 910, rankPoints: 1640, level: 6, vipLevel: 1 },
  { uid: 'npc_hana', playerName: 'HanaZero', characterId: 'ninja', highScore: 8900, bestDistance: 670, rankPoints: 580, level: 4, vipLevel: 0 },
];

export function evaluateRunAntiCheat(run: RunSummary): { flagged: boolean; reason: string } {
  const duration = Math.max(1, run.durationSec);
  const avgSpeedMps = run.distance / duration;
  const coinsPerSec = run.coinsCollected / duration;
  if (avgSpeedMps > 85) {
    return { flagged: true, reason: `Kecepatan rata-rata tidak wajar (${avgSpeedMps.toFixed(1)} m/s).` };
  }
  if (coinsPerSec > 18 && run.coinsCollected > 250) {
    return { flagged: true, reason: `Rasio koin per detik melampaui batas (${coinsPerSec.toFixed(1)}/s).` };
  }
  if (run.score > run.distance * 80 + run.coinsCollected * 50 + 5000) {
    return { flagged: true, reason: 'Anomali pengali skor terdeteksi.' };
  }
  return { flagged: false, reason: 'Validasi sesi bersih.' };
}
