import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Coins,
  Flag,
  Gauge,
  Home,
  Mountain,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import { audioEngine } from '../game/audio';
import { MountainMotocrossEngine, type MotocrossHudSnapshot } from '../game/motocrossEngine';
import type { PlayerSaveData } from '../game/types';

interface MotocrossViewProps {
  save: PlayerSaveData;
  onSummitReached: (result: { timeSec: number; coinsCollected: number; rewardCoins: number; rewardXp: number }) => void;
  onExitToMenu: () => void;
}

export function MotocrossView({ save, onSummitReached, onExitToMenu }: MotocrossViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MountainMotocrossEngine | null>(null);
  const inputRef = useRef({ throttle: 0, steer: 0 });
  const [instanceKey, setInstanceKey] = useState(0);

  const [hud, setHud] = useState<MotocrossHudSnapshot>({
    speedKmh: 0,
    altitudeM: 0,
    targetAltitudeM: 48,
    progressPct: 0,
    elapsedSec: 0,
    coinsCollected: 0,
    checkpointReached: 0,
    totalCheckpoints: 3,
    isSummit: false,
    surface: 'TANAH',
    fps: 60,
  });

  const [summitResult, setSummitResult] = useState<{
    timeSec: number;
    coinsCollected: number;
    rewardCoins: number;
    rewardXp: number;
  } | null>(null);

  const onSummitRef = useRef(onSummitReached);
  onSummitRef.current = onSummitReached;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    setSummitResult(null);
    const engine = new MountainMotocrossEngine(el, save, {
      onHudUpdate: (snap) => setHud(snap),
      onSummitReached: (res) => {
        setSummitResult(res);
        onSummitRef.current(res);
      },
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instanceKey]);

  const setInput = (k: 'throttle' | 'steer', v: number) => {
    if (v !== 0) {
      audioEngine.unlock();
      audioEngine.startMotocrossEngine();
    }
    inputRef.current[k] = v;
    engineRef.current?.setVirtualInput(inputRef.current.throttle, inputRef.current.steer);
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-sky-900 select-none">
      <div ref={containerRef} className="h-full w-full touch-none" />

      {/* Top HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 sm:p-4">
        <div className="flex flex-col gap-1 rounded-2xl border border-white/15 bg-slate-950/80 px-3.5 py-2.5 text-white">
          <div className="flex items-center gap-2">
            <Mountain className="h-4 w-4 text-emerald-400" />
            <span className="font-display text-sm font-extrabold text-amber-300">Motor Cross Gunung</span>
            <span className="font-mono-num text-xs font-bold text-sky-300">
              {hud.altitudeM}m / {hud.targetAltitudeM}m
            </span>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-black tracking-wide ${
                hud.surface === 'LUMPUR'
                  ? 'bg-amber-900/90 text-amber-200'
                  : hud.surface === 'RUMPUT'
                    ? 'bg-emerald-700/90 text-emerald-100'
                    : hud.surface === 'JEMBATAN'
                      ? 'bg-yellow-900/90 text-yellow-200'
                      : hud.surface === 'BOOST'
                        ? 'bg-orange-500 text-slate-950'
                        : hud.surface === 'UDARA'
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-amber-700/90 text-amber-100'
              }`}
            >
              {hud.surface}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-300">
            <span className="flex items-center gap-1 font-mono-num font-bold text-emerald-400">
              <Gauge className="h-3.5 w-3.5" />
              {hud.speedKmh} km/h
            </span>
            <span className="flex items-center gap-1 font-mono-num font-bold text-amber-400">
              <Coins className="h-3.5 w-3.5" />
              {hud.coinsCollected}
            </span>
            <span className="flex items-center gap-1 font-mono-num text-sky-300">
              <Flag className="h-3.5 w-3.5" />
              {hud.checkpointReached}/{hud.totalCheckpoints}
            </span>
            <span className="font-mono-num text-slate-300">{hud.elapsedSec.toFixed(1)}s</span>
          </div>
          <div className="mt-0.5 h-1.5 w-48 overflow-hidden rounded-full bg-slate-800">
            <div className="h-full bg-amber-400 transition-all" style={{ width: `${hud.progressPct}%` }} />
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            title="Respawn Checkpoint (R)"
            onClick={() => {
              audioEngine.playButtonClick();
              engineRef.current?.respawn();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-slate-950/80 text-white hover:bg-slate-900"
          >
            <RotateCcw className="h-4 w-4" />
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

      {/* Bottom 16:9 Landscape Controls */}
      {!summitResult && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between p-3 sm:p-5">
          {/* Steer Left / Right */}
          <div className="pointer-events-auto flex gap-2.5">
            <button
              type="button"
              onPointerDown={() => setInput('steer', -1)}
              onPointerUp={() => setInput('steer', 0)}
              onPointerLeave={() => setInput('steer', 0)}
              onPointerCancel={() => setInput('steer', 0)}
              className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/25 bg-slate-950/75 text-white active:bg-sky-500/40"
            >
              <ArrowLeft className="h-6 w-6" />
            </button>
            <button
              type="button"
              onPointerDown={() => setInput('steer', 1)}
              onPointerUp={() => setInput('steer', 0)}
              onPointerLeave={() => setInput('steer', 0)}
              onPointerCancel={() => setInput('steer', 0)}
              className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/25 bg-slate-950/75 text-white active:bg-sky-500/40"
            >
              <ArrowRight className="h-6 w-6" />
            </button>
          </div>

          {/* Brake, Jump, Gas */}
          <div className="pointer-events-auto flex items-end gap-2.5">
            <button
              type="button"
              onPointerDown={() => setInput('throttle', -1)}
              onPointerUp={() => setInput('throttle', 0)}
              onPointerLeave={() => setInput('throttle', 0)}
              onPointerCancel={() => setInput('throttle', 0)}
              className="flex h-12 w-16 items-center justify-center rounded-2xl border border-rose-400/45 bg-rose-500/20 text-xs font-extrabold uppercase text-rose-200 active:scale-95"
            >
              Rem
            </button>
            <button
              type="button"
              onPointerDown={() => {
                audioEngine.unlock();
                audioEngine.startMotocrossEngine();
                engineRef.current?.triggerJump();
              }}
              className="flex h-14 w-16 flex-col items-center justify-center rounded-2xl border border-sky-400/50 bg-sky-500/25 text-white active:scale-95"
            >
              <ArrowUp className="h-5 w-5 text-sky-300" />
              <span className="text-[10px] font-extrabold uppercase">Lompat</span>
            </button>
            <button
              type="button"
              onPointerDown={() => setInput('throttle', 1)}
              onPointerUp={() => setInput('throttle', 0)}
              onPointerLeave={() => setInput('throttle', 0)}
              onPointerCancel={() => setInput('throttle', 0)}
              className="flex h-16 w-20 flex-col items-center justify-center rounded-2xl border border-amber-400/60 bg-amber-400/30 text-amber-100 active:scale-95"
            >
              <Gauge className="h-5 w-5 text-amber-300" />
              <span className="text-[11px] font-black uppercase tracking-wide">GAS</span>
            </button>
          </div>
        </div>
      )}

      {/* Summit Victory Modal */}
      {summitResult && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/85 p-4">
          <div className="w-full max-w-md rounded-3xl border border-amber-400/50 bg-slate-900 p-6 text-center text-white shadow-2xl">
            <Trophy className="mx-auto h-11 w-11 text-amber-400" />
            <h2 className="mt-2 font-display text-2xl font-extrabold text-amber-300">
              PUNCAK GUNUNG TERCAPAI!
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Waktu Tempuh: <strong className="font-mono-num text-white">{summitResult.timeSec.toFixed(1)} detik</strong>
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-slate-950/80 p-3">
                <div className="text-slate-400">Hadiah Koin</div>
                <div className="mt-0.5 font-mono-num text-lg font-extrabold text-amber-400">
                  +{summitResult.rewardCoins + summitResult.coinsCollected * 5}
                </div>
              </div>
              <div className="rounded-xl bg-slate-950/80 p-3">
                <div className="text-slate-400">Hadiah XP</div>
                <div className="mt-0.5 font-mono-num text-lg font-extrabold text-emerald-400">
                  +{summitResult.rewardXp} XP
                </div>
              </div>
            </div>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setInstanceKey((k) => k + 1)}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Main Lagi</span>
              </button>
              <button
                type="button"
                onClick={onExitToMenu}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700"
              >
                <Home className="h-4 w-4" />
                <span>Menu Utama</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
