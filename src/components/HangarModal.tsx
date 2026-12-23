import { useEffect, useState } from 'react';
import { ArrowUpCircle, Box, Check, Coins, Dog, FastForward, Upload, X } from 'lucide-react';
import { audioEngine } from '../game/audio';
import {
  CHARACTERS,
  getCharacterUpgradeCost,
  getComputedCharacterStats,
  getPetUpgradeCost,
  GLTF_MODEL_CATALOG,
  HOVERBOARDS,
  PETS,
  SKINS,
} from '../game/characters';
import { gltfRegistry } from '../game/models3d';
import type { AnimationClipName, CharacterId, PlayerSaveData } from '../game/types';
import { CharacterShowcaseCanvas } from './CharacterShowcaseCanvas';

interface HangarModalProps {
  save: PlayerSaveData;
  onUpdateSave: (next: PlayerSaveData) => void;
  onClose: () => void;
}

const ANIMATION_CLIPS: AnimationClipName[] = ['Idle', 'Run', 'Jump', 'Roll', 'Fall', 'Death', 'Victory'];

export function HangarModal({ save, onUpdateSave, onClose }: HangarModalProps) {
  const [tab, setTab] = useState<'characters' | 'hoverboards' | 'pets' | 'gltf'>('characters');
  const [previewChar, setPreviewChar] = useState<CharacterId>(save.selectedCharacterId);
  const [previewClip, setPreviewClip] = useState<AnimationClipName>('Idle');
  const [customKeys, setCustomKeys] = useState<string[]>(() => gltfRegistry.getCustomModelKeys());
  const [gltfStatus, setGltfStatus] = useState('');

  useEffect(() => {
    return gltfRegistry.subscribe(() => {
      setCustomKeys(gltfRegistry.getCustomModelKeys());
    });
  }, []);

  const charDef = CHARACTERS.find((c) => c.id === previewChar) || CHARACTERS[0];
  const charOwned = save.unlockedCharacters.includes(previewChar);
  const charLevel = save.characterLevels[previewChar] || 1;
  const stats = getComputedCharacterStats(previewChar, charLevel);
  const upgradeCost = getCharacterUpgradeCost(charLevel);

  const charSkins = SKINS.filter((s) => s.characterId === previewChar);
  const activeSkinForPreview = charSkins.some((s) => s.id === save.selectedSkinId)
    ? save.selectedSkinId
    : charSkins[0].id;

  const buyOrEquipChar = () => {
    audioEngine.playButtonClick();
    if (charOwned) {
      onUpdateSave({
        ...save,
        selectedCharacterId: previewChar,
        selectedSkinId: activeSkinForPreview,
      });
      return;
    }
    if (save.coins < charDef.price) return;
    audioEngine.playReward();
    onUpdateSave({
      ...save,
      coins: save.coins - charDef.price,
      unlockedCharacters: [...save.unlockedCharacters, previewChar],
      selectedCharacterId: previewChar,
      selectedSkinId: charSkins[0].id,
    });
  };

  const upgradeChar = () => {
    if (!charOwned || charLevel >= 10 || save.coins < upgradeCost) return;
    audioEngine.playReward();
    onUpdateSave({
      ...save,
      coins: save.coins - upgradeCost,
      characterLevels: { ...save.characterLevels, [previewChar]: charLevel + 1 },
    });
  };

  const buyOrEquipSkin = (skinId: string, price: number) => {
    audioEngine.playButtonClick();
    const owned = save.unlockedSkins.includes(skinId);
    if (owned) {
      onUpdateSave({ ...save, selectedCharacterId: previewChar, selectedSkinId: skinId });
      return;
    }
    if (save.coins < price) return;
    audioEngine.playReward();
    onUpdateSave({
      ...save,
      coins: save.coins - price,
      unlockedSkins: [...save.unlockedSkins, skinId],
      selectedCharacterId: previewChar,
      selectedSkinId: skinId,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-6">
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="font-display text-xl font-extrabold">Hangar 3D & Koleksi</h2>
            <p className="text-xs text-slate-400">Karakter, Skin, Hoverboard, Pet & Dukungan Model GLB/GLTF</p>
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
            { id: 'characters', label: 'Karakter & Skin' },
            { id: 'hoverboards', label: 'Hoverboard' },
            { id: 'pets', label: 'Pet Companion' },
            { id: 'gltf', label: 'GLTF / .GLB Loader' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`min-h-[38px] whitespace-nowrap rounded-xl px-4 py-2 transition ${
                tab === t.id ? 'bg-sky-400 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-12">
          {/* Left 3D Preview */}
          <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-950/75 p-4 lg:col-span-5">
            <CharacterShowcaseCanvas
              characterId={previewChar}
              skinId={activeSkinForPreview}
              hoverboardId={save.selectedHoverboardId}
              showHoverboard={tab === 'hoverboards'}
              petId={save.selectedPetId}
              clip={previewClip}
              className="h-64 w-full sm:h-72"
            />
            <div className="mt-3">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Uji Animasi 3D (Putar 360° dengan drag)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ANIMATION_CLIPS.map((clipName) => (
                  <button
                    key={clipName}
                    type="button"
                    onClick={() => setPreviewClip(clipName)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      previewClip === clipName ? 'bg-sky-400 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {clipName}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Management Panel */}
          <div className="flex flex-col gap-4 lg:col-span-7">
            {tab === 'characters' && (
              <>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {CHARACTERS.map((c) => {
                    const owned = save.unlockedCharacters.includes(c.id);
                    const equipped = save.selectedCharacterId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setPreviewChar(c.id)}
                        className={`rounded-2xl border p-3 text-left transition ${
                          previewChar === c.id
                            ? 'border-sky-400 bg-sky-400/10'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-sm font-bold text-white">{c.name.split(' ')[0]}</div>
                        <div className="text-[11px] text-slate-400">{c.role}</div>
                        <div className="mt-2 text-xs font-bold">
                          {equipped ? (
                            <span className="text-emerald-400">Dipakai</span>
                          ) : owned ? (
                            <span className="text-sky-300">Dimiliki</span>
                          ) : (
                            <span className="font-mono-num text-amber-300">{c.price} Koin</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Stats & Actions */}
                <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-display text-lg font-extrabold text-white">
                        {charDef.name} · Lv.{charLevel}
                      </div>
                      <p className="text-xs text-slate-400">{charDef.tagline}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={!charOwned && save.coins < charDef.price}
                        onClick={buyOrEquipChar}
                        className="min-h-[40px] whitespace-nowrap rounded-xl bg-sky-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-300 disabled:opacity-45"
                      >
                        {save.selectedCharacterId === previewChar
                          ? 'Sedang Dipakai'
                          : charOwned
                          ? 'Pilih Karakter'
                          : `Buka (${charDef.price} Koin)`}
                      </button>
                      {charOwned && (
                        <button
                          type="button"
                          disabled={charLevel >= 10 || save.coins < upgradeCost}
                          onClick={upgradeChar}
                          className="flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-45"
                        >
                          <ArrowUpCircle className="h-4 w-4" />
                          <span>{charLevel >= 10 ? 'MAX' : `Upgrade (${upgradeCost})`}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                    {[
                      { label: 'Kecepatan (Speed)', val: stats.speed, col: 'bg-sky-400' },
                      { label: 'Lompatan (Jump)', val: stats.jump, col: 'bg-emerald-400' },
                      { label: 'Magnet Koin', val: stats.magnet, col: 'bg-amber-400' },
                      { label: 'Keberuntungan (Luck)', val: stats.luck, col: 'bg-purple-400' },
                    ].map((st) => (
                      <div key={st.label}>
                        <div className="mb-1 flex justify-between text-slate-300">
                          <span>{st.label}</span>
                          <span className="font-mono-num font-bold">{st.val}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                          <div className={`h-full ${st.col}`} style={{ width: `${st.val}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Skins */}
                <div>
                  <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                    Skin Karakter
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {charSkins.map((sk) => {
                      const owned = save.unlockedSkins.includes(sk.id);
                      const equipped = save.selectedSkinId === sk.id;
                      return (
                        <div
                          key={sk.id}
                          className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-950/70 p-3"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span
                                className="h-3.5 w-3.5 rounded-full"
                                style={{ backgroundColor: sk.primaryHex }}
                              />
                              <span className="text-sm font-bold">{sk.name}</span>
                            </div>
                            <p className="mt-1 text-[11px] text-slate-400">{sk.description}</p>
                          </div>
                          <button
                            type="button"
                            disabled={!owned && save.coins < sk.price}
                            onClick={() => buyOrEquipSkin(sk.id, sk.price)}
                            className="mt-3 min-h-[36px] whitespace-nowrap rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-45"
                          >
                            {equipped ? 'Dipakai' : owned ? 'Pakai Skin' : `Beli (${sk.price})`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {tab === 'hoverboards' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {HOVERBOARDS.map((hb) => {
                  const owned = save.unlockedHoverboards.includes(hb.id);
                  const equipped = save.selectedHoverboardId === hb.id;
                  return (
                    <div
                      key={hb.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-950/70 p-4"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-2 font-display text-base font-bold">
                            <FastForward className="h-4 w-4" style={{ color: hb.primaryHex }} />
                            {hb.name}
                          </span>
                          <span className="font-mono-num text-xs font-bold text-emerald-400">
                            +{hb.speedBonusPct}% Speed
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-slate-400">{hb.description}</p>
                      </div>
                      <button
                        type="button"
                        disabled={!owned && save.coins < hb.price}
                        onClick={() => {
                          audioEngine.playButtonClick();
                          if (owned) {
                            onUpdateSave({ ...save, selectedHoverboardId: hb.id });
                          } else if (save.coins >= hb.price) {
                            audioEngine.playReward();
                            onUpdateSave({
                              ...save,
                              coins: save.coins - hb.price,
                              unlockedHoverboards: [...save.unlockedHoverboards, hb.id],
                              selectedHoverboardId: hb.id,
                            });
                          }
                        }}
                        className="mt-4 min-h-[40px] whitespace-nowrap rounded-xl bg-sky-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-300 disabled:opacity-45"
                      >
                        {equipped ? 'Sedang Dipakai' : owned ? 'Pasang Board' : `Beli (${hb.price} Koin)`}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'pets' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {PETS.map((pet) => {
                  const owned = save.unlockedPets.includes(pet.id);
                  const equipped = save.selectedPetId === pet.id;
                  const lvl = save.petLevels[pet.id] || 1;
                  const buffPct = pet.baseBuffPct + (lvl - 1) * 4;
                  const upCost = getPetUpgradeCost(lvl);
                  return (
                    <div
                      key={pet.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-950/70 p-4"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-2 font-display text-base font-bold">
                            <Dog className="h-4 w-4" style={{ color: pet.primaryHex }} />
                            {pet.name}
                          </span>
                          <span className="font-mono-num text-xs font-bold text-sky-400">Lv.{lvl}</span>
                        </div>
                        <div className="mt-1.5 text-xs text-emerald-300">
                          Buff: +{buffPct}% {pet.buffLabel}
                        </div>
                      </div>

                      <div className="mt-4 flex gap-2">
                        <button
                          type="button"
                          disabled={!owned && save.coins < pet.price}
                          onClick={() => {
                            audioEngine.playButtonClick();
                            if (owned) {
                              onUpdateSave({
                                ...save,
                                selectedPetId: equipped ? null : pet.id,
                              });
                            } else if (save.coins >= pet.price) {
                              audioEngine.playReward();
                              onUpdateSave({
                                ...save,
                                coins: save.coins - pet.price,
                                unlockedPets: [...save.unlockedPets, pet.id],
                                petLevels: { ...save.petLevels, [pet.id]: 1 },
                                selectedPetId: pet.id,
                              });
                            }
                          }}
                          className="min-h-[40px] flex-1 whitespace-nowrap rounded-xl bg-sky-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-300 disabled:opacity-45"
                        >
                          {equipped ? 'Lepas Pet' : owned ? 'Bawa Berlari' : `Adopsi (${pet.price})`}
                        </button>
                        {owned && (
                          <button
                            type="button"
                            disabled={lvl >= 8 || save.coins < upCost}
                            onClick={() => {
                              audioEngine.playReward();
                              onUpdateSave({
                                ...save,
                                coins: save.coins - upCost,
                                petLevels: { ...save.petLevels, [pet.id]: lvl + 1 },
                              });
                            }}
                            className="min-h-[40px] whitespace-nowrap rounded-xl bg-amber-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-45"
                          >
                            {lvl >= 8 ? 'MAX' : `Up (${upCost})`}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'gltf' && (
              <div className="space-y-3">
                <div className="rounded-2xl border border-sky-400/25 bg-sky-500/10 p-3.5 text-xs text-slate-200">
                  Semua entitas menggunakan rig 3D prosedural secara otomatis. Unggah file <strong>.glb / .gltf</strong> Anda sendiri untuk langsung menggantikan model di pratinjau & arena lari.
                </div>
                {gltfStatus && (
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
                    {gltfStatus}
                  </div>
                )}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {GLTF_MODEL_CATALOG.map((entry) => {
                    const isCustom = customKeys.includes(entry.key);
                    return (
                      <div
                        key={entry.key}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-950/70 p-3"
                      >
                        <div>
                          <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                            <Box className="h-3.5 w-3.5 text-sky-400" />
                            <span>{entry.filename}</span>
                            {isCustom && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {entry.label} · {isCustom ? 'GLB Kustom Aktif' : 'Prosedural 3D'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <label className="flex min-h-[34px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-sky-300 hover:bg-slate-700">
                            <Upload className="h-3.5 w-3.5" />
                            <span>Muat .GLB</span>
                            <input
                              type="file"
                              accept=".glb,.gltf"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const res = await gltfRegistry.registerCustomFile(entry.key, file);
                                if (res.ok) {
                                  setGltfStatus(`Model ${entry.filename} dimuat (${res.animations.length} klip animasi).`);
                                } else {
                                  setGltfStatus(res.error || 'Gagal memuat file GLB.');
                                }
                              }}
                            />
                          </label>
                          {isCustom && (
                            <button
                              type="button"
                              onClick={() => gltfRegistry.clearCustomModel(entry.key)}
                              className="rounded-lg bg-rose-500/20 px-2 py-1 text-[11px] font-bold text-rose-300 hover:bg-rose-500/30"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
