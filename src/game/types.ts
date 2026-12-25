export type CharacterId =
  | 'runner'
  | 'ninja'
  | 'robot'
  | 'fictor'
  | 'anime'
  | 'roblox'
  | 'spider'
  | 'venom'
  | 'dokter'
  | 'antman'
  | 'wasp'
  | 'falcon'
  | 'winter'
  | 'hawkeye'
  | 'widow'
  | 'scarlet'
  | 'vision'
  | 'warmachine'
  | 'starlord'
  | 'groot'
  | 'rocket'
  | 'drax'
  | 'gamora'
  | 'captainm'
  | 'wolverine'
  | 'deadpool'
  | 'moonknight'
  | 'shangchi'
  | 'silversurf'
  | 'law';

export type AnimationClipName =
  | 'Idle'
  | 'Run'
  | 'NarutoRun'
  | 'Jump'
  | 'Roll'
  | 'Fall'
  | 'Death'
  | 'Victory'
  | 'Ride'
  | 'Dance'
  | 'Cough'
  | 'WebShot'
  | 'Vomit'
  | 'Faint'
  | 'Eat'
  | 'Perch'
  | 'WebSwing'
  | 'LampZip'
  | 'HeroDrop'
  | 'HeroSlam'
  | 'SkillCast'
  | 'JetFly'
  | 'HammerFly'
  | 'Levitate'
  | 'TitanLeap'
  | 'ShieldGlide'
  | 'MeleePunch1'
  | 'MeleePunch2'
  | 'MeleeKick'
  | 'NinjaPanic';

export interface CharacterStats {
  speed: number; // 1..100
  jump: number; // 1..100
  magnet: number; // 1..100
  luck: number; // 1..100
}

export interface SkinDef {
  id: string;
  characterId: CharacterId;
  name: string;
  price: number;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  description: string;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  role: string;
  tagline: string;
  price: number;
  modelFile: string;
  baseStats: CharacterStats;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
}

export interface HoverboardDef {
  id: string;
  name: string;
  price: number;
  speedBonusPct: number;
  primaryHex: string;
  glowHex: string;
  description: string;
}

export type PetBuffType = 'coin_magnet' | 'coin_bonus' | 'xp_bonus' | 'luck_bonus';

export interface PetDef {
  id: string;
  name: string;
  species: 'drone_pup' | 'cyber_fox' | 'astro_owl' | 'ice_cub';
  price: number;
  buffType: PetBuffType;
  buffLabel: string;
  baseBuffPct: number;
  primaryHex: string;
  accentHex: string;
}

export interface CosmeticTrailDef {
  id: string;
  name: string;
  price: number;
  trailHex: string;
  description: string;
}

export type PowerupId =
  | 'magnet'
  | 'double_coin'
  | 'shield'
  | 'speed_boost'
  | 'hoverboard'
  | 'revive_token'
  | 'xp_booster';

export interface PowerupDef {
  id: PowerupId;
  name: string;
  description: string;
  shopPrice: number;
  upgradeBaseCost: number;
  baseDurationSec: number;
  colorHex: string;
  isConsumable: boolean;
}

export type MapBiomeId = 'city' | 'desert' | 'forest' | 'snow' | 'cyberpunk' | 'space' | 'random';
export type ActiveBiomeId = Exclude<MapBiomeId, 'random'>;

export type DayNightMode = 'auto' | 'day' | 'sunset' | 'night';
export type WeatherMode = 'auto' | 'clear' | 'rain' | 'snow' | 'sandstorm' | 'neon_storm' | 'meteor_dust';
export type GraphicsQuality = 'lite' | 'hd' | 'ultra';

export interface MapBiomeDef {
  id: ActiveBiomeId;
  name: string;
  subtitle: string;
  modelFile: string;
  skyTopHex: string;
  skyHorizonHex: string;
  fogHex: string;
  trackHex: string;
  laneLineHex: string;
  accentHex: string;
  defaultWeather: Exclude<WeatherMode, 'auto'>;
}

export type MissionPeriod = 'daily' | 'weekly' | 'monthly';
export type MissionMetric = 'distance' | 'coins' | 'runs' | 'jumps' | 'powerups' | 'score';

