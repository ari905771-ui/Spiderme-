import { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Coins,
  Crown,
  Flame,
  Ghost,
  Package,
  Play,
  ShieldCheck,
  Swords,
  Target,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { audioEngine } from '../game/audio';
import {
  ACHIEVEMENTS,
  BATTLE_PASS_TIERS,
  MAP_BIOMES,
  MISSIONS,
  RANK_TIERS,
  getNextRankTier,
  getRankTierForRp,
} from '../game/progressionData';
import {
  buildLocalLeaderboard,
  fetchGlobalLeaderboard,
  grantXpToSave,
} from '../game/storage';
import type {
  ActiveBiomeId,
  LeaderboardRow,
  MultiplayerRoomSnapshot,
  PlayerSaveData,
  RankTierId,
} from '../game/types';
import { RankBadgeEmblem } from './RankBadgeEmblem';

type ModalTab = 'ranked' | 'missions' | 'achievements' | 'pass' | 'leaderboard' | 'multiplayer';

interface ProgressionSocialModalProps {
  save: PlayerSaveData;
  initialTab?: ModalTab;
  mpRoom: MultiplayerRoomSnapshot | null;
  mpConnected: boolean;
  onUpdateSave: (next: PlayerSaveData) => void;
  onStartRankedRun: () => void;
  onJoinRoom: (roomCode: string, mode: 'score_duel' | 'coop', mapId: ActiveBiomeId) => void;
  onQuickMatch: (mode: 'score_duel' | 'coop', mapId: ActiveBiomeId) => void;
  onStartMpMatch: () => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

export function ProgressionSocialModal({
  save,
  initialTab = 'ranked',
  mpRoom,
  mpConnected,
  onUpdateSave,
  onStartRankedRun,
  onJoinRoom,
  onQuickMatch,
  onStartMpMatch,
  onLeaveRoom,
  onClose,
}: ProgressionSocialModalProps) {
  const [tab, setTab] = useState<ModalTab>(initialTab);
  const [lbMode, setLbMode] = useState<'local' | 'global' | 'friends'>('local');
  const [globalRows, setGlobalRows] = useState<LeaderboardRow[]>([]);
  const [newFriendName, setNewFriendName] = useState('');

  // Multiplayer form
  const [roomCodeInput, setRoomCodeInput] = useState('DUEL01');
  const [mpMode, setMpMode] = useState<'score_duel' | 'coop'>('score_duel');
  const [mpMapId, setMpMapId] = useState<ActiveBiomeId>('city');

  useEffect(() => {
    if (tab === 'leaderboard' && lbMode === 'global') {
      void fetchGlobalLeaderboard().then(setGlobalRows);
    }
  }, [tab, lbMode]);

  const localRows = buildLocalLeaderboard(save);
  const friendRows = localRows.filter((r) => r.isLocalPlayer || save.friends.includes(r.playerName));
  const displayedRows = lbMode === 'local' ? localRows : lbMode === 'friends' ? friendRows : globalRows;

  const currentTier = getRankTierForRp(save.rankPoints);
  const nextTier = getNextRankTier(currentTier.id);
  const tierProgressPct = nextTier
    ? Math.min(
        100,
        Math.max(0, Math.round(((save.rankPoints - currentTier.minRp) / (nextTier.minRp - currentTier.minRp)) * 100))
      )
    : 100;

  const claimRankTierReward = (tierId: RankTierId, rewardCoins: number) => {
    if (save.claimedRankTiers.includes(tierId)) return;
    audioEngine.playReward();
    onUpdateSave({
      ...save,
      coins: save.coins + rewardCoins,
      claimedRankTiers: [...save.claimedRankTiers, tierId],
    });
  };

  const claimMission = (id: string, rewardCoins: number, rewardXp: number) => {
    if (save.claimedMissions.includes(id)) return;
    audioEngine.playReward();
    const updated = grantXpToSave(
      {
        ...save,
        coins: save.coins + rewardCoins,
        claimedMissions: [...save.claimedMissions, id],
      },
      rewardXp
    );
    onUpdateSave(updated);
  };

  const claimPassTier = (tier: number, freeCoins: number, premiumCoins: number) => {
    if (save.claimedPassTiers.includes(tier)) return;
    audioEngine.playReward();
    const total = freeCoins + (save.battlePassPremium ? premiumCoins : 0);
    onUpdateSave({
      ...save,
      coins: save.coins + total,
      claimedPassTiers: [...save.claimedPassTiers, tier],
    });
  };

  const totalEarnedXp = save.xp + (save.level - 1) * 320;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-6">
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="font-display text-xl font-extrabold">Ranked, Adu Score Online & Misi</h2>
            <p className="text-xs text-slate-400">
              Divisi Silver · Golden · Epic · Elite · Menor · Adu Score Live · Battle Pass
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 font-mono-num text-sm font-bold text-amber-300">
              <Coins className="h-4 w-4" />
              <span>{save.coins.toLocaleString('id-ID')}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 overflow-x-auto border-b border-slate-800 px-5 py-2.5 text-xs font-bold">
          {[
            { id: 'ranked', label: 'Mode Ranked' },
            { id: 'multiplayer', label: 'Adu Score Online' },
            { id: 'leaderboard', label: 'Leaderboard' },
            { id: 'missions', label: 'Misi & Quest' },
            { id: 'achievements', label: 'Pencapaian' },
            { id: 'pass', label: 'Battle Pass & Item' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as ModalTab)}
              className={`min-h-[38px] whitespace-nowrap rounded-xl px-4 py-2 ${
                tab === t.id ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'ranked' && (
            <div className="space-y-5">
              {/* Active Rank Card */}
              <div className="flex flex-col justify-between gap-4 rounded-3xl border border-amber-400/35 bg-slate-950/85 p-5 sm:flex-row sm:items-center">
                <div className="flex items-center gap-4">
                  <RankBadgeEmblem tierId={currentTier.id} size={92} />
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Divisi Kompetitif Anda
                    </div>
                    <div
                      className="mt-0.5 font-display text-2xl font-black"
                      style={{ color: currentTier.accentHex }}
                    >
                      {currentTier.name}
                    </div>
                    <div className="text-xs text-slate-300">{currentTier.subtitle}</div>
                    <div className="mt-2 flex flex-wrap items-center gap-3 font-mono-num text-xs text-slate-300">
                      <span className="font-bold text-white">{save.rankPoints.toLocaleString('id-ID')} RP</span>
                      <span>·</span>
                      <span>{save.rankedWins} Menang / {save.rankedMatches} Match</span>
                    </div>
                  </div>
                </div>

                <div className="flex min-w-[220px] flex-col gap-2.5">
                  <div className="text-xs text-slate-300">
                    {nextTier ? (
                      <div className="flex justify-between">
                        <span>Menuju {nextTier.name}</span>
                        <span className="font-mono-num font-bold text-amber-300">
                          {save.rankPoints.toLocaleString('id-ID')} / {nextTier.minRp.toLocaleString('id-ID')} RP
                        </span>
                      </div>
                    ) : (
                      <div className="font-bold text-rose-300">Puncak Divisi Agung Menor Tercapai!</div>
                    )}
                    <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full transition-all"
                        style={{ width: `${tierProgressPct}%`, backgroundColor: currentTier.accentHex }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onStartRankedRun}
                    className="flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-amber-400 to-rose-400 px-4 py-2 text-xs font-black text-slate-950 hover:brightness-105"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>Mulai Mode Ranked Sekarang</span>
                  </button>
                </div>
              </div>

              {/* 5 Ornate Divisions Ladder */}
              <div>
                <h3 className="mb-3 font-display text-sm font-extrabold uppercase tracking-wider text-slate-300">
                  5 Divisi Emblem Resmi (Silver hingga Menor)
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {RANK_TIERS.map((tier) => {
                    const reached = save.rankPoints >= tier.minRp;
                    const isCurrent = currentTier.id === tier.id;
                    const claimed = save.claimedRankTiers.includes(tier.id);
                    return (
                      <div
                        key={tier.id}
                        className={`flex flex-col items-center justify-between rounded-2xl border p-4 text-center ${
                          isCurrent
                            ? 'border-amber-400 bg-amber-400/10'
                            : reached
                              ? 'border-emerald-500/40 bg-slate-950/80'
                              : 'border-slate-800 bg-slate-950/60 opacity-85'
                        }`}
                      >
                        <RankBadgeEmblem tierId={tier.id} size={74} />
                        <div className="mt-2">
                          <div className="font-display text-base font-black" style={{ color: tier.accentHex }}>
                            {tier.name}
                          </div>
                          <div className="font-mono-num text-[11px] font-bold text-slate-300">
                            {tier.minRp === 7000
                              ? '7.000+ RP'
                              : `${tier.minRp.toLocaleString('id-ID')} - ${tier.maxRp.toLocaleString('id-ID')} RP`}
                          </div>
                          <div className="mt-1 text-[11px] text-amber-300">+{tier.rewardCoins} Koin</div>
                        </div>
                        <button
                          type="button"
                          disabled={!reached || claimed}
                          onClick={() => claimRankTierReward(tier.id, tier.rewardCoins)}
                          className="mt-3 min-h-[34px] w-full whitespace-nowrap rounded-xl bg-emerald-400 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-300 disabled:bg-slate-800 disabled:text-slate-500"
                        >
                          {claimed ? 'Sudah Diklaim' : reached ? 'Klaim Bonus' : 'Terkunci'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Ranked Match History */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="font-display text-sm font-bold text-white">Riwayat Pertandingan Ranked & Adu Score</div>
                {save.rankedHistory.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">
                    Belum ada riwayat match kompetitif. Mainkan Mode Ranked atau Adu Score Online untuk meraih RP!
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {save.rankedHistory.slice(0, 6).map((item) => {
                      const tier = getRankTierForRp(
                        RANK_TIERS.find((t) => t.id === item.tierAfter)?.minRp ?? 0
                      );
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between rounded-xl bg-slate-900 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <RankBadgeEmblem tierId={item.tierAfter} size={24} />
                            <div>
                              <div className="font-bold text-white">
                                {item.mode === 'duel' ? 'Adu Score Online' : 'Mode Ranked'} · {tier.name}
                              </div>
                              <div className="font-mono-num text-[11px] text-slate-400">
                                Skor {item.score.toLocaleString('id-ID')} · {item.distance} m
                              </div>
                            </div>
                          </div>
                          <div
                            className={`font-mono-num font-extrabold ${
                              item.rpDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {item.rpDelta >= 0 ? `+${item.rpDelta}` : item.rpDelta} RP
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'missions' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-indigo-400/30 bg-indigo-500/10 p-4">
                <div className="flex items-center gap-2 font-display text-base font-bold text-indigo-300">
                  <Flame className="h-5 w-5 text-amber-400" />
                  <span>Seasonal Event: Grand Prix Musim 1 (Bonus +25% Koin)</span>
                </div>
                <p className="mt-1 text-xs text-slate-300">
                  Selesaikan misi harian, mingguan, dan bulanan untuk mempercepat kenaikan Battle Pass & Level Akun Anda.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {MISSIONS.map((m) => {
                  const prog = Math.min(m.target, save.missionProgress[m.id] || 0);
                  const pct = Math.round((prog / m.target) * 100);
                  const done = prog >= m.target;
                  const claimed = save.claimedMissions.includes(m.id);

                  return (
                    <div
                      key={m.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-950/70 p-4"
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold uppercase tracking-wider text-sky-400">
                            {m.period === 'daily' ? 'Harian' : m.period === 'weekly' ? 'Mingguan' : 'Bulanan'}
                          </span>
                          <span className="font-mono-num text-amber-300">
                            +{m.rewardCoins} Koin · +{m.rewardXp} XP
                          </span>
                        </div>
                        <div className="mt-1 font-display text-base font-bold text-white">{m.title}</div>
                        <div className="mt-2 flex justify-between text-xs text-slate-400">
                          <span className="font-mono-num">{prog.toLocaleString('id-ID')} / {m.target.toLocaleString('id-ID')}</span>
                          <span className="font-mono-num">{pct}%</span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800">
                          <div className="h-full bg-sky-400" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!done || claimed}
                        onClick={() => claimMission(m.id, m.rewardCoins, m.rewardXp)}
                        className="mt-3 min-h-[38px] whitespace-nowrap rounded-xl bg-emerald-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-300 disabled:bg-slate-800 disabled:text-slate-500"
                      >
                        {claimed ? 'Sudah Diklaim' : done ? 'Klaim Hadiah Misi' : 'Belum Selesai'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'achievements' && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {ACHIEVEMENTS.map((ach) => {
                const unlocked = save.unlockedAchievements.includes(ach.id);
                return (
                  <div
                    key={ach.id}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-4 ${
                      unlocked ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-slate-800 bg-slate-950/70'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`rounded-xl p-2.5 ${unlocked ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-500'}`}>
                        <Award className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="font-display text-sm font-bold text-white">{ach.title}</div>
                        <div className="text-xs text-slate-400">{ach.description}</div>
                        <div className="mt-1 font-mono-num text-xs font-bold text-amber-300">
                          Hadiah: +{ach.rewardCoins} Koin · +{ach.rewardXp} XP
                        </div>
                      </div>
                    </div>
                    {unlocked ? (
                      <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-400" />
                    ) : (
                      <Target className="h-5 w-5 shrink-0 text-slate-600" />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'pass' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Battle Pass */}
              <div className="space-y-3 lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4">
                  <div>
                    <div className="flex items-center gap-2 font-display text-base font-bold text-amber-300">
                      <Crown className="h-5 w-5" />
                      <span>Runner Dash Battle Pass — Musim 1</span>
                    </div>
                    <p className="text-xs text-slate-300">
                      Total XP Akumulasi: <strong className="font-mono-num">{totalEarnedXp.toLocaleString('id-ID')} XP</strong> · Status:{' '}
                      <strong>{save.battlePassPremium ? 'Premium Pass Aktif' : 'Free Track'}</strong>
                    </p>
                  </div>
                  {!save.battlePassPremium && (
                    <button
                      type="button"
                      disabled={save.coins < 1500}
                      onClick={() => {
                        audioEngine.playReward();
                        onUpdateSave({
                          ...save,
                          coins: save.coins - 1500,
                          battlePassPremium: true,
                        });
                      }}
                      className="min-h-[38px] whitespace-nowrap rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-45"
                    >
                      Aktifkan Premium (1.500 Koin)
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {BATTLE_PASS_TIERS.map((bp) => {
                    const unlocked = totalEarnedXp >= bp.xpRequired;
                    const claimed = save.claimedPassTiers.includes(bp.tier);
                    return (
                      <div
                        key={bp.tier}
                        className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5"
                      >
                        <div>
                          <div className="text-xs font-bold text-sky-400">
                            Tier {bp.tier} · {bp.xpRequired} XP
                          </div>
                          <div className="mt-0.5 text-xs text-slate-200">Gratis: {bp.freeRewardLabel}</div>
                          <div className="text-[11px] text-amber-300">Premium: {bp.premiumRewardLabel}</div>
                        </div>
                        <button
                          type="button"
                          disabled={!unlocked || claimed}
                          onClick={() => claimPassTier(bp.tier, bp.freeCoins, bp.premiumCoins)}
                          className="min-h-[34px] whitespace-nowrap rounded-xl bg-sky-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-sky-300 disabled:bg-slate-800 disabled:text-slate-500"
                        >
                          {claimed ? 'Diklaim' : unlocked ? 'Klaim' : 'Terkunci'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Inventory */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 lg:col-span-4">
                <div className="flex items-center gap-2 font-display text-base font-bold text-white">
                  <Package className="h-5 w-5 text-purple-400" />
                  <span>Inventaris Item</span>
                </div>
                <div className="mt-4 space-y-2.5 text-xs">
                  {[
                    { label: 'Hoverboard Siap Pakai', val: save.inventory.hoverboardCharges },
                    { label: 'Revive Token', val: save.inventory.reviveTokens },
                    { label: 'XP Booster', val: save.inventory.xpBoosters },
                    { label: 'Mystery Box', val: save.inventory.mysteryBoxes },
                    { label: 'Reward Chest', val: save.inventory.rewardChests },
                    { label: 'Kode Teman Anda', val: save.friendCode },
                  ].map((it) => (
                    <div key={it.label} className="flex items-center justify-between rounded-xl bg-slate-900 px-3 py-2.5">
                      <span className="text-slate-300">{it.label}</span>
                      <span className="font-mono-num font-bold text-white">{it.val}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'leaderboard' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2 text-xs font-bold">
                  {[
                    { id: 'local', label: 'Lokal' },
                    { id: 'global', label: 'Global Cloud' },
                    { id: 'friends', label: 'Teman' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setLbMode(m.id as typeof lbMode)}
                      className={`rounded-xl px-3.5 py-2 ${
                        lbMode === m.id ? 'bg-sky-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newFriendName}
                    onChange={(e) => setNewFriendName(e.target.value)}
                    placeholder="Tambah nama teman..."
                    className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newFriendName.trim();
                      if (!clean || save.friends.includes(clean)) return;
                      onUpdateSave({ ...save, friends: [...save.friends, clean] });
                      setNewFriendName('');
                    }}
                    className="flex items-center gap-1 rounded-xl bg-emerald-400 px-3 py-1.5 text-xs font-extrabold text-slate-950"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Tambah</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {displayedRows.length === 0 ? (
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-6 text-center text-xs text-slate-400">
                    {lbMode === 'global'
                      ? 'Masuk dengan Google untuk menyinkronkan dan melihat Peringkat Global.'
                      : 'Belum ada data peringkat.'}
                  </div>
                ) : (
                  displayedRows.map((row, idx) => {
                    const rowTier = getRankTierForRp(row.rankPoints);
                    return (
                      <div
                        key={row.uid}
                        className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs ${
                          row.isLocalPlayer
                            ? 'border-sky-400/50 bg-sky-500/15'
                            : 'border-slate-800 bg-slate-950/70'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-800 font-mono-num font-bold text-amber-300">
                            #{idx + 1}
                          </span>
                          <RankBadgeEmblem tierId={rowTier.id} size={32} />
                          <div>
                            <div className="flex items-center gap-2 font-bold text-white">
                              <span>{row.playerName}</span>
                              {row.vipLevel > 0 && (
                                <span className="text-[11px] text-amber-400">VIP {row.vipLevel}</span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              <span style={{ color: rowTier.accentHex }} className="font-bold">
                                {rowTier.name}
                              </span>{' '}
                              · <span className="font-mono-num">{row.rankPoints.toLocaleString('id-ID')} RP</span> · Lv.{row.level}
                            </div>
                          </div>
                        </div>
                        <div className="text-right font-mono-num">
                          <div className="text-sm font-extrabold text-white">
                            {row.highScore.toLocaleString('id-ID')}
                          </div>
                          <div className="text-[11px] text-sky-400">{row.bestDistance} m</div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {tab === 'multiplayer' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-6">
                {/* Ghost Runner Toggle */}
                <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="flex items-center gap-3">
                    <Ghost className="h-5 w-5 text-sky-400" />
                    <div>
                      <div className="font-display text-sm font-bold text-white">Ghost Runner Pribadi</div>
                      <div className="text-xs text-slate-400">
                        {save.ghostRecording
                          ? `Rekaman aktif: ${save.ghostRecording.bestDistance} m`
                          : 'Selesaikan 1 lari untuk merekam bayangan Ghost Runner'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSave({
                        ...save,
                        settings: { ...save.settings, ghostEnabled: !save.settings.ghostEnabled },
                      })
                    }
                    className={`rounded-xl px-3.5 py-2 text-xs font-extrabold ${
                      save.settings.ghostEnabled ? 'bg-sky-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {save.settings.ghostEnabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>

                {/* Room Creation / Join + Quick Match */}
                <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="flex items-center gap-2 font-display text-base font-bold text-white">
                    <Swords className="h-5 w-5 text-amber-400" />
                    <span>Adu Score Online (WebSocket Live)</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label className="mb-1 block text-slate-300">Kode Room</label>
                      <input
                        type="text"
                        value={roomCodeInput}
                        onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                        maxLength={10}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono-num text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-slate-300">Mode Pertandingan</label>
                      <select
                        value={mpMode}
                        onChange={(e) => setMpMode(e.target.value as 'score_duel' | 'coop')}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                      >
                        <option value="score_duel">Adu Score Online (90 Detik)</option>
                        <option value="coop">Co-op Mode (Misi Tim)</option>
                      </select>
                    </div>
                  </div>
                  <div className="text-xs">
                    <label className="mb-1 block text-slate-300">Pilih Bioma Arena</label>
                    <select
                      value={mpMapId}
                      onChange={(e) => setMpMapId(e.target.value as ActiveBiomeId)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                    >
                      {MAP_BIOMES.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => onQuickMatch(mpMode, mpMapId)}
                      className="flex min-h-[42px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                    >
                      <Users className="h-4 w-4" />
                      <span>Cari Lawan Cepat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onJoinRoom(roomCodeInput, mpMode, mpMapId)}
                      className="min-h-[42px] flex-1 whitespace-nowrap rounded-xl bg-indigo-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-indigo-300"
                    >
                      Gabung Room {roomCodeInput}
                    </button>
                  </div>
                </div>
              </div>

              {/* Active Room Panel */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 lg:col-span-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-display text-base font-bold text-white">
                    <Trophy className="h-5 w-5 text-amber-400" />
                    <span>{mpRoom ? `Room #${mpRoom.roomCode}` : 'Belum Ada Room Aktif'}</span>
                  </div>
                  <span className={`text-xs font-bold ${mpConnected ? 'text-emerald-400' : 'text-slate-500'}`}>
                    {mpConnected ? 'WebSocket Terhubung' : 'Siap Koneksi'}
                  </span>
                </div>

                {mpRoom ? (
                  <div className="mt-4 space-y-3">
                    <div className="text-xs text-slate-300">
                      Mode: <strong className="uppercase">{mpRoom.mode === 'score_duel' ? 'Adu Score 90s' : 'Co-op Tim'}</strong> · Map:{' '}
                      <strong>{mpRoom.mapId}</strong> · Pemain: <strong>{mpRoom.players.length}</strong>
                    </div>

                    {mpRoom.status === 'finished' && mpRoom.mode === 'score_duel' && (
                      <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs font-bold text-amber-300">
                        Pemenang Adu Score: {mpRoom.winnerName || '-'}
                      </div>
                    )}

                    <div className="space-y-2">
                      {mpRoom.players.map((pl, idx) => {
                        const tier = getRankTierForRp(pl.rankPoints || 0);
                        return (
                          <div
                            key={pl.playerId}
                            className="flex items-center justify-between rounded-xl bg-slate-900 px-3 py-2 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-mono-num font-bold text-amber-400">#{idx + 1}</span>
                              <RankBadgeEmblem tierId={pl.rankTier || tier.id} size={24} />
                              <div>
                                <div className="font-bold text-white">{pl.name}</div>
                                <div className="text-[11px]" style={{ color: tier.accentHex }}>
                                  {tier.name} · {pl.characterId}
                                </div>
                              </div>
                            </div>
                            <span className="font-mono-num font-bold text-sky-400">
                              {pl.score.toLocaleString('id-ID')} pts · {pl.distance} m
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={onStartMpMatch}
                        className="flex min-h-[42px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-emerald-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-300"
                      >
                        <Play className="h-4 w-4" />
                        <span>Mulai Adu Score</span>
                      </button>
                      <button
                        type="button"
                        onClick={onLeaveRoom}
                        className="min-h-[42px] rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-rose-300 hover:bg-slate-700"
                      >
                        Keluar
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 text-xs text-slate-400">
                    Tekan <strong>Cari Lawan Cepat</strong> atau masukkan kode room yang sama di tab/perangkat lain untuk berduel Adu Score 3D secara langsung. Pemenang dengan skor tertinggi meraih bonus Ranked Point!
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
