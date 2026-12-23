import { CheckCircle2, Lock, Mountain, Play, X } from 'lucide-react';
import { audioEngine } from '../game/audio';
import { getParkourBiomeForLevel, TOTAL_PARKOUR_LEVELS } from '../game/parkourLevels';
import type { PlayerSaveData } from '../game/types';

interface ParkourLevelModalProps {
  save: PlayerSaveData;
  onSelectLevel: (level: number) => void;
  onClose: () => void;
}

export function ParkourLevelModal({ save, onSelectLevel, onClose }: ParkourLevelModalProps) {
  const unlockedMax = Math.max(1, Math.min(TOTAL_PARKOUR_LEVELS, save.parkourUnlockedLevel || 1));
  const completedSet = new Set(save.parkourCompletedLevels || []);
  const levels = Array.from({ length: TOTAL_PARKOUR_LEVELS }, (_, i) => i + 1);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-2 sm:p-4">
      <div className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
              <Mountain className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-extrabold">Parkur 3D Obby · Level 1–50</h2>
              <p className="text-xs text-slate-400">
                Selesai: <strong className="font-mono-num text-emerald-400">{completedSet.size}</strong> / {TOTAL_PARKOUR_LEVELS} Stage ·
                Terbuka sampai <strong className="font-mono-num text-sky-400">Lv.{unlockedMax}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Level Grid */}
        <div className="grid flex-1 grid-cols-3 gap-2.5 overflow-y-auto p-4 sm:grid-cols-5 md:grid-cols-6">
          {levels.map((lv) => {
            const unlocked = lv <= unlockedMax;
            const completed = completedSet.has(lv);
            const bestTime = save.parkourBestTimes?.[lv];
            const biome = getParkourBiomeForLevel(lv);
            return (
              <button
                key={lv}
                type="button"
                disabled={!unlocked}
                onClick={() => {
                  audioEngine.playButtonClick();
                  onSelectLevel(lv);
                }}
                className={`group flex flex-col items-center justify-between rounded-2xl border p-3 text-center transition ${
                  completed
                    ? 'border-emerald-400/50 bg-emerald-500/10 hover:bg-emerald-500/20'
                    : unlocked
                      ? 'border-sky-400/40 bg-slate-950/75 hover:border-sky-300 hover:bg-sky-500/10'
                      : 'cursor-not-allowed border-slate-800 bg-slate-950/40 opacity-50'
                }`}
              >
                <div className="flex w-full items-center justify-between text-[10px]">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: biome.accentHex }}
                    title={biome.name}
                  />
                  {completed ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  ) : !unlocked ? (
                    <Lock className="h-3.5 w-3.5 text-slate-500" />
                  ) : (
                    <Play className="h-3 w-3 text-sky-400" />
                  )}
                </div>
                <div className="my-1.5 font-mono-num text-xl font-black text-white">Lv.{lv}</div>
                <div className="w-full truncate text-[10px] font-semibold text-slate-400">
                  {typeof bestTime === 'number' ? `${bestTime.toFixed(1)} dtk` : unlocked ? biome.name.split(' ')[0] : 'Terkunci'}
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer Quick Continue */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-950/60 px-5 py-3 text-xs text-slate-300">
          <span>Kontrol: WASD / Panah gerak · Spasi lompat · Q/E atau drag layar putar kamera · R respawn.</span>
          <button
            type="button"
            onClick={() => {
              audioEngine.playButtonClick();
              onSelectLevel(unlockedMax);
            }}
            className="flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-300"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Main Level {unlockedMax}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