export interface MissionDef {
  id: string;
  period: MissionPeriod;
  title: string;
  metric: MissionMetric;
  target: number;
  rewardCoins: number;
  rewardXp: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  metric: 'totalRuns' | 'bestDistance' | 'highScore' | 'totalCoinsEarned' | 'level' | 'unlockedCharacters';
  target: number;
  rewardCoins: number;
  rewardXp: number;
}

export interface DailyRewardItem {
  day: number;
  label: string;
  coins: number;
  reviveTokens?: number;
  xpBoosters?: number;
}

export interface LuckySpinSlice {
  id: string;
  label: string;
  coins: number;
  reviveTokens?: number;
  xpBoosters?: number;
  colorHex: string;
}

export interface BattlePassTier {
  tier: number;
  xpRequired: number;
  freeRewardLabel: string;
  freeCoins: number;
  premiumRewardLabel: string;
  premiumCoins: number;
}

export interface GltfCatalogEntry {
  key: string;
  filename: string;
  category: 'character' | 'coin' | 'obstacle' | 'map';
  label: string;
}

export interface GhostFrame {
  t: number;
  lane: number;
  y: number;
  action: 'run' | 'jump' | 'roll' | 'hover';
}

export interface GhostRecording {
  characterId: CharacterId;
  playerName: string;
  bestDistance: number;
  frames: GhostFrame[];
}

export type RankTierId = 'silver' | 'golden' | 'epic' | 'elite' | 'menor';
export type RunMode = 'casual' | 'subway' | 'ranked' | 'multiplayer';

export interface RankTierDef {
  id: RankTierId;
  name: string;
  subtitle: string;
  minRp: number;
  maxRp: number;
  accentHex: string;
  rewardCoins: number;
}

export interface RankedMatchRecord {
  id: string;
  mode: 'ranked' | 'duel';
  score: number;
  distance: number;
  rpDelta: number;
  tierAfter: RankTierId;
  won?: boolean;
  ts: number;
}

export interface LeaderboardRow {
  uid: string;
  playerName: string;
  characterId: CharacterId;
  highScore: number;
  bestDistance: number;
  rankPoints: number;
  level: number;
  vipLevel: number;
  isFriend?: boolean;
  isLocalPlayer?: boolean;
}

export interface MultiplayerPlayerState {
  playerId: string;
  name: string;
  characterId: CharacterId;
  rankTier: RankTierId;
  rankPoints: number;
  lane: number;
  distance: number;
  score: number;
  coins: number;
  y: number;
  action: string;
  ready: boolean;
  crashed: boolean;
  finished: boolean;
}

export interface MultiplayerRoomSnapshot {
  roomCode: string;
  mode: 'score_duel' | 'coop';
  mapId: ActiveBiomeId;
  durationSec: number;
  remainingSec: number;
  targetScore: number;
  targetDistance: number;
  coopCoinTarget: number;
  status: 'waiting' | 'running' | 'finished';
  winnerPlayerId: string | null;
  winnerName: string | null;
  coopSuccess: boolean;
  totalCoopDistance: number;
  totalCoopCoins: number;
  players: MultiplayerPlayerState[];
}

export interface AuthSessionUser {
  uid: string;
  username: string;
  email: string;
  provider: 'guest' | 'google' | 'custom';
}

export interface GameSettings {
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicMuted: boolean;
  sfxMuted: boolean;
  graphicsQuality: GraphicsQuality;
  enableBloom: boolean;
  showFps: boolean;
  vibration: boolean;
  dayNightMode: DayNightMode;
  weatherMode: WeatherMode;
  ghostEnabled: boolean;
}

