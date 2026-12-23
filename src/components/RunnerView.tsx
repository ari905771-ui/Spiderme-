import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Coins,
  FastForward,
  HeartHandshake,
  Home,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Swords,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { audioEngine } from '../game/audio';
import { mapTouchDeltaToGameFrame } from '../game/orientation';
import { getRankTierForRp } from '../game/progressionData';
import { RunnerDashEngine } from '../game/runnerDashEngine';
import type {
  ActiveBiomeId,
  MultiplayerRoomSnapshot,
  PlayerSaveData,
  RankTierId,
  RunMode,
  RunnerHudSnapshot,
  RunSummary,
} from '../game/types';
import { RankBadgeEmblem } from './RankBadgeEmblem';

interface RunnerViewProps {
  save: PlayerSaveData;
  runMode: RunMode;
  forcedBiome?: ActiveBiomeId;
  multiplayerRoom: MultiplayerRoomSnapshot | null;
  localPlayerId: string;
  lastRpDelta?: number | null;
  promotedTierId?: RankTierId | null;
  onSendMpState: (payload: {
    lane: number;
    distance: number;
    score: number;
    coins: number;
    y: number;
    action: string;
    crashed: boolean;
  }) => void;
  onSaveScreenshot: (dataUrl: string) => void;
  onRunComplete: (summary: RunSummary) => void;
  onExitToMenu: () => void;
}

