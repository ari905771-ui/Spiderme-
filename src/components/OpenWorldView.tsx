import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bike,
  Car,
  CheckCircle2,
  Clock,
  Coins,
  Crosshair,
  Dumbbell,
  Flame,
  Footprints,
  Gauge,
  Heart,
  Lightbulb,
  MapPin,
  Plane,
  RotateCcw,
  Settings,
  Shirt,
  SkipForward,
  Smile,
  Sparkles,
  Swords,
  Target,
  Users,
  Volume2,
  Wifi,
  WifiOff,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { ArcadeHallModal } from './ArcadeHallModal';
import { HeroWorkshopModal } from './HeroWorkshopModal';
import type { CustomHeroAsset } from '../game/customHeroes';
import { ClothingShopModal } from './ClothingShopModal';
import { audioEngine } from '../game/audio';
import {
  CHARACTERS,
  getCharacterUpgradeCost,
  HERO_FLIGHT_SKILLS,
  HERO_SKILLS,
  SKINS,
} from '../game/characters';
import { OpenWorldCityEngine, type OpenWorldHudSnapshot } from '../game/openWorldEngine';
import {
  WORLD_EMOTES,
  type CharacterId,
  type NetworkMode,
  type PlayerSaveData,
  type WorldPlayerState,
  type WorldVehicleKind,
} from '../game/types';

interface OpenWorldViewProps {
  save: PlayerSaveData;
  networkMode: NetworkMode;
  isDeviceOffline?: boolean;
  localPlayerId: string;
  worldPeers: WorldPlayerState[];
  worldConnected: boolean;
  onUpdateSave: (next: PlayerSaveData) => void;
  onToggleNetworkMode: () => void;
  onCoinEarned: (coinsDelta: number, xpDelta: number) => void;
  onBroadcastState: (state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    vehicle: WorldVehicleKind;
    action: 'idle' | 'run' | 'jump' | 'dance' | 'drive';
    coins: number;
  }) => void;
  onBroadcastEmote: (emoji: string, isDance: boolean) => void;
  onOpenSettings: () => void;
}