export interface PlayerSaveData {
  playerName: string;
  friendCode: string;
  coins: number;
  xp: number;
  level: number;
  rankPoints: number;
  rankedMatches: number;
  rankedWins: number;
  claimedRankTiers: RankTierId[];
  rankedHistory: RankedMatchRecord[];
  vipLevel: 0 | 1 | 2 | 3;
  bestScore: number;
  bestDistance: number;
  totalRuns: number;
  totalCoinsEarned: number;
  totalDistance: number;
  totalJumps: number;
  totalPowerups: number;
  selectedCharacterId: CharacterId;
  unlockedCharacters: CharacterId[];
  characterLevels: Record<CharacterId, number>;
  selectedSkinId: string;
  unlockedSkins: string[];
  selectedHoverboardId: string;
  unlockedHoverboards: string[];
  selectedPetId: string | null;
  unlockedPets: string[];
  petLevels: Record<string, number>;
  selectedTrailId: string;
  unlockedTrails: string[];
  selectedMapId: MapBiomeId;
  powerupLevels: Record<'magnet' | 'double_coin' | 'shield' | 'speed_boost' | 'hoverboard' | 'xp_booster', number>;
  inventory: {
    hoverboardCharges: number;
    reviveTokens: number;
    xpBoosters: number;
    mysteryBoxes: number;
    rewardChests: number;
  };
  missionProgress: Record<string, number>;
  claimedMissions: string[];
  unlockedAchievements: string[];
  claimedAchievements: string[];
  dailyRewardStreak: number;
  lastDailyClaimDate: string;
  lastLuckySpinDate: string;
  battlePassPremium: boolean;
  claimedPassTiers: number[];
  parkourUnlockedLevel: number;
  parkourBestTimes: Record<number, number>;
  parkourCompletedLevels: number[];
  friends: string[];
  ghostRecording: GhostRecording | null;
  settings: GameSettings;
}

export interface ActivePowerupHud {
  id: PowerupId;
  label: string;
  remainingSec: number;
  maxSec: number;
  colorHex: string;
}

export interface RunnerHudSnapshot {
  score: number;
  distance: number;
  runCoins: number;
  speedKmh: number;
  fps: number;
  biomeId: ActiveBiomeId;
  biomeName: string;
  weatherLabel: string;
  timeOfDayLabel: string;
  hoverboardActive: boolean;
  shieldActive: boolean;
  comboCount: number;
  activePowerups: ActivePowerupHud[];
  isPaused: boolean;
  isDead: boolean;
  canRevive: boolean;
}

export interface RunSummary {
  score: number;
  distance: number;
  coinsCollected: number;
  jumps: number;
  rolls: number;
  powerupsCollected: number;
  xpEarned: number;
  biomeId: ActiveBiomeId;
  durationSec: number;
  ghostFrames: GhostFrame[];
  antiCheatFlagged: boolean;
  antiCheatReason: string;
}

export type NetworkMode = 'online' | 'offline';

export type WorldVehicleKind = 'foot' | 'car' | 'cross' | 'plane';

export interface WorldEmoteDef {
  id: string;
  emoji: string;
  label: string;
  isDance?: boolean;
}

export const WORLD_EMOTES: WorldEmoteDef[] = [
  { id: 'dance', emoji: '💃', label: 'Joget', isDance: true },
  { id: 'disco', emoji: '🕺', label: 'Disko', isDance: true },
  { id: 'laugh', emoji: '😂', label: 'Ngakak' },
  { id: 'rofl', emoji: '🤣', label: 'Guling' },
  { id: 'cool', emoji: '😎', label: 'Santai' },
  { id: 'fire', emoji: '🔥', label: 'Gaspol' },
  { id: 'wave', emoji: '👋', label: 'Halo' },
  { id: 'party', emoji: '🎉', label: 'Pesta', isDance: true },
  { id: 'heart', emoji: '❤️', label: 'Hati' },
  { id: 'love', emoji: '🥰', label: 'Gemes' },
  { id: 'cry', emoji: '😭', label: 'Nangis' },
  { id: 'angry', emoji: '😡', label: 'Marah' },
  { id: 'shock', emoji: '😱', label: 'Kaget' },
  { id: 'think', emoji: '🤔', label: 'Mikir' },
  { id: 'sleep', emoji: '😴', label: 'Tidur' },
  { id: 'clap', emoji: '👏', label: 'Tepuk' },
  { id: 'flex', emoji: '💪', label: 'Pamer otot' },
  { id: 'shrug', emoji: '🤷', label: 'Bingung' },
  { id: 'facepalm', emoji: '🤦', label: 'Aduh' },
  { id: 'skull', emoji: '💀', label: 'Kocak parah' },
];

export interface WorldPlayerState {
  playerId: string;
  name: string;
  characterId: CharacterId;
  skinId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vehicle: WorldVehicleKind;
  action: 'idle' | 'run' | 'jump' | 'dance' | 'drive';
  emoteEmoji: string;
  emoteTs: number;
  coins: number;
}

