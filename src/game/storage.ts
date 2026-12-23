import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { ALL_CHARACTER_IDS, DEFAULT_UNLOCKED_SKIN_IDS } from './characters';
import {
  ACHIEVEMENTS,
  calculateRankedDelta,
  getRankTierForRp,
  MISSIONS,
  SEEDED_RIVALS,
} from './progressionData';
import type {
  CharacterId,
  LeaderboardRow,
  PlayerSaveData,
  RunMode,
  RunSummary,
} from './types';

const STORAGE_KEY = 'runner_dash_ultimate_v1';

export function xpNeededForLevel(level: number): number {
  return Math.floor(250 * Math.pow(level, 1.25));
}

export function createDefaultSave(playerName = 'Sprinter'): PlayerSaveData {
  const randomCode = Math.random().toString(36).slice(2, 7).toUpperCase();
  return {
    playerName,
    friendCode: `RD-${randomCode}`,
    coins: 500,
    xp: 0,
    level: 1,
    rankPoints: 0,
    rankedMatches: 0,
    rankedWins: 0,
    claimedRankTiers: ['silver'],
    rankedHistory: [],
    vipLevel: 0,
    bestScore: 0,
    bestDistance: 0,
    totalRuns: 0,
    totalCoinsEarned: 0,
    totalDistance: 0,
    totalJumps: 0,
    totalPowerups: 0,
    selectedCharacterId: 'spider',
    unlockedCharacters: [...ALL_CHARACTER_IDS],
    characterLevels: Object.fromEntries(ALL_CHARACTER_IDS.map((id) => [id, 1])) as Record<CharacterId, number>,
    selectedSkinId: 'spider_default',
    unlockedSkins: [...DEFAULT_UNLOCKED_SKIN_IDS],
    selectedHoverboardId: 'board_sky',
    unlockedHoverboards: ['board_sky'],
    selectedPetId: null,
    unlockedPets: [],
    petLevels: {},
    selectedTrailId: 'trail_cyan',
    unlockedTrails: ['trail_cyan'],
    selectedMapId: 'city',
    powerupLevels: {
      magnet: 1,
      double_coin: 1,
      shield: 1,
      speed_boost: 1,
      hoverboard: 1,
      xp_booster: 1,
    },
    inventory: {
      hoverboardCharges: 3,
      reviveTokens: 2,
      xpBoosters: 1,
      mysteryBoxes: 1,
      rewardChests: 1,
    },
    missionProgress: {},
    claimedMissions: [],
    unlockedAchievements: [],
    claimedAchievements: [],
    dailyRewardStreak: 0,
    lastDailyClaimDate: '',
    lastLuckySpinDate: '',
    battlePassPremium: false,
    claimedPassTiers: [],
    parkourUnlockedLevel: 1,
    parkourBestTimes: {},
    parkourCompletedLevels: [],
    friends: ['AriaBlitz', 'VoltTitan'],
    ghostRecording: null,
    settings: {
      musicVolume: 0.55,
      sfxVolume: 0.85,
      musicMuted: false,
      sfxMuted: false,
      graphicsQuality: 'hd',
      enableBloom: true,
      showFps: true,
      vibration: true,
      dayNightMode: 'auto',
      weatherMode: 'auto',
      ghostEnabled: true,
    },
  };
}

export function loadLocalSave(): PlayerSaveData {
  const base = createDefaultSave();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
    const unlockedChars = new Set<PlayerSaveData['unlockedCharacters'][number]>([
      ...(parsed.unlockedCharacters || base.unlockedCharacters),
      ...ALL_CHARACTER_IDS,
    ]);
    const unlockedSkins = new Set<string>([
      ...(parsed.unlockedSkins || base.unlockedSkins),
      ...DEFAULT_UNLOCKED_SKIN_IDS,
    ]);
    return {
      ...base,
      ...parsed,
      unlockedCharacters: Array.from(unlockedChars),
      unlockedSkins: Array.from(unlockedSkins),
      characterLevels: { ...base.characterLevels, ...(parsed.characterLevels || {}) },
      powerupLevels: { ...base.powerupLevels, ...(parsed.powerupLevels || {}) },
      inventory: { ...base.inventory, ...(parsed.inventory || {}) },
      settings: { ...base.settings, ...(parsed.settings || {}) },
      missionProgress: { ...(parsed.missionProgress || {}) },
      parkourBestTimes: { ...(parsed.parkourBestTimes || {}) },
      parkourCompletedLevels: Array.isArray(parsed.parkourCompletedLevels) ? parsed.parkourCompletedLevels : [],
      parkourUnlockedLevel:
        typeof parsed.parkourUnlockedLevel === 'number'
          ? Math.max(1, Math.min(50, parsed.parkourUnlockedLevel))
          : 1,
    };
  } catch {
    return base;
  }
}