export function OpenWorldView({
  save,
  networkMode,
  isDeviceOffline = false,
  localPlayerId,
  worldPeers,
  worldConnected,
  onUpdateSave,
  onToggleNetworkMode,
  onCoinEarned,
  onBroadcastState,
  onBroadcastEmote,
  onOpenSettings,
}: OpenWorldViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<OpenWorldCityEngine | null>(null);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [arcadeOpen, setArcadeOpen] = useState(false);
  const [missionOpen, setMissionOpen] = useState(false);
  const [heroOpen, setHeroOpen] = useState(false);
  const [addHeroOpen, setAddHeroOpen] = useState(false);
  const [teleportOpen, setTeleportOpen] = useState(false);
  const [mapPin, setMapPin] = useState<{ left: number; top: number } | null>(null);
  const [stickPosition, setStickPosition] = useState({ x: 0, y: 0 });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [gameVoiceEnabled, setGameVoiceEnabled] = useState(true);
  const lastSpokenTextRef = useRef('');
  const speakGameText = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) return;
    const cleanText = text.replace(/\s+/g, ' ').trim();
    const synth = window.speechSynthesis;
    synth.cancel();

    const speak = () => {
      const voices = synth.getVoices();
      const englishVoices = voices.filter((voice) => /^en([-_]|$)/i.test(voice.lang));
      // Prefer natural-sounding English voices exposed by Android; voice availability
      // depends on the speech engine and language packs installed on the device.
      const preferredVoice =
        englishVoices.find((voice) => /natural|enhanced|neural|premium/i.test(voice.name)) ||
        englishVoices.find((voice) => /google|english.*(us|uk)|samantha|aria|jenny/i.test(voice.name)) ||
        englishVoices.find((voice) => /en-US/i.test(voice.lang)) ||
        englishVoices[0] ||
        null;

      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = preferredVoice?.lang || 'en-US';
      utterance.voice = preferredVoice;
      // Slightly expressive anime-dub pacing; this tunes the system voice rather
      // than synthesizing a copyrighted character or guaranteeing a specific timbre.
      utterance.rate = 0.92;
      utterance.pitch = 1.08;
      utterance.volume = 1;
      synth.speak(utterance);
    };

    // Android may populate its voice list asynchronously after WebView startup.
    if (synth.getVoices().length > 0) speak();
    else {
      const onVoicesChanged = () => {
        synth.removeEventListener('voiceschanged', onVoicesChanged);
        speak();
      };
      synth.addEventListener('voiceschanged', onVoicesChanged);
      window.setTimeout(() => {
        synth.removeEventListener('voiceschanged', onVoicesChanged);
        if (synth.speaking || synth.pending) return;
        speak();
      }, 900);
    }
  };

  const [hud, setHud] = useState<OpenWorldHudSnapshot>({
    vehicle: 'foot',
    activeCharId: save.selectedCharacterId,
    districtName: 'Grove Street',
    speedKmh: 0,
    altitudeM: 0,
    coinsCollected: 0,
    nearbyVehicle: null,
    nearBuilding: null,
    activeEmote: '',
    playerX: 0,
    playerZ: 68,
    playerYaw: Math.PI,
    onlineCount: 1,
    fps: 60,
    clockTimeStr: '16:15',
    timePeriodLabel: 'Sore',
    isSpiderMode: save.selectedCharacterId === 'spider',
    isVenomMode: save.selectedCharacterId === 'venom',
    isSkySwinging: false,
    isLampZipping: false,
    isPerchedOnLamp: false,
    hasNearLamp: false,
    combatRedFlash: 0,
    playerHp: 100,
    playerMaxHp: 100,
    heroLevel: 1,
    heroPower: 28,
    activeSkillName: HERO_SKILLS[save.selectedCharacterId].name,
    activeSkillShortLabel: HERO_SKILLS[save.selectedCharacterId].shortLabel,
    activeSkillColor: HERO_SKILLS[save.selectedCharacterId].colorHex,
    activeFlightName: HERO_FLIGHT_SKILLS[save.selectedCharacterId].name,
    activeFlightShortLabel: HERO_FLIGHT_SKILLS[save.selectedCharacterId].shortLabel,
    activeFlightColor: HERO_FLIGHT_SKILLS[save.selectedCharacterId].colorHex,
    skillCooldown: 0,
    skillMaxCooldown: HERO_SKILLS[save.selectedCharacterId].cooldownSec,
    cutscenePhase: 'walk_buy',
    cutsceneCaption: '',
    missionStep: 0,
    missionTitle: 'Misi 1: Toko Baju',
    missionHint: 'Ikuti panah emas ke TOKO BAJU & coba skin!',
    trainingHits: 0,
    ninjasDefeated: 0,
    ninjasTarget: 5,
    commanderDefeated: false,
    bossHp: 1200,
    bossMaxHp: 1200,
    bossDefeated: false,
    nearBoss: false,
    lastHitInfo: null,
    storyDialog: null,
    isEndingMovie: false,
    endingMovieCaption: '',
    radarVehicles: [],
    radarPeers: [],
    radarEnemies: [],
    radarAllies: [],
    radarMission: null,
  });

  const onCoinRef = useRef(onCoinEarned);
  onCoinRef.current = onCoinEarned;
  const onStateRef = useRef(onBroadcastState);
  onStateRef.current = onBroadcastState;
  const onEmoteRef = useRef(onBroadcastEmote);
  onEmoteRef.current = onBroadcastEmote;

  // Analog stick: normalize the thumb position so diagonal movement is not faster.
  const updateMobileStick = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const radius = Math.max(1, Math.min(rect.width, rect.height) * 0.34);
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(dx, dy);
    const scale = length > radius ? radius / length : 1;
    const x = Math.max(-1, Math.min(1, (dx * scale) / radius));
    const y = Math.max(-1, Math.min(1, (dy * scale) / radius));
    setStickPosition({ x, y });
    engineRef.current?.setVirtualInput({ moveX: x, moveZ: y });
  };
  const resetMobileStick = () => {
    setStickPosition({ x: 0, y: 0 });
    engineRef.current?.setVirtualInput({ moveX: 0, moveZ: 0 });
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const engine = new OpenWorldCityEngine(el, save, localPlayerId, {
      onHudUpdate: (snap) => setHud(snap),
      onCoinEarned: (c, xp) => onCoinRef.current(c, xp),
      onBroadcastState: (st) => onStateRef.current(st),
      onBroadcastEmote: (em, dance) => onEmoteRef.current(em, dance),
      onEventToast: (msg) => {
        setToastMsg(msg);
        window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3400);
      },
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.updatePeers(networkMode === 'online' ? worldPeers : []);
    }
  }, [worldPeers, networkMode]);

  // Read mission/story/cutscene text aloud in Indonesian when it changes.
  useEffect(() => {
    if (!gameVoiceEnabled) return;
    const activeText = hud.storyDialog?.text || hud.cutsceneCaption || (hud.isEndingMovie ? hud.endingMovieCaption : '') || `${hud.missionTitle}. ${hud.missionHint}`;
    const normalized = activeText.trim();
    if (!normalized || normalized === lastSpokenTextRef.current) return;
    lastSpokenTextRef.current = normalized;
    speakGameText(normalized);
  }, [gameVoiceEnabled, hud.storyDialog?.text, hud.cutsceneCaption, hud.isEndingMovie, hud.endingMovieCaption, hud.missionTitle, hud.missionHint]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.applyGraphicsSettings(save.settings);
    }
  }, [save.settings]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.syncSaveData(save);
    }
  }, [save]);

  const upgradeActiveHero = () => {
    const charId = hud.activeCharId;
    const curLv = Math.max(1, Math.min(10, save.characterLevels[charId] || 1));
    if (curLv >= 10) return;
    const cost = getCharacterUpgradeCost(curLv);
    if (save.coins < cost) {
      audioEngine.playHit();
      setToastMsg(`Koin kurang! Butuh ${cost} Koin untuk Upgrade Lv.${curLv + 1}.`);
      window.setTimeout(() => setToastMsg(null), 2600);
      return;
    }
    audioEngine.unlock();
    audioEngine.playPowerAura();
    const nextSave: PlayerSaveData = {
      ...save,
      coins: save.coins - cost,
      characterLevels: { ...save.characterLevels, [charId]: curLv + 1 },
    };
    onUpdateSave(nextSave);
    engineRef.current?.syncSaveData(nextSave);
    const nextDmg = Math.min(100, 28 + curLv * 8);
    setToastMsg(`${activeHeroDef.name} naik Lv.${curLv + 1}! Damage Pukul: ${nextDmg} DMG!`);
    window.setTimeout(() => setToastMsg(null), 2800);
  };

  const openShop = () => {
    audioEngine.unlock();
    audioEngine.playButtonClick();
    setArcadeOpen(false);
    setMissionOpen(false);
    setHeroOpen(false);
    setEmoteOpen(false);
    setShopOpen(true);
    engineRef.current?.notifyShopOpened();
  };

  const openArcade = () => {
    audioEngine.unlock();
    audioEngine.playButtonClick();
    setShopOpen(false);
    setMissionOpen(false);
    setHeroOpen(false);
    setEmoteOpen(false);
    setArcadeOpen(true);
  };

  const switchHeroLive = (charId: CharacterId) => {
    audioEngine.unlock();
    audioEngine.playPowerAura();
    const preferredSkin =
      SKINS.find((s) => s.characterId === charId && save.unlockedSkins.includes(s.id)) ||
      SKINS.find((s) => s.characterId === charId);
    const skinId = preferredSkin ? preferredSkin.id : `${charId}_default`;
    engineRef.current?.applyCharacterSkin(charId, skinId);
    onUpdateSave({
      ...save,
      selectedCharacterId: charId,
      selectedSkinId: skinId,
    });
    setHeroOpen(false);
  };

  const toRadarX = (x: number) => Math.max(3, Math.min(97, ((x + 320) / 740) * 100));
  const toRadarZ = (z: number) => Math.max(3, Math.min(97, ((z + 370) / 740) * 100));

  const activeHeroDef = CHARACTERS.find((c) => c.id === hud.activeCharId) || CHARACTERS[0];

  const vehicleButtons: Array<{ kind: WorldVehicleKind; label: string; icon: typeof Car }> = [
    { kind: 'foot', label: 'Kaki', icon: Footprints },
    { kind: 'car', label: 'Mobil', icon: Car },
    { kind: 'cross', label: 'Cross', icon: Bike },
    { kind: 'plane', label: 'Pesawat', icon: Plane },
  ];

  const isCutscene = hud.cutscenePhase !== 'done';

  return (
    <div className="relative h-full w-full overflow-hidden bg-sky-900 select-none">
      <div ref={containerRef} className="h-full w-full touch-none" />
      <button
        type="button"
        aria-label={gameVoiceEnabled ? 'Matikan dubbing game' : 'Nyalakan dubbing game'}
        onClick={() => {
          audioEngine.unlock();
          const nextEnabled = !gameVoiceEnabled;
          setGameVoiceEnabled(nextEnabled);
          if (nextEnabled) {
            const textToRead = hud.storyDialog?.text || hud.cutsceneCaption || (hud.isEndingMovie ? hud.endingMovieCaption : '') || `${hud.missionTitle}. ${hud.missionHint}`;
            lastSpokenTextRef.current = textToRead;
            speakGameText(textToRead);
          } else if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();
          }
        }}
        title={gameVoiceEnabled ? 'Dubbing aktif' : 'Dubbing nonaktif'}
        className="pointer-events-auto absolute left-[3.35rem] top-[3.35rem] z-40 flex h-6 w-6 items-center justify-center rounded-full border border-cyan-300/70 bg-slate-950/90 p-0 text-cyan-100 shadow-lg backdrop-blur-sm active:scale-95 sm:left-[3.65rem] sm:top-[3.65rem]"
      >
        <Volume2 className="h-3 w-3" />
      </button>

      {/* SMOOTH RED COMBAT FLASH VIGNETTE (Zero Strobe) */}
      <div
        className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-75"
        style={{
          opacity: Math.min(0.62, hud.combatRedFlash * 0.62),
          background:
            'radial-gradient(circle at center, rgba(220,38,38,0) 38%, rgba(220,38,38,0.42) 76%, rgba(185,28,28,0.85) 100%)',
        }}
      />

      {/* EVENT TOAST */}
      {toastMsg && (
        <div className="pointer-events-none absolute left-1/2 top-[4.6rem] z-30 max-w-[84%] -translate-x-1/2 rounded-xl border border-amber-400/60 bg-slate-950/92 px-3 py-1.5 text-center text-[11px] font-extrabold text-amber-200 shadow-2xl sm:text-xs lg:top-24">
          {toastMsg}
        </div>
      )}

      {/* OPENING MOVIE-STYLE STORE CUTSCENE & ASPHALT SLAM */}
      {isCutscene && (
        <div className="hud-safe-bottom pointer-events-auto absolute inset-x-0 bottom-1 z-30 flex flex-col items-center gap-1.5 px-3 sm:bottom-3 sm:gap-2">
          <div className="max-w-xl rounded-2xl border-2 border-amber-400/70 bg-slate-950/92 px-4 py-2 text-center shadow-2xl sm:py-2.5">
            <div className="mb-0.5 text-[10px] font-black uppercase tracking-wider text-sky-300">
              {hud.cutscenePhase === 'walk_buy'
                ? 'Adegan 1 • Depan Store Grove Street'
                : hud.cutscenePhase === 'eat_drink'
                  ? 'Adegan 2 • Burger & Minuman Soda'
                  : hud.cutscenePhase === 'spider_burger'
                    ? 'Adegan 3 • Laba-Laba di Dalam Burger!'
                    : hud.cutscenePhase === 'vomit_faint'
                      ? 'Adegan 4 • Reaksi Kuat & Pingsan!'
                      : hud.cutscenePhase === 'wake_up'
                        ? 'Adegan 5 • Fictor Geng Arie Berubah Spiderme!'
                        : hud.cutscenePhase === 'hero_drop'
                          ? 'Adegan 6 • Terjun Bebas Dari Atas Gedung!'
                          : 'Adegan 7 • Hantaman Retak Aspal Spiderme!'}
            </div>
            <p className="font-display text-xs font-black text-white sm:text-base">{hud.cutsceneCaption}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              audioEngine.playButtonClick();
              engineRef.current?.skipCutscene();
            }}
            className="flex items-center gap-1.5 rounded-xl border border-white/25 bg-amber-400 px-4 py-1.5 text-xs font-black text-slate-950 shadow-lg active:scale-95"
          >
            <SkipForward className="h-3.5 w-3.5" />
            <span>Lewati &amp; Langsung Main</span>
          </button>
        </div>
      )}

      {/* FINAL ENDING MOVIE OVERLAY (Tamat & Perayaan Kota Bersama Sari) */}
      {!isCutscene && hud.isEndingMovie && (
        <div className="hud-safe-bottom pointer-events-auto absolute inset-x-0 bottom-1 z-30 flex flex-col items-center gap-1.5 px-3 sm:bottom-3 sm:gap-2">
          <div className="max-w-xl rounded-2xl border-2 border-rose-400/75 bg-slate-950/92 px-4 py-2 text-center shadow-2xl sm:py-2.5">
            <div className="mb-0.5 text-[10px] font-black uppercase tracking-wider text-rose-300">
              Film Ending • Arie &amp; Sari Bersama Pahlawan Kota
            </div>
            <p className="font-display text-xs font-black text-white sm:text-base">{hud.endingMovieCaption}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              audioEngine.playButtonClick();
              engineRef.current?.skipEndingMovie();
            }}
            className="flex items-center gap-1.5 rounded-xl border border-white/25 bg-amber-400 px-4 py-1.5 text-xs font-black text-slate-950 shadow-lg active:scale-95"
          >
            <SkipForward className="h-3.5 w-3.5" />
            <span>Lewati Film Ending</span>
          </button>
        </div>
      )}

      {/* TOP BAR (GTA SA Radar Top-Left + Collision-Free Status, Mission, Vehicle & Hero Controls) */}
      {!isCutscene && !hud.isEndingMovie && (
        <>
          <div className="hud-safe-top hud-safe-x pointer-events-none absolute z-20 flex items-start justify-between gap-2">
            {/* TOP LEFT: GTA SA Square Radar + HP Bar + Compact Stats + Non-Overlapping Mission Card */}
            <div className="flex min-w-0 flex-1 items-start gap-1.5 sm:gap-2">
              <div className="flex shrink-0 flex-col gap-1">
                <div
                  className="relative h-14 w-14 cursor-crosshair overflow-hidden rounded-lg border-2 border-white/45 bg-emerald-950/95 shadow-lg sm:h-16 sm:w-16 lg:h-20 lg:w-20"
                  title="Ketuk peta untuk menandai lokasi"
                  onClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    setMapPin({
                      left: Math.max(3, Math.min(97, ((event.clientX - rect.left) / rect.width) * 100)),
                      top: Math.max(3, Math.min(97, ((event.clientY - rect.top) / rect.height) * 100)),
                    });
                    setToastMsg('Lokasi berhasil ditandai di peta. Ketuk tempat lain untuk memindahkan tanda.');
                    window.setTimeout(() => setToastMsg(null), 2400);
                  }}
                >
                  {/* Ocean + Pulau Mercusuar + Jembatan Pantai + Beach + Canal + Jembatan Kota + Wide Ring Roads */}
                  <div className="absolute inset-y-0 left-0 w-[23.8%] bg-sky-600/85" />
                  <div className="absolute left-[6.5%] top-[48%] h-[11%] w-[9%] rounded-full bg-emerald-600 ring-1 ring-amber-300/80" />
                  <div className="absolute left-[14.5%] top-[53%] h-[2.5%] w-[12%] bg-amber-400/95" />
                  <div className="absolute inset-y-0 left-[23.8%] w-[7.2%] bg-amber-300/80" />
                  <div className="absolute inset-y-0 left-[30.5%] w-[3.4%] bg-sky-600/85" />
                  <div className="absolute left-[29.5%] top-[40%] h-[2.5%] w-[5.5%] bg-slate-300/90" />
                  <div className="absolute left-[29.5%] top-[49.5%] h-[2.5%] w-[5.5%] bg-slate-300/90" />
                  <div className="absolute inset-y-0 left-[42.5%] w-[2.6%] bg-slate-700" />
                  <div className="absolute inset-y-0 left-[58.5%] w-[2%] bg-slate-700/80" />
                  <div className="absolute inset-x-0 top-[49.5%] h-[2.6%] bg-slate-700" />
                  <span className="absolute left-1/2 top-0.5 -translate-x-1/2 rounded bg-slate-950/85 px-1 text-[8px] font-black text-white">
                    N
                  </span>
                  {hud.radarMission && (
                    <div
                      className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full bg-yellow-300"
                      style={{ left: `${toRadarX(hud.radarMission.x)}%`, top: `${toRadarZ(hud.radarMission.z)}%` }}
                    />
                  )}
                  {hud.radarVehicles.map((v, i) => (
                    <div
                      key={i}
                      className={`absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-sm ${
                        v.kind === 'car' ? 'bg-sky-300' : v.kind === 'cross' ? 'bg-orange-400' : 'bg-yellow-300'
                      }`}
                      style={{ left: `${toRadarX(v.x)}%`, top: `${toRadarZ(v.z)}%` }}
                    />
                  ))}
                  {hud.radarAllies.map((a, i) => (
                    <div
                      key={`ally-${i}`}
                      className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400 ring-1 ring-white/80"
                      style={{ left: `${toRadarX(a.x)}%`, top: `${toRadarZ(a.z)}%` }}
                    />
                  ))}
                  {hud.radarEnemies.map((e, i) => (
                    <div
                      key={i}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ring-1 ring-black/60 ${
                        e.isBoss ? 'h-2.5 w-2.5 bg-orange-400' : 'h-1.5 w-1.5 bg-red-500'
                      }`}
                      style={{ left: `${toRadarX(e.x)}%`, top: `${toRadarZ(e.z)}%` }}
                    />
                  ))}
                  {hud.radarPeers.map((p, i) => (
                    <div
                      key={i}
                      className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fuchsia-400 ring-1 ring-white"
                      style={{ left: `${toRadarX(p.x)}%`, top: `${toRadarZ(p.z)}%` }}
                    />
                  ))}
                  {mapPin && (
                    <div
                      className="pointer-events-none absolute z-10 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-fuchsia-500 shadow-[0_0_10px_3px_rgba(217,70,239,0.8)]"
                      style={{ left: `${mapPin.left}%`, top: `${mapPin.top}%` }}
                    />
                  )}
                  {/* Player marker */}
                  <div
                    className="pointer-events-none absolute z-20 h-3 w-3 rounded-full bg-white ring-2 ring-amber-400"
                    style={{
                      left: `${toRadarX(hud.playerX)}%`,
                      top: `${toRadarZ(hud.playerZ)}%`,
                      transform: `translate(-50%, -50%) rotate(${-hud.playerYaw}rad)`,
                    }}
                  />
                </div>
                <div className="px-0.5 text-[7px] font-bold leading-none text-cyan-100/90 sm:text-[8px]">Ketuk = tandai</div>
                {/* GTA SA HP Bar directly under radar */}
                <div className="h-1.5 w-14 overflow-hidden rounded-full border border-white/35 bg-slate-950/90 sm:h-2 sm:w-16 lg:w-20">
                  <div
                    className="h-full bg-gradient-to-r from-red-500 via-emerald-500 to-lime-400 transition-all"
                    style={{ width: `${Math.max(0, Math.min(100, (hud.playerHp / hud.playerMaxHp) * 100))}%` }}
                  />
                </div>
              </div>

              {/* Left Column: Status Bar + Mission/Boss Card (Shrinks fluidly on narrow APK screens) */}
              <div className="flex min-w-0 max-w-[235px] flex-1 flex-col gap-1 sm:max-w-[265px] lg:max-w-[380px]">
                <div className="flex items-center gap-1.5 overflow-hidden rounded-lg border border-white/15 bg-slate-950/90 px-2 py-1 text-[10px] text-white lg:gap-2 lg:text-[11px]">
                  <img src="/pwa-192x192.png" alt="Spiderme" className="hidden h-4 w-4 shrink-0 rounded-sm object-cover lg:block" />
                  <span className="font-display shrink-0 font-black tracking-wide text-red-400">SPIDERME</span>
                  <span className="font-mono-num flex shrink-0 items-center gap-0.5 rounded bg-slate-800/90 px-1 py-0.5 font-black text-sky-200">
                    <Clock className="h-2.5 w-2.5 text-amber-300" />
                    {hud.clockTimeStr}
                    <span className="hidden text-[9px] text-slate-300 lg:inline">{hud.timePeriodLabel}</span>
                  </span>
                  <span className="font-display hidden truncate font-extrabold text-amber-300 lg:inline">
                    {hud.districtName}
                  </span>
                  <span className="font-mono-num hidden shrink-0 items-center gap-0.5 font-bold text-rose-300 sm:flex">
                    <Heart className="h-2.5 w-2.5 fill-rose-400 text-rose-400" />
                    {hud.playerHp}
                  </span>
                  <span className="font-mono-num hidden shrink-0 items-center gap-0.5 font-bold text-emerald-400 lg:flex">
                    <Gauge className="h-3 w-3" />
                    {hud.speedKmh}
                  </span>
                  <span className="font-mono-num flex shrink-0 items-center gap-0.5 font-bold text-amber-400">
                    <Coins className="h-3 w-3" />
                    {save.coins.toLocaleString('id-ID')}
                  </span>
                  {networkMode === 'online' && !isDeviceOffline && (
                    <span className="hidden shrink-0 items-center gap-0.5 font-bold text-sky-300 lg:flex">
                      <Users className="h-3 w-3" />
                      {hud.onlineCount}
                    </span>
                  )}
                </div>

                {hud.nearBoss && !hud.bossDefeated ? (
                  <div className="w-full rounded-lg border border-rose-400/70 bg-slate-950/92 px-2 py-1 shadow-xl">
                    <div className="flex items-center justify-between text-[10px] font-black text-rose-300">
                      <span className="flex items-center gap-1 truncate">
                        <Flame className="h-3 w-3 shrink-0 text-orange-400" />
                        MASTER NAGA
                      </span>
                      <span className="font-mono-num shrink-0">
                        {hud.lastHitInfo?.target === 'Master Naga Roblox' ? `-${hud.lastHitInfo.dmg} DMG • ` : ''}
                        {hud.bossHp}/{hud.bossMaxHp}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full bg-gradient-to-r from-red-600 to-amber-400 transition-all"
                        style={{ width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%` }}
                      />
                    </div>
                  </div>
                ) : hud.lastHitInfo && hud.lastHitInfo.hp > 0 ? (
                  <div className="w-full rounded-lg border border-orange-400/70 bg-slate-950/92 px-2 py-1 shadow-xl">
                    <div className="flex items-center justify-between text-[10px] font-black text-orange-200">
                      <span className="truncate">{hud.lastHitInfo.target}</span>
                      <span className="font-mono-num shrink-0 text-amber-300">
                        -{hud.lastHitInfo.dmg} DMG • {hud.lastHitInfo.hp}/{hud.lastHitInfo.maxHp}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full bg-gradient-to-r from-orange-500 to-yellow-400 transition-all"
                        style={{ width: `${Math.max(0, (hud.lastHitInfo.hp / hud.lastHitInfo.maxHp) * 100)}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-amber-400/40 bg-slate-950/88 px-2 py-1 text-left shadow-lg">
                    <p className="line-clamp-1 text-[10px] leading-tight text-slate-200 lg:line-clamp-2">
                      <span className="font-black text-amber-300">{hud.missionTitle}: </span>
                      {hud.missionHint}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* TOP RIGHT: Compact Utility Row + Vehicle & 9-Hero Switcher Row */}
            <div className="flex shrink-0 flex-col items-end gap-1">
              <div className="pointer-events-auto flex flex-nowrap items-center justify-end gap-1">
                <button
                  type="button"
                  onClick={openShop}
                  className="flex h-7 items-center gap-1 rounded-lg border border-pink-400/50 bg-pink-950/90 px-2 text-[10px] font-black text-pink-100 hover:bg-pink-900 lg:h-8 lg:px-2.5 lg:text-[11px]"
                >
                  <Shirt className="h-3 w-3 shrink-0 text-pink-300" />
                  <span>Baju</span>
                </button>
                <button
                  type="button"
                  onClick={openArcade}
                  className="flex h-7 items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-950/90 px-2 text-[10px] font-black text-emerald-100 hover:bg-emerald-900 lg:h-8 lg:px-2.5 lg:text-[11px]"
                >
                  <Sparkles className="h-3 w-3 shrink-0 text-emerald-300" />
                  <span className="hidden lg:inline">Arcade</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playButtonClick();
                    setEmoteOpen(false);
                    setHeroOpen(false);
                    setMissionOpen((v) => !v);
                  }}
                  className={`flex h-7 items-center gap-1 rounded-lg border px-2 text-[10px] font-black lg:h-8 lg:px-2.5 lg:text-[11px] ${
                    missionOpen
                      ? 'border-amber-300 bg-amber-400 text-slate-950'
                      : 'border-amber-400/50 bg-slate-950/90 text-amber-200'
                  }`}
                >
                  <Target className="h-3 w-3 shrink-0" />
                  <span>Misi</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.unlock();
                    audioEngine.playButtonClick();
                    setMissionOpen(false);
                    setHeroOpen(false);
                    setEmoteOpen((o) => !o);
                  }}
                  className={`flex h-7 items-center gap-1 rounded-lg border px-2 text-[10px] font-black lg:h-8 lg:px-2.5 lg:text-[11px] ${
                    emoteOpen
                      ? 'border-amber-300 bg-amber-400 text-slate-950'
                      : 'border-white/20 bg-slate-950/90 text-amber-300'
                  }`}
                >
                  <Smile className="h-3 w-3 shrink-0" />
                  <span className="hidden lg:inline">Emoji</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playButtonClick();
                    onToggleNetworkMode();
                  }}
                  title={isDeviceOffline ? 'Perangkat Offline' : networkMode === 'online' ? 'Mode Online' : 'Mode Offline'}
                  className={`flex h-7 items-center gap-1 rounded-lg border px-2 text-[10px] font-black uppercase lg:h-8 ${
                    networkMode === 'online' && !isDeviceOffline
                      ? worldConnected
                        ? 'border-emerald-400/60 bg-emerald-500/25 text-emerald-200'
                        : 'border-amber-400/60 bg-amber-500/25 text-amber-200'
                      : 'border-amber-400/40 bg-slate-900/90 text-amber-200'
                  }`}
                >
                  {networkMode === 'online' && !isDeviceOffline ? (
                    <Wifi className="h-3 w-3 shrink-0" />
                  ) : (
                    <WifiOff className="h-3 w-3 shrink-0" />
                  )}
                  <span className="hidden lg:inline">
                    {networkMode === 'online' && !isDeviceOffline ? 'Online' : 'Offline'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playButtonClick();
                    setMissionOpen(false);
                    setHeroOpen(false);
                    setEmoteOpen(false);
                    setTeleportOpen((v) => !v);
                  }}
                  className={`flex h-7 items-center gap-1 rounded-lg border px-2 text-[10px] font-black lg:h-8 lg:px-2.5 lg:text-[11px] ${
                    teleportOpen
                      ? 'border-amber-300 bg-amber-400 text-slate-950'
                      : 'border-sky-400/50 bg-slate-950/90 text-sky-200'
                  }`}
                >
                  <MapPin className="h-3 w-3 shrink-0" />
                  <span>Kota</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playButtonClick();
                    onOpenSettings();
                  }}
                  className="flex h-7 items-center gap-1 rounded-lg border border-white/20 bg-slate-950/90 px-2 text-[10px] font-black text-white hover:bg-slate-800 lg:h-8 lg:px-2.5 lg:text-[11px]"
                >
                  <Settings className="h-3 w-3 shrink-0" />
                  <span className="hidden lg:inline">Setelan</span>
                </button>
              </div>

              {/* TELEPORT 4 KOTA MODAL / DROPDOWN */}
              {teleportOpen && (
                <div className="pointer-events-auto absolute right-2 top-[4.5rem] z-40 w-56 rounded-2xl border border-sky-400/65 bg-slate-950/95 p-2.5 shadow-2xl">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-black text-sky-300">Pilih Teleport 4 Kota</span>
                    <button type="button" onClick={() => setTeleportOpen(false)} className="text-slate-400 hover:text-white">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {[
                      { id: 'grove' as const, label: 'Kota 1: Grove Street & Store', desc: 'Arie & Sari' },
                      { id: 'la' as const, label: 'Kota 2: Los Angeles Angel', desc: 'Skyscraper Center' },
                      { id: 'miami' as const, label: 'Kota 3: City Miami Beach', desc: 'Pantai & Runway' },
                      { id: 'spongebob' as const, label: 'Kota 4: Spongebob Bikini', desc: 'Dunia Bawah Laut' },
                    ].map((ct) => (
                      <button
                        key={ct.id}
                        type="button"
                        onClick={() => {
                          engineRef.current?.teleportCity(ct.id);
                          setTeleportOpen(false);
                        }}
                        className="flex flex-col items-start rounded-xl border border-white/10 bg-slate-900 px-2.5 py-1.5 text-left transition hover:border-amber-400 active:scale-95"
                      >
                        <span className="text-[11px] font-black text-amber-200">{ct.label}</span>
                        <span className="text-[9px] font-semibold text-slate-400">{ct.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Vehicle & Quick Hero Selector Row */}
              <div className="pointer-events-auto flex flex-nowrap items-center justify-end gap-1">
                {vehicleButtons.map((btn) => {
                  const Icon = btn.icon;
                  const active = hud.vehicle === btn.kind;
                  return (
                    <button
                      key={btn.kind}
                      type="button"
                      onClick={() => {
                        audioEngine.unlock();
                        audioEngine.playButtonClick();
                        engineRef.current?.setVehicle(btn.kind);
                      }}
                      className={`flex h-7 items-center gap-1 rounded-lg border px-1.5 text-[10px] font-black transition lg:px-2 lg:text-[11px] ${
                        active
                          ? 'border-amber-300 bg-amber-400 text-slate-950'
                          : 'border-white/20 bg-slate-950/90 text-slate-100 hover:bg-slate-900'
                      }`}
                    >
                      <Icon className="h-3 w-3 shrink-0" />
                      <span className="hidden lg:inline">{btn.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playButtonClick();
                    setMissionOpen(false);
                    setEmoteOpen(false);
                    setHeroOpen((v) => !v);
                  }}
                  className={`flex h-7 items-center gap-1 rounded-lg border px-2 text-[10px] font-black transition lg:text-[11px] ${
                    heroOpen
                      ? 'border-amber-300 bg-amber-400 text-slate-950'
                      : 'border-rose-400/65 bg-gradient-to-r from-red-600/90 to-blue-600/90 text-white'
                  }`}
                >
                  <Sparkles className="h-3 w-3 shrink-0" />
                  <span className="max-w-[74px] truncate sm:max-w-[96px] lg:max-w-[116px]">{activeHeroDef.name}</span>
                </button>
              </div>
            </div>
          </div>

          {/* 29-HERO PLAYABLE SWITCHER PANEL + HERO DAMAGE UPGRADE (Scroll-safe on short APK screens) */}
          {heroOpen && (
            <div className="pointer-events-auto absolute right-2 top-[4.5rem] z-30 max-h-[calc(100%-5.25rem)] w-[min(25rem,calc(100%-1rem))] overflow-y-auto rounded-2xl border border-sky-400/50 bg-slate-950/95 p-2.5 shadow-2xl sm:right-3 lg:top-20">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-black text-sky-300">Pilih {CHARACTERS.length} Hero &amp; Upgrade Damage</h3>
                  <p className="text-[10px] font-bold text-amber-300">
                    {activeHeroDef.name} • Lv.{save.characterLevels[hud.activeCharId] || 1}/10 • DMG {hud.heroPower} (Maks 100)
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setAddHeroOpen(true)} className="rounded-lg border border-sky-400/60 bg-sky-500/15 px-2 py-1 text-[9px] font-black text-sky-200">+ ADD HERO</button>
                  <button type="button" onClick={() => setHeroOpen(false)} className="text-slate-400 hover:text-white">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              {(() => {
                const curLv = Math.max(1, Math.min(10, save.characterLevels[hud.activeCharId] || 1));
                const cost = getCharacterUpgradeCost(curLv);
                const maxed = curLv >= 10;
                return (
                  <button
                    type="button"
                    disabled={maxed || save.coins < cost}
                    onClick={upgradeActiveHero}
                    className="mb-2 flex w-full items-center justify-between rounded-xl border border-amber-400/50 bg-gradient-to-r from-amber-500/20 to-rose-500/20 px-2.5 py-1.5 text-[10px] font-black text-amber-200 transition hover:bg-amber-500/30 disabled:opacity-55"
                  >
                    <span>
                      {maxed
                        ? 'MAX UPGRADE • Damage Dasar 100 DMG!'
                        : `Upgrade ${activeHeroDef.name} -> Lv.${curLv + 1} (+8 DMG)`}
                    </span>
                    <span className="font-mono-num rounded-md bg-amber-400 px-2 py-0.5 text-slate-950">
                      {maxed ? 'MAX' : `${cost} Koin`}
                    </span>
                  </button>
                );
              })()}
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                {CHARACTERS.map((char) => {
                  const active = hud.activeCharId === char.id;
                  const sk = HERO_SKILLS[char.id];
                  const fl = HERO_FLIGHT_SKILLS[char.id];
                  return (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => switchHeroLive(char.id)}
                      className={`flex flex-col items-start rounded-lg border px-2 py-1.5 text-left transition active:scale-95 ${
                        active
                          ? 'border-amber-300 bg-amber-400/20 text-amber-200'
                          : 'border-white/10 bg-slate-900 text-slate-200 hover:border-sky-400/60'
                      }`}
                    >
                      <div className="flex w-full items-center gap-1">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm border border-white/30"
                          style={{ backgroundColor: char.primaryHex }}
                        />
                        <span className="truncate text-[10px] font-black">{char.name}</span>
                      </div>
                      <span className="mt-0.5 line-clamp-1 text-[8px] font-bold" style={{ color: sk.colorHex }}>
                        ⚡ {sk.shortLabel}
                      </span>
                      <span className="line-clamp-1 text-[8px] font-semibold" style={{ color: fl.colorHex }}>
                        ✦ {fl.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* MISSION & TUTORIAL PANEL (Scroll-safe on short APK screens) */}
          {missionOpen && (
            <div className="pointer-events-auto absolute right-2 top-[4.5rem] z-30 max-h-[calc(100%-5.25rem)] w-[min(19rem,calc(100%-1rem))] overflow-y-auto rounded-2xl border border-amber-400/50 bg-slate-950/95 p-3 shadow-2xl sm:right-3 lg:top-20">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-black text-amber-300">Daftar 6 Misi Penuh</h3>
                <button type="button" onClick={() => setMissionOpen(false)} className="text-slate-400 hover:text-white">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-col gap-1.5 text-[11px]">
                {[
                  { step: 0, label: 'Kunjungi Toko Baju & coba skin', reward: '+150' },
                  { step: 1, label: `Latihan Dojo (${Math.min(hud.trainingHits, 3)}/3 Pukul/Jaring)`, reward: '+Power' },
                  { step: 2, label: `Kalahkan Geng Ninja (${Math.min(hud.ninjasDefeated, hud.ninjasTarget)}/${hud.ninjasTarget})`, reward: '+250' },
                  { step: 3, label: 'Main Slot Mahjong Naga (Efek Pecah)', reward: '+200' },
                  { step: 4, label: 'Komandan Ninja & Lampu/Terbang', reward: '+400' },
                  { step: 5, label: 'Kalahkan Bos Master Naga (1200 HP)', reward: '+1000' },
                ].map((m) => {
                  const done = hud.missionStep > m.step || (m.step === 5 && hud.bossDefeated);
                  return (
                    <div
                      key={m.step}
                      className={`flex items-center justify-between rounded-lg border px-2 py-1.5 ${
                        done
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                          : hud.missionStep === m.step
                            ? 'border-amber-400/50 bg-amber-500/10 text-amber-100'
                            : 'border-white/10 bg-slate-900 text-slate-200'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${done ? 'text-emerald-400' : 'text-slate-600'}`} />
                        <span>{m.label}</span>
                      </span>
                      <span className="text-[9px] font-black text-amber-300">{m.reward}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMissionOpen(false);
                    engineRef.current?.replayCutscene();
                  }}
                  className="flex items-center justify-center gap-1 rounded-lg bg-sky-500/25 px-2 py-1.5 text-[10px] font-black text-sky-200 hover:bg-sky-500/35"
                >
                  <RotateCcw className="h-3 w-3 shrink-0" />
                  <span>Intro</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMissionOpen(false);
                    engineRef.current?.respawnDragonBoss();
                  }}
                  className="flex items-center justify-center gap-1 rounded-lg bg-rose-500/25 px-2 py-1.5 text-[10px] font-black text-rose-200 hover:bg-rose-500/35"
                >
                  <Flame className="h-3 w-3 shrink-0" />
                  <span>Naga</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMissionOpen(false);
                    engineRef.current?.replayEndingMovie();
                  }}
                  className="flex items-center justify-center gap-1 rounded-lg bg-amber-500/25 px-2 py-1.5 text-[10px] font-black text-amber-200 hover:bg-amber-500/35"
                >
                  <Sparkles className="h-3 w-3 shrink-0" />
                  <span>Ending</span>
                </button>
              </div>
            </div>
          )}

          {/* STORY DIALOG BANNER (Istri Arie & Tim Hero, Non-Blocking) */}
          {hud.storyDialog && !heroOpen && !missionOpen && !emoteOpen && (
            <div className="pointer-events-auto absolute left-1/2 top-[4.4rem] z-25 w-[min(27rem,calc(100%-1rem))] -translate-x-1/2 rounded-2xl border border-rose-400/60 bg-slate-950/92 px-3 py-2 shadow-2xl lg:top-[5.35rem]">
              <div className="flex items-start gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-rose-300/60 bg-gradient-to-br from-rose-500 to-amber-500 text-xs font-black text-white">
                  {hud.storyDialog.portraitLabel}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] font-black text-rose-300">
                      {hud.storyDialog.speaker}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playButtonClick();
                        engineRef.current?.dismissStoryDialog();
                      }}
                      className="shrink-0 rounded-lg bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 active:scale-95"
                    >
                      Lanjut
                    </button>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-100">{hud.storyDialog.text}</p>
                </div>
              </div>
            </div>
          )}

          {/* EMOJI PICKER */}
          {emoteOpen && (
            <div className="pointer-events-auto absolute left-1/2 top-[4.5rem] z-30 flex max-h-[calc(100%-5.25rem)] w-max max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 overflow-y-auto rounded-2xl border border-amber-400/50 bg-slate-950/95 p-2 shadow-2xl lg:top-20">
              {WORLD_EMOTES.map((em) => (
                <button
                  key={em.id}
                  type="button"
                  onClick={() => {
                    engineRef.current?.triggerEmote(em.emoji, Boolean(em.isDance));
                    setEmoteOpen(false);
                  }}
                  className="flex flex-col items-center rounded-xl border border-white/10 bg-slate-900 px-2.5 py-1.5 transition hover:border-amber-400 active:scale-95"
                >
                  <span className="text-xl leading-none">{em.emoji}</span>
                  <span className="mt-0.5 text-[9px] font-bold text-slate-300">{em.label}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setEmoteOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* CONTEXTUAL PROMPTS: VEHICLE / BUILDING (Above controls, never overlapping D-pad or 4x2 grid) */}
          <div className="pointer-events-none absolute bottom-[6.6rem] left-1/2 z-20 flex max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 sm:bottom-[6.85rem]">
            {hud.vehicle === 'foot' && hud.nearbyVehicle && (
              <button
                type="button"
                onClick={() => engineRef.current?.enterOrExitNearbyVehicle()}
                className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-amber-400 bg-slate-950/90 px-3.5 py-1.5 text-[11px] font-extrabold text-amber-300 shadow-xl sm:text-xs"
              >
                {hud.nearbyVehicle === 'car' ? (
                  <Car className="h-3.5 w-3.5" />
                ) : hud.nearbyVehicle === 'cross' ? (
                  <Bike className="h-3.5 w-3.5" />
                ) : (
                  <Plane className="h-3.5 w-3.5" />
                )}
                <span>
                  Naik {hud.nearbyVehicle === 'car' ? 'Mobil' : hud.nearbyVehicle === 'cross' ? 'Cross' : 'Pesawat'} (E)
                </span>
              </button>
            )}
            {hud.nearBuilding === 'shop' && (
              <button
                type="button"
                onClick={openShop}
                className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-pink-400 bg-pink-950/95 px-3.5 py-1.5 text-[11px] font-black text-pink-100 shadow-xl sm:text-xs"
              >
                <Shirt className="h-3.5 w-3.5 text-amber-300" />
                <span>Buka Toko Baju &amp; Skin</span>
              </button>
            )}
            {hud.nearBuilding === 'arcade' && (
              <button
                type="button"
                onClick={openArcade}
                className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-emerald-400 bg-emerald-950/95 px-3.5 py-1.5 text-[11px] font-black text-emerald-100 shadow-xl sm:text-xs"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span>Main Arcade Mahjong</span>
              </button>
            )}
            {hud.nearBuilding === 'dojo' && (
              <button
                type="button"
                onClick={() => engineRef.current?.triggerWebAttack()}
                className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-orange-400 bg-orange-950/95 px-3.5 py-1.5 text-[11px] font-black text-orange-100 shadow-xl sm:text-xs"
              >
                <Dumbbell className="h-3.5 w-3.5 text-amber-300" />
                <span>Latih Tembak Dummy!</span>
              </button>
            )}
          </div>

          {/* BOTTOM CONTROLS (Safe-area padded so notches/gesture bars never clip) */}
          <div className="hud-safe-bottom pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between sm:px-4">
            {hud.vehicle === 'foot' ? (
              <div
                role="group"
                aria-label="Kontrol analog gerak"
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  updateMobileStick(event);
                }}
                onPointerMove={(event) => {
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) updateMobileStick(event);
                }}
                onPointerUp={(event) => {
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
                  resetMobileStick();
                }}
                onPointerCancel={resetMobileStick}
                onLostPointerCapture={resetMobileStick}
                className="pointer-events-auto relative flex h-28 w-28 touch-none select-none items-center justify-center rounded-full border-2 border-white/30 bg-slate-950/55 shadow-[0_0_24px_rgba(14,165,233,0.22)] backdrop-blur-sm"
              >
                <span className="pointer-events-none absolute inset-3 rounded-full border border-white/15" />
                <span className="pointer-events-none absolute left-1/2 top-1/2 h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full border border-sky-200/70 bg-sky-500/25 shadow-lg" />
                <span
                  className="pointer-events-none absolute left-1/2 top-1/2 h-4 w-4 rounded-full border-2 border-white bg-white shadow-[0_0_14px_rgba(255,255,255,0.95)]"
                  style={{ transform: `translate(calc(-50% + ${stickPosition.x * 34}px), calc(-50% + ${stickPosition.y * 34}px))` }}
                />
              </div>
            ) : (
              <div className="pointer-events-auto flex gap-2">
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.setVirtualInput({ steer: -1 })}
                  onPointerUp={() => engineRef.current?.setVirtualInput({ steer: 0 })}
                  onPointerLeave={() => engineRef.current?.setVirtualInput({ steer: 0 })}
                  onPointerCancel={() => engineRef.current?.setVirtualInput({ steer: 0 })}
                  className="flex h-13 w-13 items-center justify-center rounded-2xl border border-white/25 bg-slate-950/75 text-white active:bg-sky-500/40"
                >
                  <ArrowLeft className="h-6 w-6" />
                </button>
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.setVirtualInput({ steer: 1 })}
                  onPointerUp={() => engineRef.current?.setVirtualInput({ steer: 0 })}
                  onPointerLeave={() => engineRef.current?.setVirtualInput({ steer: 0 })}
                  onPointerCancel={() => engineRef.current?.setVirtualInput({ steer: 0 })}
                  className="flex h-13 w-13 items-center justify-center rounded-2xl border border-white/25 bg-slate-950/75 text-white active:bg-sky-500/40"
                >
                  <ArrowRight className="h-6 w-6" />
                </button>
              </div>
            )}

            {hud.vehicle === 'foot' ? (
              <div className="pointer-events-auto grid grid-cols-4 gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerEmote('💃', true)}
                  className="flex h-11 w-11 flex-col items-center justify-center rounded-2xl border border-pink-400/55 bg-pink-500/25 text-white active:scale-95 sm:h-12 sm:w-13"
                >
                  <span className="text-sm leading-none">💃</span>
                  <span className="text-[9px] font-extrabold">Joget</span>
                </button>
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.triggerSkyWebSwing()}
                  className={`flex h-11 w-11 flex-col items-center justify-center rounded-2xl border px-0.5 text-white shadow-lg active:scale-95 sm:h-12 sm:w-13 ${
                    hud.isSkySwinging ? 'bg-slate-900/95' : 'bg-slate-950/85'
                  }`}
                  style={{
                    borderColor: hud.isSkySwinging ? '#FFFFFF' : hud.activeFlightColor,
                    boxShadow: hud.isSkySwinging ? `0 0 14px ${hud.activeFlightColor}` : undefined,
                  }}
                >
                  <Wind className="h-4 w-4 shrink-0" style={{ color: hud.activeFlightColor }} />
                  <span className="max-w-full truncate text-[8px] font-black uppercase">
                    {hud.activeFlightShortLabel}
                  </span>
                </button>
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.triggerLampZip()}
                  className={`flex h-11 w-11 flex-col items-center justify-center rounded-2xl border text-white shadow-lg active:scale-95 sm:h-12 sm:w-13 ${
                    hud.isLampZipping || hud.isPerchedOnLamp
                      ? 'border-yellow-200 bg-amber-500/85 text-slate-950'
                      : hud.hasNearLamp
                        ? 'border-amber-300/80 bg-amber-900/75'
                        : 'border-slate-500/60 bg-slate-900/75 text-slate-300'
                  }`}
                >
                  <Lightbulb
                    className={`h-4 w-4 ${
                      hud.isLampZipping || hud.isPerchedOnLamp ? 'text-slate-950' : 'text-amber-300'
                    }`}
                  />
                  <span className="text-[9px] font-black uppercase">
                    {hud.isPerchedOnLamp ? 'Turun' : 'Lampu'}
                  </span>
                </button>
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.triggerJumpOrHorn()}
                  className="flex h-11 w-11 flex-col items-center justify-center rounded-2xl border border-sky-400/55 bg-sky-500/25 text-white active:scale-95 sm:h-12 sm:w-13"
                >
                  <ArrowUp className="h-4 w-4 text-sky-300" />
                  <span className="text-[9px] font-extrabold uppercase">Lompat</span>
                </button>

                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.setVirtualInput({ sprint: 1 })}
                  onPointerUp={() => engineRef.current?.setVirtualInput({ sprint: 0 })}
                  onPointerLeave={() => engineRef.current?.setVirtualInput({ sprint: 0 })}
                  onPointerCancel={() => engineRef.current?.setVirtualInput({ sprint: 0 })}
                  className="flex h-11 w-11 flex-col items-center justify-center rounded-2xl border border-emerald-400/65 bg-emerald-500/25 text-white active:scale-95 sm:h-12 sm:w-13"
                  aria-label="Tahan untuk berlari cepat"
                >
                  <Zap className="h-4 w-4 text-emerald-300" />
                  <span className="text-[9px] font-black uppercase">Lari</span>
                </button>

                {/* ROW 2: Hero Signature SKIL (2 cols) + Pukul + Jaring */}
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.triggerHeroSkill()}
                  disabled={hud.skillCooldown > 0}
                  className={`relative col-span-2 flex h-12 flex-col items-center justify-center overflow-hidden rounded-2xl border px-2 text-white shadow-xl transition active:scale-95 sm:h-13 ${
                    hud.skillCooldown > 0 ? 'border-slate-600 bg-slate-950/90 opacity-80' : 'bg-slate-950/90'
                  }`}
                  style={{
                    borderColor: hud.skillCooldown > 0 ? undefined : hud.activeSkillColor,
                    boxShadow: hud.skillCooldown > 0 ? undefined : `0 0 14px ${hud.activeSkillColor}55`,
                  }}
                >
                  {hud.skillCooldown > 0 && (
                    <div
                      className="absolute inset-y-0 left-0 bg-white/15 transition-all"
                      style={{
                        width: `${Math.max(0, Math.min(100, (1 - hud.skillCooldown / Math.max(0.1, hud.skillMaxCooldown)) * 100))}%`,
                      }}
                    />
                  )}
                  <div className="relative z-10 flex items-center gap-1">
                    <Zap className="h-4 w-4 shrink-0" style={{ color: hud.activeSkillColor }} />
                    <span className="truncate text-[10px] font-black uppercase">
                      {hud.skillCooldown > 0 ? `${hud.skillCooldown}s` : hud.activeSkillShortLabel}
                    </span>
                  </div>
                  <span className="relative z-10 max-w-full truncate text-[8px] font-bold text-slate-300">
                    {hud.skillCooldown > 0 ? 'Isi Skil...' : 'SKIL (Q)'}
                  </span>
                </button>
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.triggerMeleeCombo()}
                  className="flex h-12 w-11 flex-col items-center justify-center rounded-2xl border border-orange-400/75 bg-gradient-to-br from-orange-600/85 to-red-700/85 text-white shadow-lg active:scale-95 sm:h-13 sm:w-13"
                >
                  <Swords className="h-4 w-4 text-amber-200" />
                  <span className="text-[9px] font-black uppercase">Pukul</span>
                </button>
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.triggerWebAttack()}
                  className="flex h-12 w-11 flex-col items-center justify-center rounded-2xl border border-rose-400/70 bg-gradient-to-br from-red-600/80 to-blue-600/80 text-white shadow-lg active:scale-95 sm:h-13 sm:w-13"
                >
                  <Crosshair className="h-4 w-4 text-white" />
                  <span className="text-[9px] font-black uppercase">Jaring</span>
                </button>
                <div className="col-span-4 grid grid-cols-4 gap-1.5">
                  {([1, 2, 3] as const).map((skill) => (
                    <button key={skill} type="button" disabled={hud.skillCooldown > 0} onPointerDown={() => engineRef.current?.triggerHeroCombatSkill(skill)} className="flex h-10 flex-col items-center justify-center rounded-xl border border-cyan-400/50 bg-slate-950/90 text-[10px] font-black text-cyan-100 shadow-lg active:scale-95 disabled:opacity-40">
                      <span>SKILL {skill}</span><span className="text-[8px] font-semibold text-slate-400">SWORD</span>
                    </button>
                  ))}
                  <button type="button" disabled={hud.skillCooldown > 0} onPointerDown={() => engineRef.current?.triggerHeroCombatSkill('ultimate')} className="flex h-10 flex-col items-center justify-center rounded-xl border border-amber-300/70 bg-gradient-to-br from-amber-500/30 to-red-600/30 text-[10px] font-black text-amber-100 shadow-lg active:scale-95 disabled:opacity-40">
                    <span>ULTIMATE</span><span className="text-[8px] font-semibold text-amber-200/70">SPECIAL</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="pointer-events-auto flex items-end gap-2">
                {hud.vehicle === 'plane' && (
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      onPointerDown={() => engineRef.current?.setVirtualInput({ pitchCmd: 1 })}
                      onPointerUp={() => engineRef.current?.setVirtualInput({ pitchCmd: 0 })}
                      onPointerLeave={() => engineRef.current?.setVirtualInput({ pitchCmd: 0 })}
                      onPointerCancel={() => engineRef.current?.setVirtualInput({ pitchCmd: 0 })}
                      className="flex h-10 w-14 items-center justify-center rounded-xl border border-sky-400/50 bg-sky-500/25 text-[10px] font-black text-sky-200"
                    >
                      NAIK
                    </button>
                    <button
                      type="button"
                      onPointerDown={() => engineRef.current?.setVirtualInput({ pitchCmd: -1 })}
                      onPointerUp={() => engineRef.current?.setVirtualInput({ pitchCmd: 0 })}
                      onPointerLeave={() => engineRef.current?.setVirtualInput({ pitchCmd: 0 })}
                      onPointerCancel={() => engineRef.current?.setVirtualInput({ pitchCmd: 0 })}
                      className="flex h-10 w-14 items-center justify-center rounded-xl border border-indigo-400/50 bg-indigo-500/25 text-[10px] font-black text-indigo-200"
                    >
                      TURUN
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => engineRef.current?.setVehicle('foot')}
                  className="flex h-11 items-center justify-center rounded-xl border border-slate-400/40 bg-slate-900/85 px-2.5 text-[10px] font-extrabold text-slate-200"
                >
                  Keluar
                </button>
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.triggerJumpOrHorn()}
                  className="flex h-11 w-12 items-center justify-center rounded-xl border border-sky-400/50 bg-sky-500/25 text-white"
                >
                  {hud.vehicle === 'car' ? <Volume2 className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onPointerDown={() => {
                    audioEngine.unlock();
                    engineRef.current?.setVirtualInput({ throttle: -1 });
                  }}
                  onPointerUp={() => engineRef.current?.setVirtualInput({ throttle: 0 })}
                  onPointerLeave={() => engineRef.current?.setVirtualInput({ throttle: 0 })}
                  onPointerCancel={() => engineRef.current?.setVirtualInput({ throttle: 0 })}
                  className="flex h-12 w-13 items-center justify-center rounded-2xl border border-rose-400/50 bg-rose-500/25 text-[10px] font-black uppercase text-rose-100"
                >
                  Rem
                </button>
                <button
                  type="button"
                  onPointerDown={() => {
                    audioEngine.unlock();
                    engineRef.current?.setVirtualInput({ throttle: 1 });
                  }}
                  onPointerUp={() => engineRef.current?.setVirtualInput({ throttle: 0 })}
                  onPointerLeave={() => engineRef.current?.setVirtualInput({ throttle: 0 })}
                  onPointerCancel={() => engineRef.current?.setVirtualInput({ throttle: 0 })}
                  className="flex h-14 w-16 flex-col items-center justify-center rounded-2xl border border-amber-400/60 bg-amber-400/35 text-amber-100 active:scale-95"
                >
                  <Gauge className="h-4 w-4 text-amber-300" />
                  <span className="text-[11px] font-black">GAS</span>
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* MODALS: TOKO BAJU & ARCADE MAHJONG */}
      {shopOpen && (
        <ClothingShopModal
          save={save}
          onUpdateSave={onUpdateSave}
          onEquipSkinLive={(charId, skinId) => engineRef.current?.applyCharacterSkin(charId, skinId)}
          onClose={() => setShopOpen(false)}
        />
      )}

      {arcadeOpen && (
        <ArcadeHallModal
          save={save}
          onUpdateSave={onUpdateSave}
          onArcadePlayed={() => engineRef.current?.notifyArcadePlayed()}
          onClose={() => setArcadeOpen(false)}
        />
      )}
      {addHeroOpen && (
        <HeroWorkshopModal
          onClose={() => setAddHeroOpen(false)}
          onEquip={(hero: CustomHeroAsset) => {
            void engineRef.current?.loadCustomHeroModel(hero.model, hero.name);
          }}
        />
      )}
    </div>
  );
}