export function RunnerView({
  save,
  runMode,
  forcedBiome,
  multiplayerRoom,
  localPlayerId,
  lastRpDelta,
  promotedTierId,
  onSendMpState,
  onSaveScreenshot,
  onRunComplete,
  onExitToMenu,
}: RunnerViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RunnerDashEngine | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [hud, setHud] = useState<RunnerHudSnapshot>({
    score: 0,
    distance: 0,
    runCoins: 0,
    speedKmh: 72,
    fps: 60,
    biomeId: 'city',
    biomeName: 'Metro Skyline',
    weatherLabel: 'clear',
    timeOfDayLabel: 'Siang',
    hoverboardActive: false,
    shieldActive: false,
    comboCount: 0,
    activePowerups: [],
    isPaused: false,
    isDead: false,
    canRevive: false,
  });

  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [runInstanceKey, setRunInstanceKey] = useState(0);
  const [shotToast, setShotToast] = useState(false);

  const onRunCompleteRef = useRef(onRunComplete);
  onRunCompleteRef.current = onRunComplete;
  const onSendMpRef = useRef(onSendMpState);
  onSendMpRef.current = onSendMpState;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    setRunSummary(null);
    const engine = new RunnerDashEngine(
      el,
      save,
      {
        onHudUpdate: (snap) => setHud(snap),
        onRunEnded: (summary) => {
          setRunSummary(summary);
          onRunCompleteRef.current(summary);
        },
        onMultiplayerProgress: (p) => onSendMpRef.current(p),
      },
      forcedBiome,
      localPlayerId,
      runMode
    );
    engineRef.current = engine;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        engine.moveLeft();
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        engine.moveRight();
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
        e.preventDefault();
        engine.jump();
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        engine.roll();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        engine.activateHoverboard();
      } else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        engine.togglePause();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runInstanceKey, forcedBiome]);

  // Forward live multiplayer rivals into 3D scene
  useEffect(() => {
    if (engineRef.current && multiplayerRoom) {
      engineRef.current.updateMultiplayerRivals(multiplayerRoom.players);
    }
  }, [multiplayerRoom]);

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    const t = e.changedTouches[0];
    touchStartRef.current = null;
    if (!start || !t || !engineRef.current) return;
    const { dx, dy } = mapTouchDeltaToGameFrame(t.clientX - start.x, t.clientY - start.y);
    if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) engineRef.current.moveLeft();
      else engineRef.current.moveRight();
    } else {
      if (dy < 0) engineRef.current.jump();
      else engineRef.current.roll();
    }
  };

  const highSpeedBlur = hud.speedKmh >= 105 && !hud.isPaused && !hud.isDead;
  const currentTier = getRankTierForRp(save.rankPoints);
  const duelFinishedWhileAlive =
    multiplayerRoom?.mode === 'score_duel' &&
    multiplayerRoom.status === 'finished' &&
    !hud.isDead &&
    !runSummary;

  const formatTimer = (sec: number) => {
    const safe = Math.max(0, Math.floor(sec));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#080C16] select-none"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* 3D WebGL Canvas */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Motion-Blur Speed Lines at High Speed */}
      {highSpeedBlur && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {[12, 26, 74, 88].map((leftPct, idx) => (
            <div
              key={leftPct}
              className="speed-line absolute top-0 h-40 w-[2px] bg-gradient-to-b from-transparent via-sky-300/70 to-transparent"
              style={{ left: `${leftPct}%`, animationDelay: `${idx * 0.11}s` }}
            />
          ))}
        </div>
      )}

      {/* Top HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 sm:gap-3 sm:p-4">
        <div className="flex flex-col gap-1.5 rounded-2xl border border-white/10 bg-slate-950/80 px-3.5 py-2.5 text-white">
          <div className="flex items-center gap-2.5">
            <RankBadgeEmblem tierId={currentTier.id} size={28} />
            <div className="flex items-baseline gap-2.5">
              <span className="font-mono-num text-2xl font-extrabold tracking-tight text-white">
                {hud.score.toLocaleString('id-ID')}
              </span>
              <span className="font-mono-num text-xs font-bold text-sky-400">{hud.distance} m</span>
            </div>
          </div>
          <div className="flex items-center gap-2.5 text-xs text-slate-300">
            <span className="flex items-center gap-1 font-mono-num font-bold text-amber-400">
              <Coins className="h-3.5 w-3.5" />
              {hud.runCoins}
            </span>
            <span>·</span>
            <span className="font-mono-num text-emerald-400">{hud.speedKmh} km/h</span>
            <span>·</span>
            <span className="font-bold" style={{ color: runMode === 'subway' ? '#FACC15' : currentTier.accentHex }}>
              {runMode === 'multiplayer'
                ? 'Adu Score'
                : runMode === 'ranked'
                  ? `Ranked ${currentTier.name}`
                  : runMode === 'subway'
                    ? 'Subway Surf'
                    : 'Mode Santai'}
            </span>
            {save.settings.showFps && (
              <>
                <span>·</span>
                <span className="font-mono-num text-slate-400">{hud.fps} FPS</span>
              </>
            )}
          </div>
          <div className="text-[11px] font-medium text-slate-400">
            {hud.biomeName} · {hud.timeOfDayLabel} · {hud.weatherLabel}
          </div>
        </div>

        {/* Center Active Powerups & Multiplayer Score Duel Standings */}
        <div className="flex flex-col items-center gap-1.5">
          {multiplayerRoom && multiplayerRoom.mode === 'score_duel' && (
            <div className="flex flex-col gap-1.5 rounded-2xl border border-amber-400/40 bg-slate-950/85 px-3.5 py-2 text-xs text-white shadow-xl">
              <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1">
                <span className="flex items-center gap-1.5 font-extrabold uppercase tracking-wide text-amber-300">
                  <Swords className="h-3.5 w-3.5" />
                  Adu Score #{multiplayerRoom.roomCode}
                </span>
                <span className="font-mono-num text-sm font-black text-rose-300">
                  {formatTimer(multiplayerRoom.remainingSec)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {multiplayerRoom.players.slice(0, 3).map((pl, idx) => {
                  const isMe = pl.playerId === localPlayerId;
                  const liveScore = isMe ? Math.max(pl.score, hud.score) : pl.score;
                  return (
                    <div
                      key={pl.playerId}
                      className={`flex items-center gap-1.5 font-mono-num ${
                        isMe ? 'font-extrabold text-sky-300' : 'text-slate-200'
                      }`}
                    >
                      <span className="text-[11px] text-amber-400">#{idx + 1}</span>
                      <RankBadgeEmblem tierId={pl.rankTier || 'silver'} size={18} />
                      <span className="max-w-[78px] truncate font-sans text-xs">{pl.name}</span>
                      <span>{liveScore.toLocaleString('id-ID')}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {multiplayerRoom && multiplayerRoom.mode === 'coop' && (
            <div className="flex items-center gap-3 rounded-xl border border-indigo-400/35 bg-slate-950/80 px-3 py-1.5 text-xs text-white">
              <Users className="h-3.5 w-3.5 text-indigo-400" />
              <span className="font-bold uppercase text-indigo-300">Co-op #{multiplayerRoom.roomCode}</span>
              <span className="font-mono-num text-amber-300">
                Tim: {multiplayerRoom.totalCoopDistance}/{multiplayerRoom.targetDistance}m · {multiplayerRoom.totalCoopCoins}/
                {multiplayerRoom.coopCoinTarget} koin
              </span>
            </div>
          )}

          {hud.activePowerups.length > 0 && (
            <div className="hidden flex-wrap justify-center gap-2 sm:flex">
              {hud.activePowerups.map((pw) => (
                <div
                  key={pw.id}
                  className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/80 px-2.5 py-1 text-xs text-white"
                >
                  <Zap className="h-3.5 w-3.5" style={{ color: pw.colorHex }} />
                  <span className="font-semibold">{pw.label}</span>
                  <span className="font-mono-num text-slate-300">{pw.remainingSec.toFixed(1)}s</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top-Right Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            title="Ambil Screenshot Play Store"
            onClick={() => {
              if (!engineRef.current) return;
              onSaveScreenshot(engineRef.current.getScreenshotDataUrl());
              setShotToast(true);
              window.setTimeout(() => setShotToast(false), 1800);
            }}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-slate-950/80 text-slate-200 hover:bg-slate-900"
          >
            <Camera className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              audioEngine.playButtonClick();
              engineRef.current?.togglePause();
            }}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-slate-950/80 text-white hover:bg-slate-900"
          >
            <Pause className="h-5 w-5" />
          </button>
        </div>
      </div>

      {shotToast && (
        <div className="pointer-events-none absolute right-4 top-16 z-30 rounded-xl border border-emerald-400/40 bg-slate-950/90 px-3 py-1.5 text-xs font-semibold text-emerald-300">
          Screenshot tersimpan di Info Play Store!
        </div>
      )}

      {/* Touch & Quick Action Controls */}
      {!hud.isPaused && !hud.isDead && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between p-3 sm:p-5">
          {/* Left: Hoverboard Button */}
          <button
            type="button"
            disabled={save.inventory.hoverboardCharges <= 0 || hud.hoverboardActive}
            onClick={() => engineRef.current?.activateHoverboard()}
            className="pointer-events-auto flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-2xl border border-purple-400/40 bg-slate-950/80 px-4 py-2.5 text-xs font-bold text-purple-200 transition hover:bg-purple-950/80 disabled:opacity-45"
          >
            <FastForward className="h-4 w-4 text-purple-400" />
            <span>Hoverboard ({save.inventory.hoverboardCharges})</span>
            <span className="hidden text-[10px] text-slate-400 sm:inline">[H]</span>
          </button>

          {/* Right: Touch Jump / Roll Buttons */}
          <div className="pointer-events-auto flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => engineRef.current?.roll()}
              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-slate-950/80 text-white active:scale-95 sm:h-11 sm:w-auto sm:gap-1.5 sm:px-3.5"
            >
              <ArrowDown className="h-5 w-5 text-amber-400" />
              <span className="hidden text-xs font-bold sm:inline">Roll</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.jump()}
              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-400/45 bg-sky-500/25 text-white active:scale-95 sm:h-11 sm:w-auto sm:gap-1.5 sm:px-4"
            >
              <ArrowUp className="h-5 w-5 text-sky-300" />
              <span className="hidden text-xs font-bold sm:inline">Jump</span>
            </button>
          </div>
        </div>
      )}

      {/* Pause Menu */}
      {hud.isPaused && !hud.isDead && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-sm rounded-3xl border border-slate-700 bg-slate-900 p-6 text-center text-white shadow-2xl">
            <h2 className="font-display text-2xl font-extrabold">Permainan Dijeda</h2>
            <p className="mt-1 text-xs text-slate-400">
              Skor saat ini {hud.score.toLocaleString('id-ID')} · Jarak {hud.distance} m
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.setPaused(false)}
                className="flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-sky-400 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-sky-300"
              >
                <Play className="h-4 w-4" />
                <span>Lanjutkan (Resume)</span>
              </button>
              <button
                type="button"
                onClick={() => setRunInstanceKey((k) => k + 1)}
                className="flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-700"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Ulangi Lari (Restart)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.finishAndSubmitRun();
                  onExitToMenu();
                }}
                className="flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-sm font-bold text-rose-200 hover:bg-rose-500/25"
              >
                <Home className="h-4 w-4" />
                <span>Keluar ke Menu Utama</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Duel Finished Modal while still running */}
      {duelFinishedWhileAlive && multiplayerRoom && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/85 p-4">
          <div className="w-full max-w-md rounded-3xl border border-amber-400/50 bg-slate-900 p-6 text-center text-white shadow-2xl">
            <Trophy className="mx-auto h-10 w-10 text-amber-400" />
            <h2 className="mt-2 font-display text-2xl font-extrabold text-amber-300">
              {multiplayerRoom.winnerPlayerId === localPlayerId
                ? 'KAMU MENANG ADU SCORE!'
                : 'ADU SCORE SELESAI!'}
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Pemenang: <strong className="text-white">{multiplayerRoom.winnerName || '-'}</strong>
            </p>
            <div className="mt-4 space-y-1.5 text-left text-xs">
              {multiplayerRoom.players.slice(0, 4).map((pl, idx) => (
                <div key={pl.playerId} className="flex items-center justify-between rounded-xl bg-slate-950/80 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num font-bold text-amber-400">#{idx + 1}</span>
                    <RankBadgeEmblem tierId={pl.rankTier || 'silver'} size={22} />
                    <span className="font-bold text-white">{pl.name}</span>
                  </div>
                  <span className="font-mono-num font-bold text-sky-300">{pl.score.toLocaleString('id-ID')}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.finishAndSubmitRun()}
              className="mt-5 flex min-h-[46px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
            >
              <span>Selesaikan & Klaim RP Duel</span>
            </button>
          </div>
        </div>
      )}

      {/* Revive / Game Over Overlay */}
      {hud.isDead && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/85 p-4">
          <div className="w-full max-w-md rounded-3xl border border-slate-700 bg-slate-900 p-6 text-white shadow-2xl">
            {!runSummary ? (
              <div className="text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-400">
                  <Shield className="h-6 w-6" />
                </div>
                <h2 className="mt-3 font-display text-2xl font-extrabold">Terhantam Rintangan!</h2>
                <p className="mt-1 text-xs text-slate-300">
                  Skor: <span className="font-mono-num font-bold text-white">{hud.score.toLocaleString('id-ID')}</span> · Jarak:{' '}
                  <span className="font-mono-num font-bold text-sky-400">{hud.distance} m</span>
                </p>

                <div className="mt-5 flex flex-col gap-2.5">
                  {hud.canRevive && (
                    <button
                      type="button"
                      onClick={() => engineRef.current?.reviveNow()}
                      className="flex min-h-[46px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-pink-500 to-amber-500 px-4 py-2.5 text-sm font-extrabold text-white hover:brightness-110"
                    >
                      <HeartHandshake className="h-4 w-4" />
                      <span>Gunakan Revive Token ({save.inventory.reviveTokens})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => engineRef.current?.finishAndSubmitRun()}
                    className="flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-700"
                  >
                    <span>Lihat Ringkasan & Klaim Hadiah</span>
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <h2 className="text-center font-display text-2xl font-extrabold text-amber-400">
                  RINGKASAN SESI LARI
                </h2>
                {runSummary.antiCheatFlagged && (
                  <div className="mt-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                    Validasi Anti-Cheat: {runSummary.antiCheatReason}
                  </div>
                )}

                {(runMode === 'ranked' || runMode === 'multiplayer') && (
                  <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-slate-950/85 p-3">
                    <div className="flex items-center gap-3">
                      <RankBadgeEmblem tierId={currentTier.id} size={46} />
                      <div>
                        <div className="font-display text-sm font-extrabold text-white">
                          Rank {currentTier.name} · {save.rankPoints.toLocaleString('id-ID')} RP
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {promotedTierId
                            ? `Promosi Divisi Baru: ${currentTier.name}!`
                            : multiplayerRoom?.mode === 'score_duel'
                              ? `Juara Adu Score: ${multiplayerRoom.winnerName || save.playerName}`
                              : currentTier.subtitle}
                        </div>
                      </div>
                    </div>
                    {typeof lastRpDelta === 'number' && (
                      <div
                        className={`font-mono-num text-base font-black ${
                          lastRpDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {lastRpDelta >= 0 ? `+${lastRpDelta}` : lastRpDelta} RP
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl bg-slate-950/80 p-3">
                    <div className="text-slate-400">Skor Sesi</div>
                    <div className="mt-0.5 font-mono-num text-lg font-extrabold text-white">
                      {runSummary.score.toLocaleString('id-ID')}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-950/80 p-3">
                    <div className="text-slate-400">Jarak Sesi</div>
                    <div className="mt-0.5 font-mono-num text-lg font-extrabold text-sky-400">
                      {runSummary.distance} m
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-950/80 p-3">
                    <div className="text-slate-400">Koin Diperoleh</div>
                    <div className="mt-0.5 font-mono-num text-lg font-extrabold text-amber-400">
                      +{runSummary.coinsCollected}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-950/80 p-3">
                    <div className="text-slate-400">XP Diperoleh</div>
                    <div className="mt-0.5 font-mono-num text-lg font-extrabold text-emerald-400">
                      +{runSummary.xpEarned} XP
                    </div>
                  </div>
                </div>

                <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-300">
                  <div className="font-bold text-slate-200">Statistik Seumur Hidup (Lifetime)</div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                    <span>Total Lari: <strong className="font-mono-num">{save.totalRuns}</strong></span>
                    <span>Rekor Jarak: <strong className="font-mono-num">{save.bestDistance} m</strong></span>
                    <span>Rekor Skor: <strong className="font-mono-num">{save.bestScore.toLocaleString('id-ID')}</strong></span>
                  </div>
                </div>

                <div className="mt-5 flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRunInstanceKey((k) => k + 1)}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-sky-400 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-sky-300"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Main Lagi</span>
                  </button>
                  <button
                    type="button"
                    onClick={onExitToMenu}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-700"
                  >
                    <Home className="h-4 w-4" />
                    <span>Menu Utama</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