export function persistLocalSave(save: PlayerSaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors safely
  }
}

export function grantXpToSave(save: PlayerSaveData, gainedXp: number): PlayerSaveData {
  let xp = save.xp + Math.max(0, Math.floor(gainedXp));
  let level = save.level;
  while (xp >= xpNeededForLevel(level) && level < 999) {
    xp -= xpNeededForLevel(level);
    level += 1;
  }
  return { ...save, xp, level };
}

export function applyRunToSave(
  current: PlayerSaveData,
  run: RunSummary,
  options?: { runMode?: RunMode; duelWon?: boolean }
): {
  nextSave: PlayerSaveData;
  newlyUnlockedAchievements: string[];
  rpDelta: number;
  promotedTierId: string | null;
} {
  const safeScore = run.antiCheatFlagged ? 0 : Math.max(0, Math.floor(run.score));
  const safeDistance = run.antiCheatFlagged ? 0 : Math.max(0, Math.floor(run.distance));
  const safeCoins = run.antiCheatFlagged ? 0 : Math.max(0, Math.floor(run.coinsCollected));

  const nextMissionProgress = { ...current.missionProgress };
  for (const m of MISSIONS) {
    const prev = nextMissionProgress[m.id] || 0;
    let delta = 0;
    if (m.metric === 'distance') delta = safeDistance;
    if (m.metric === 'coins') delta = safeCoins;
    if (m.metric === 'runs') delta = 1;
    if (m.metric === 'jumps') delta = run.jumps;
    if (m.metric === 'powerups') delta = run.powerupsCollected;
    if (m.metric === 'score') delta = safeScore;
    nextMissionProgress[m.id] = prev + delta;
  }

  let next: PlayerSaveData = {
    ...current,
    coins: current.coins + safeCoins,
    totalCoinsEarned: current.totalCoinsEarned + safeCoins,
    totalRuns: current.totalRuns + 1,
    totalDistance: current.totalDistance + safeDistance,
    totalJumps: current.totalJumps + run.jumps,
    totalPowerups: current.totalPowerups + run.powerupsCollected,
    bestScore: Math.max(current.bestScore, safeScore),
    bestDistance: Math.max(current.bestDistance, safeDistance),
    missionProgress: nextMissionProgress,
    ghostRecording:
      safeDistance >= current.bestDistance && run.ghostFrames.length > 0
        ? {
            characterId: current.selectedCharacterId,
            playerName: current.playerName,
            bestDistance: safeDistance,
            frames: run.ghostFrames,
          }
        : current.ghostRecording,
  };

  next = grantXpToSave(next, run.xpEarned);

  const newlyUnlockedAchievements: string[] = [];
  const nextAch = new Set(next.unlockedAchievements);

  for (const ach of ACHIEVEMENTS) {
    if (nextAch.has(ach.id)) continue;
    let currentMetric = 0;
    if (ach.metric === 'totalRuns') currentMetric = next.totalRuns;
    if (ach.metric === 'bestDistance') currentMetric = next.bestDistance;
    if (ach.metric === 'highScore') currentMetric = next.bestScore;
    if (ach.metric === 'totalCoinsEarned') currentMetric = next.totalCoinsEarned;
    if (ach.metric === 'level') currentMetric = next.level;
    if (ach.metric === 'unlockedCharacters') currentMetric = next.unlockedCharacters.length;

    if (currentMetric >= ach.target) {
      nextAch.add(ach.id);
      newlyUnlockedAchievements.push(ach.id);
      next.coins += ach.rewardCoins;
      next = grantXpToSave(next, ach.rewardXp);
    }
  }

  const runMode = options?.runMode || 'casual';
  const prevTier = getRankTierForRp(current.rankPoints);
  let rpDelta = 0;
  let nextRp = current.rankPoints;
  let nextRankedMatches = current.rankedMatches;
  let nextRankedWins = current.rankedWins;
  let nextHistory = current.rankedHistory;

  if ((runMode === 'ranked' || runMode === 'multiplayer') && !run.antiCheatFlagged) {
    rpDelta = calculateRankedDelta(safeScore, safeDistance, current.rankPoints, options?.duelWon);
    nextRp = Math.max(0, Math.min(999999, current.rankPoints + rpDelta));
    nextRankedMatches += 1;
    if (options?.duelWon || (runMode === 'ranked' && rpDelta >= 50)) {
      nextRankedWins += 1;
    }
    const afterTier = getRankTierForRp(nextRp);
    nextHistory = [
      {
        id: `rk_${Date.now()}`,
        mode: (runMode === 'multiplayer' ? 'duel' : 'ranked') as 'duel' | 'ranked',
        score: safeScore,
        distance: safeDistance,
        rpDelta,
        tierAfter: afterTier.id,
        won: options?.duelWon,
        ts: Date.now(),
      },
      ...current.rankedHistory,
    ].slice(0, 15);
  }

  const nextTier = getRankTierForRp(nextRp);
  const promotedTierId = nextTier.minRp > prevTier.minRp ? nextTier.id : null;

  next.rankPoints = nextRp;
  next.rankedMatches = nextRankedMatches;
  next.rankedWins = nextRankedWins;
  next.rankedHistory = nextHistory;
  next.unlockedAchievements = Array.from(nextAch);
  persistLocalSave(next);
  return { nextSave: next, newlyUnlockedAchievements, rpDelta, promotedTierId };
}

