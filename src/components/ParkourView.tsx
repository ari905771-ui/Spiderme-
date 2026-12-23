import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  Coins,
  Flag,
  Grid2x2,
  Home,
  RotateCcw,
  RotateCw,
  Trophy,
} from 'lucide-react';
import { audioEngine } from '../game/audio';
import { Parkour3DEngine, type ParkourHudSnapshot } from '../game/parkourEngine';
import { TOTAL_PARKOUR_LEVELS } from '../game/parkourLevels';
import type { PlayerSaveData } from '../game/types';

interface ParkourViewProps {
  save: PlayerSaveData;
  level: number;
  onSelectLevel: (nextLevel: number) => void;
  onOpenLevelSelect: () => void;
  onLevelCleared: (result: {
    level: number;
    timeSec: number;
    coinsCollected: number;
    rewardCoins: number;
    rewardXp: number;
  }) => void;
  onExitToMenu: () => void;
}

export function ParkourView({
  save,
  level,
  onSelectLevel,
  onOpenLevelSelect,
  onLevelCleared,
  onExitToMenu,
}: ParkourViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Parkour3DEngine | null>(null);
  const moveRef = useRef({ x: 0, z: 0 });
  const [instanceKey, setInstanceKey] = useState(0);

  const [hud, setHud] = useState<ParkourHudSnapshot>({
    level,
    title: `Stage ${level}`,
    biomeName: 'Metro Sky Obby',
    difficultyLabel: 'Mudah',
    progressPct: 0,
    elapsedSec: 0,
    coinsCollected: 0,
    checkpointReached: 0,
    totalCheckpoints: 0,
    fallsCount: 0,
    isCleared: false,
    rewardCoins: 80,
    rewardXp: 70,
    fps: 60,
  });

  const [clearedResult, setClearedResult] = useState<{
    level: number;
    timeSec: number;
    coinsCollected: number;
    rewardCoins: number;
    rewardXp: number;
  } | null>(null);

  const onClearedRef = useRef(onLevelCleared);
  onClearedRef.current = onLevelCleared;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    setClearedResult(null);
    const engine = new Parkour3DEngine(el, save, level, {
      onHudUpdate: (snap) => setHud(snap),
      onLevelCleared: (res) => {
        setClearedResult(res);
        onClearedRef.current(res);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, instanceKey]);

  const setMoveAxis = (axis: 'x' | 'z', val: number) => {
    moveRef.current[axis] = val;
    engineRef.current?.setVirtualInput(moveRef.current.x, moveRef.current.z);
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = (sec % 60).toFixed(1);
    return `${String(m).padStart(2, '0')}:${Number(s) < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950 select-none">
      {/* WebGL Canvas */}
      <div ref={containerRef} className="h-full w-full touch-none" />

      {/* Top HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 sm:p-4">
        <div className="flex flex-col gap-1 rounded-2xl border border-white/10 bg-slate-950/80 px-3.5 py-2.5 text-white">
          <div className="flex items-center gap-2.5">
            <span className="font-mono-num text-lg font-black text-emerald-400">
              Lv.{hud.level}/{TOTAL_PARKOUR_LEVELS}
            </span>
            <span className="text-xs font-bold text-slate-300">{hud.biomeName}</span>
            <span className="text-[11px] font-semibold text-amber-300">· {hud.difficultyLabel}</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-300">
            <span className="font-mono-num font-bold text-sky-300">{formatTime(hud.elapsedSec)}</span>
            <span className="flex items-center gap-1 font-mono-num font-bold text-amber-400">
              <Coins className="h-3.5 w-3.5" />
              {hud.coinsCollected}
            </span>
            <span className="flex items-center gap-1 font-mono-num text-emerald-300">
              <Flag className="h-3.5 w-3.5" />
              {hud.checkpointReached}/{hud.totalCheckpoints}
            </span>
            {save.settings.showFps && <span className="font-mono-num text-slate-400">{hud.fps} FPS</span>}
          </div>
          <div className="mt-1 h-1.5 w-44 overflow-hidden rounded-full bg-slate-800">
            <div className="h-full bg-emerald-400 transition-all" style={{ width: `${hud.progressPct}%` }} />
          </div>
        </div>

        {/* Top-Right Quick Actions */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            title="Respawn Checkpoint (R)"
            onClick={() => {
              audioEngine.playButtonClick();
              engineRef.current?.respawnAtCheckpoint();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-slate-950/80 text-white hover:bg-slate-900"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Pilih Level 1-50"
            onClick={() => {
              audioEngine.playButtonClick();
              onOpenLevelSelect();
            }}
            className="flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/80 px-3 text-xs font-bold text-white hover:bg-slate-900"
          >
            <Grid2x2 className="h-4 w-4 text-sky-400" />
            <span className="hidden sm:inline">Level</span>
          </button>
          <button
            type="button"
            title="Menu Utama"
            onClick={() => {
              audioEngine.playButtonClick();
              onExitToMenu();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-slate-950/80 text-white hover:bg-slate-900"
          >
            <Home className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom Controls (Mobile D-Pad + Camera Orbit + Jump) */}
      {!clearedResult && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between p-3 sm:p-5">
          {/* Touch D-Pad */}
          <div className="pointer-events-auto grid grid-cols-3 gap-1.5">
            <div />
            <button
              type="button"
              onPointerDown={() => setMoveAxis('z', -1)}
              onPointerUp={() => setMoveAxis('z', 0)}
              onPointerLeave={() => setMoveAxis('z', 0)}
              className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/20 bg-slate-950/75 text-white active:bg-sky-500/40"
            >
              <ArrowUp className="h-5 w-5" />
            </button>
            <div />
            <button
              type="button"
              onPointerDown={() => setMoveAxis('x', -1)}
              onPointerUp={() => setMoveAxis('x', 0)}
              onPointerLeave={() => setMoveAxis('x', 0)}
              className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/20 bg-slate-950/75 text-white active:bg-sky-500/40"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onPointerDown={() => setMoveAxis('z', 1)}
              onPointerUp={() => setMoveAxis('z', 0)}
              onPointerLeave={() => setMoveAxis('z', 0)}
              className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/20 bg-slate-950/75 text-white active:bg-sky-500/40"
            >
              <ArrowDown className="h-5 w-5" />
            </button>
            <button
              type="button"
              onPointerDown={() => setMoveAxis('x', 1)}
              onPointerUp={() => setMoveAxis('x', 0)}
              onPointerLeave={() => setMoveAxis('x', 0)}
              className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/20 bg-slate-950/75 text-white active:bg-sky-500/40"
            >
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>

          {/* Right: Camera Turn + Jump Button */}
          <div className="pointer-events-auto flex items-end gap-2.5">
            <div className="flex gap-1.5">
              <button
                type="button"
                title="Putar Kamera Kiri (Q)"
                onPointerDown={() => engineRef.current?.setCameraTurn(1)}
                onPointerUp={() => engineRef.current?.setCameraTurn(0)}
                onPointerLeave={() => engineRef.current?.setCameraTurn(0)}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-slate-950/75 text-slate-200 active:bg-slate-800"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                title="Putar Kamera Kanan (E)"
                onPointerDown={() => engineRef.current?.setCameraTurn(-1)}
                onPointerUp={() => engineRef.current?.setCameraTurn(0)}
                onPointerLeave={() => engineRef.current?.setCameraTurn(0)}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-slate-950/75 text-slate-200 active:bg-slate-800"
              >
                <RotateCw className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onPointerDown={() => engineRef.current?.triggerJump()}
              className="flex h-16 w-20 flex-col items-center justify-center rounded-2xl border border-emerald-400/55 bg-emerald-500/25 text-white active:scale-95"
            >
              <ArrowUp className="h-6 w-6 text-emerald-300" />
              <span className="text-[11px] font-extrabold uppercase tracking-wide">Lompat</span>
            </button>
          </div>
        </div>
      )}

      {/* Victory / Level Clear Overlay */}
      {clearedResult && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/85 p-4">
          <div className="w-full max-w-md rounded-3xl border border-emerald-400/45 bg-slate-900 p-6 text-center text-white shadow-2xl">
            <Trophy className="mx-auto h-11 w-11 text-amber-400" />
            <h2 className="mt-2 font-display text-2xl font-extrabold text-emerald-300">
              {clearedResult.level >= TOTAL_PARKOUR_LEVELS
                ? 'JUARA PARKUR LEVEL 50!'
                : `STAGE ${clearedResult.level} SELESAI!`}
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Waktu Tempuh: <strong className="font-mono-num text-white">{clearedResult.timeSec.toFixed(1)} detik</strong>
              {typeof save.parkourBestTimes?.[clearedResult.level] === 'number' && (
                <> · Rekor: {save.parkourBestTimes[clearedResult.level].toFixed(1)} dtk</>
              )}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-slate-950/80 p-3">
                <div className="text-slate-400">Hadiah Koin</div>
                <div className="mt-0.5 font-mono-num text-lg font-extrabold text-amber-400">
                  +{clearedResult.rewardCoins + clearedResult.coinsCollected * 5}
                </div>
              </div>
              <div className="rounded-xl bg-slate-950/80 p-3">
                <div className="text-slate-400">Hadiah XP</div>
                <div className="mt-0.5 font-mono-num text-lg font-extrabold text-emerald-400">
                  +{clearedResult.rewardXp} XP
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              {clearedResult.level < TOTAL_PARKOUR_LEVELS && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playButtonClick();
                    onSelectLevel(clearedResult.level + 1);
                  }}
                  className="flex min-h-[46px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-300"
                >
                  <span>Lanjut Level {clearedResult.level + 1}</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setInstanceKey((k) => k + 1)}
                  className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Ulangi</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenLevelSelect}
                  className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700"
                >
                  <Grid2x2 className="h-4 w-4" />
                  <span>Daftar Level</span>
                </button>
                <button
                  type="button"
                  onClick={onExitToMenu}
                  className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700"
                >
                  <Home className="h-4 w-4" />
                  <span>Menu</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
