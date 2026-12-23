import { useState } from 'react';
import { Check, Coins, Shirt, Sparkles, X } from 'lucide-react';
import { audioEngine } from '../game/audio';
import { CHARACTERS, SKINS } from '../game/characters';
import type { CharacterId, PlayerSaveData, SkinDef } from '../game/types';

interface ClothingShopModalProps {
  save: PlayerSaveData;
  onUpdateSave: (next: PlayerSaveData) => void;
  onEquipSkinLive: (characterId: CharacterId, skinId: string) => void;
  onClose: () => void;
}

export function ClothingShopModal({ save, onUpdateSave, onEquipSkinLive, onClose }: ClothingShopModalProps) {
  const [filterChar, setFilterChar] = useState<CharacterId | 'all'>('all');
  const [notice, setNotice] = useState<string | null>(null);

  const visibleSkins: SkinDef[] =
    filterChar === 'all' ? SKINS : SKINS.filter((s) => s.characterId === filterChar);

  const handleAction = (skin: SkinDef) => {
    audioEngine.unlock();
    const ownsSkin = save.unlockedSkins.includes(skin.id) || skin.price === 0;
    const ownsChar = save.unlockedCharacters.includes(skin.characterId);

    if (ownsSkin && ownsChar) {
      audioEngine.playPowerup();
      const next: PlayerSaveData = {
        ...save,
        selectedCharacterId: skin.characterId,
        selectedSkinId: skin.id,
      };
      onUpdateSave(next);
      onEquipSkinLive(skin.characterId, skin.id);
      setNotice(`Berhasil memakai ${skin.name}!`);
      window.setTimeout(() => setNotice(null), 1800);
      return;
    }

    if (save.coins < skin.price) {
      audioEngine.playHit();
      setNotice(`Koin kurang! Butuh ${skin.price.toLocaleString('id-ID')} koin.`);
      window.setTimeout(() => setNotice(null), 2000);
      return;
    }

    audioEngine.playReward();
    const unlockedSkins = Array.from(new Set([...save.unlockedSkins, skin.id]));
    const unlockedCharacters = Array.from(new Set([...save.unlockedCharacters, skin.characterId]));
    const next: PlayerSaveData = {
      ...save,
      coins: save.coins - skin.price,
      unlockedSkins,
      unlockedCharacters,
      selectedCharacterId: skin.characterId,
      selectedSkinId: skin.id,
    };
    onUpdateSave(next);
    onEquipSkinLive(skin.characterId, skin.id);
    setNotice(`Terbeli & dipakai: ${skin.name}!`);
    window.setTimeout(() => setNotice(null), 2200);
  };

  return (
    <div className="hud-safe-modal absolute inset-0 z-40 overflow-y-auto bg-slate-950/92">
      <div className="mx-auto flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-amber-400/40 bg-[#0B1120] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-slate-900/90 px-3 py-2 sm:px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
              <Shirt className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-black text-white sm:text-base">
                TOKO BAJU &amp; KOSTUM PAHLAWAN
              </h2>
              <p className="text-[10px] text-slate-300">
                Ganti kostum Spiderme, Fictor Geng Arie, Cten Amarta, Hulek, Ironion, Vidoom &amp; lainnya
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="font-mono-num flex items-center gap-1 rounded-xl border border-amber-400/40 bg-amber-400/15 px-2.5 py-1 text-xs font-black text-amber-300">
              <Coins className="h-3.5 w-3.5" />
              {save.coins.toLocaleString('id-ID')}
            </div>
            <button
              type="button"
              onClick={() => {
                audioEngine.playButtonClick();
                onClose();
              }}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-slate-800 text-slate-200 hover:bg-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Filter Bar (Horizontal scroll for 29 heroes cleanly on APK screens) */}
        <div className="flex shrink-0 flex-nowrap items-center gap-1 overflow-x-auto border-b border-white/10 bg-slate-950/60 px-3 py-1.5">
          <button
            type="button"
            onClick={() => setFilterChar('all')}
            className={`shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-extrabold transition ${
              filterChar === 'all' ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Semua ({SKINS.length})
          </button>
          {CHARACTERS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilterChar(c.id)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-extrabold transition ${
                filterChar === c.id ? 'bg-sky-400 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        {notice && (
          <div className="shrink-0 bg-emerald-500/20 px-3 py-1 text-center text-xs font-extrabold text-emerald-200">
            {notice}
          </div>
        )}

        {/* Skin Cards Grid */}
        <div className="grid flex-1 grid-cols-2 gap-2 overflow-y-auto p-2.5 sm:grid-cols-3 md:grid-cols-4 sm:p-3">
          {visibleSkins.map((skin) => {
            const owned = save.unlockedSkins.includes(skin.id) || skin.price === 0;
            const equipped = save.selectedSkinId === skin.id && save.selectedCharacterId === skin.characterId;
            const charLabel = CHARACTERS.find((c) => c.id === skin.characterId)?.name || skin.characterId;
            return (
              <div
                key={skin.id}
                className={`flex flex-col justify-between rounded-xl border p-2 transition ${
                  equipped
                    ? 'border-emerald-400 bg-emerald-500/15'
                    : 'border-white/10 bg-slate-900/85 hover:border-amber-400/50'
                }`}
              >
                <div>
                  {/* Color Swatch Preview */}
                  <div className="relative mb-2 flex h-12 items-center justify-center overflow-hidden rounded-lg border border-white/10">
                    <div className="h-full flex-1" style={{ backgroundColor: skin.primaryHex }} />
                    <div className="h-full flex-1" style={{ backgroundColor: skin.secondaryHex }} />
                    <div className="h-full w-6" style={{ backgroundColor: skin.accentHex }} />
                    <span className="absolute right-1 top-1 rounded bg-slate-950/85 px-1.5 py-0.5 text-[8px] font-black uppercase text-white">
                      {charLabel}
                    </span>
                  </div>
                  <div className="truncate text-xs font-black text-white">{skin.name}</div>
                  <div className="mt-0.5 line-clamp-2 text-[10px] leading-tight text-slate-400">
                    {skin.description}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleAction(skin)}
                  className={`mt-2 flex w-full items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-black transition active:scale-95 ${
                    equipped
                      ? 'bg-emerald-500 text-slate-950'
                      : owned
                        ? 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                        : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  }`}
                >
                  {equipped ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Dipakai</span>
                    </>
                  ) : owned ? (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Pakai</span>
                    </>
                  ) : (
                    <>
                      <Coins className="h-3.5 w-3.5" />
                      <span>{skin.price.toLocaleString('id-ID')}</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