export function buildLocalLeaderboard(save: PlayerSaveData): LeaderboardRow[] {
  const playerRow: LeaderboardRow = {
    uid: 'local_player',
    playerName: save.playerName,
    characterId: save.selectedCharacterId,
    highScore: save.bestScore,
    bestDistance: save.bestDistance,
    rankPoints: save.rankPoints,
    level: save.level,
    vipLevel: save.vipLevel,
    isLocalPlayer: true,
  };
  return [...SEEDED_RIVALS, playerRow].sort((a, b) => b.highScore - a.highScore);
}

export async function syncPlayerCloudSave(save: PlayerSaveData): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const cleanName = (save.playerName || 'Runner').trim().slice(0, 28);
  const safeName = cleanName.length >= 2 ? cleanName : 'Runner';
  const charId = /^[a-zA-Z0-9_-]{2,48}$/.test(save.selectedCharacterId) ? save.selectedCharacterId : 'runner';
  const skinId = /^[a-zA-Z0-9_-]{2,64}$/.test(save.selectedSkinId) ? save.selectedSkinId : 'runner_default';
  const frameId = `vip_${Math.max(0, Math.min(3, Math.floor(save.vipLevel)))}`;

  const playerPath = `players/${user.uid}`;
  const lbPath = `leaderboard/${user.uid}`;

  try {
    await setDoc(doc(db, 'players', user.uid), {
      ownerUid: user.uid,
      ninjaName: safeName,
      frameId,
      vipLevel: Math.max(0, Math.min(3, Math.floor(save.vipLevel))),
      coins: Math.max(0, Math.min(9999999, Math.floor(save.coins))),
      xp: Math.max(0, Math.min(99999999, Math.floor(save.xp))),
      level: Math.max(1, Math.min(999, Math.floor(save.level))),
      rankPoints: Math.max(0, Math.min(999999, Math.floor(save.rankPoints))),
      highScore: Math.max(0, Math.min(99999999, Math.floor(save.bestScore))),
      bestDistance: Math.max(0, Math.min(9999999, Math.floor(save.bestDistance))),
      totalRuns: Math.max(0, Math.min(999999, Math.floor(save.totalRuns))),
      selectedCharacterId: charId,
      selectedSkinId: skinId,
      elitePassLevel: Math.max(1, Math.min(80, Math.floor(save.level))),
      hasElitePass: Boolean(save.battlePassPremium),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'leaderboard', user.uid), {
      ownerUid: user.uid,
      ninjaName: safeName,
      frameId,
      characterId: charId,
      rankPoints: Math.max(0, Math.min(999999, Math.floor(save.rankPoints))),
      highScore: Math.max(0, Math.min(99999999, Math.floor(save.bestScore))),
      bestDistance: Math.max(0, Math.min(9999999, Math.floor(save.bestDistance))),
      vipLevel: Math.max(0, Math.min(3, Math.floor(save.vipLevel))),
      isPublic: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${playerPath} / ${lbPath}`);
  }
}

export async function pullPlayerCloudSave(current: PlayerSaveData): Promise<PlayerSaveData> {
  const user = auth.currentUser;
  if (!user) return current;
  try {
    const snap = await getDoc(doc(db, 'players', user.uid));
    if (!snap.exists()) return current;
    const data = snap.data() as Record<string, unknown>;
    const charIdRaw = typeof data.selectedCharacterId === 'string' ? data.selectedCharacterId : 'runner';
    const charId: CharacterId = ALL_CHARACTER_IDS.includes(charIdRaw as CharacterId)
      ? (charIdRaw as CharacterId)
      : 'runner';
    const merged: PlayerSaveData = {
      ...current,
      playerName: typeof data.ninjaName === 'string' ? data.ninjaName : current.playerName,
      vipLevel: typeof data.vipLevel === 'number' ? (Math.min(3, Math.max(0, data.vipLevel)) as 0 | 1 | 2 | 3) : current.vipLevel,
      coins: typeof data.coins === 'number' ? Math.max(current.coins, data.coins) : current.coins,
      level: typeof data.level === 'number' ? Math.max(current.level, data.level) : current.level,
      rankPoints: typeof data.rankPoints === 'number' ? Math.max(current.rankPoints, data.rankPoints) : current.rankPoints,
      bestScore: typeof data.highScore === 'number' ? Math.max(current.bestScore, data.highScore) : current.bestScore,
      bestDistance: typeof data.bestDistance === 'number' ? Math.max(current.bestDistance, data.bestDistance) : current.bestDistance,
      totalRuns: typeof data.totalRuns === 'number' ? Math.max(current.totalRuns, data.totalRuns) : current.totalRuns,
      selectedCharacterId: current.unlockedCharacters.includes(charId) ? charId : current.selectedCharacterId,
      battlePassPremium: typeof data.hasElitePass === 'boolean' ? data.hasElitePass || current.battlePassPremium : current.battlePassPremium,
    };
    persistLocalSave(merged);
    return merged;
  } catch {
    return current;
  }
}

export async function fetchGlobalLeaderboard(): Promise<LeaderboardRow[]> {
  if (!auth.currentUser) return [];
  try {
    const q = query(
      collection(db, 'leaderboard'),
      where('isPublic', '==', true),
      orderBy('highScore', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const rawChar = typeof data.characterId === 'string' ? data.characterId : 'runner';
      const characterId: CharacterId = ALL_CHARACTER_IDS.includes(rawChar as CharacterId)
        ? (rawChar as CharacterId)
        : 'runner';
      const rp = typeof data.rankPoints === 'number' ? data.rankPoints : 0;
      return {
        uid: d.id,
        playerName: typeof data.ninjaName === 'string' ? data.ninjaName : 'Sprinter',
        characterId,
        highScore: typeof data.highScore === 'number' ? data.highScore : 0,
        bestDistance: typeof data.bestDistance === 'number' ? data.bestDistance : 0,
        rankPoints: rp,
        level: Math.max(1, Math.floor(rp / 250) + 1),
        vipLevel: typeof data.vipLevel === 'number' ? data.vipLevel : 0,
        isLocalPlayer: d.id === auth.currentUser?.uid,
      };
    });
  } catch {
    return [];
  }
}

export function reportTelemetryEvent(name: string, detail = ''): void {
  fetch('/api/telemetry/event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, detail }),
  }).catch(() => {});
}

export function reportCrashEvent(name: string, detail = ''): void {
  fetch('/api/telemetry/crash', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, detail }),
  }).catch(() => {});
}
