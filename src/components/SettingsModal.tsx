import { useEffect, useState } from 'react';
import {
  Download,
  FileText,
  Gamepad2,
  Maximize2,
  Music,
  ShieldCheck,
  Sliders,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { audioEngine } from '../game/audio';
import { toggleLandscapeFullscreen } from '../game/orientation';
import type {
  DayNightMode,
  GameSettings,
  GraphicsQuality,
  WeatherMode,
} from '../game/types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface SettingsModalProps {
  settings: GameSettings;
  screenshots: string[];
  onChangeSettings: (next: GameSettings) => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  screenshots,
  onChangeSettings,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<'graphics' | 'audio' | 'android'>('graphics');
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installMsg, setInstallMsg] = useState('');

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const update = (patch: Partial<GameSettings>) => {
    const next = { ...settings, ...patch };
    audioEngine.configure({
      musicVolume: next.musicVolume,
      sfxVolume: next.sfxVolume,
      musicMuted: next.musicMuted,
      sfxMuted: next.sfxMuted,
    });
    onChangeSettings(next);
  };

  const triggerPwaInstall = async () => {
    if (!installPrompt) {
      setInstallMsg('Gunakan menu browser "Add to Home Screen / Install App" jika prompt otomatis belum muncul.');
      return;
    }
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    setInstallMsg(res.outcome === 'accepted' ? 'Spiderme Open World 3D sedang dipasang ke perangkat Anda!' : 'Pemasangan dibatalkan.');
    setInstallPrompt(null);
  };

  return (
    <div className="hud-safe-modal fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88">
      <div className="flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-4 py-2.5 sm:px-5 sm:py-3">
          <div>
            <h2 className="font-display text-base font-extrabold sm:text-xl">Setelan Spiderme Open World 3D</h2>
            <p className="text-[11px] text-slate-400">Kualitas Grafik (Sedang / HD / HDR), Audio &amp; Instalasi APK/PWA</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex shrink-0 gap-2 overflow-x-auto border-b border-slate-800 px-4 py-2 text-xs font-bold sm:px-5">
          {[
            { id: 'graphics', label: 'Grafis (Sedang / HD / HDR)' },
            { id: 'audio', label: 'Audio & Kontrol' },
            { id: 'android', label: 'PWA & APK Android' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`min-h-[34px] whitespace-nowrap rounded-xl px-3.5 py-1.5 ${
                tab === t.id ? 'bg-sky-400 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 text-xs sm:p-5">
          {tab === 'audio' && (
            <div className="space-y-4">
              {/* Music Volume */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 font-display text-sm font-bold text-white">
                    <Music className="h-4 w-4 text-sky-400" />
                    Musik Layar Loading (Mati otomatis saat main)
                  </span>
                  <button
                    type="button"
                    onClick={() => update({ musicMuted: !settings.musicMuted })}
                    className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-bold ${
                      settings.musicMuted ? 'bg-rose-500/20 text-rose-300' : 'bg-sky-400/20 text-sky-300'
                    }`}
                  >
                    {settings.musicMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    <span>{settings.musicMuted ? 'Bisu (Mute)' : `${Math.round(settings.musicVolume * 100)}%`}</span>
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.musicVolume}
                  onChange={(e) => update({ musicVolume: Number(e.target.value), musicMuted: false })}
                  className="mt-3 w-full accent-sky-400"
                />
              </div>

              {/* SFX Volume */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 font-display text-sm font-bold text-white">
                    <Volume2 className="h-4 w-4 text-amber-400" />
                    Efek Suara Game (Jatuh Retak Aspal, Jaring, Tempur, Kendaraan)
                  </span>
                  <button
                    type="button"
                    onClick={() => update({ sfxMuted: !settings.sfxMuted })}
                    className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-bold ${
                      settings.sfxMuted ? 'bg-rose-500/20 text-rose-300' : 'bg-amber-400/20 text-amber-300'
                    }`}
                  >
                    {settings.sfxMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    <span>{settings.sfxMuted ? 'Bisu (Mute)' : `${Math.round(settings.sfxVolume * 100)}%`}</span>
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(e) => update({ sfxVolume: Number(e.target.value), sfxMuted: false })}
                  className="mt-3 w-full accent-amber-400"
                />
              </div>

              {/* Controls & Toggles */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => update({ vibration: !settings.vibration })}
                  className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-950/70 p-4"
                >
                  <span className="flex items-center gap-2 font-bold text-white">
                    <Smartphone className="h-4 w-4 text-emerald-400" />
                    Getaran Haptik (Vibration)
                  </span>
                  <span className={settings.vibration ? 'font-bold text-emerald-400' : 'text-slate-500'}>
                    {settings.vibration ? 'Aktif' : 'Nonaktif'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void toggleLandscapeFullscreen()}
                  className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-950/70 p-4"
                >
                  <span className="flex items-center gap-2 font-bold text-white">
                    <Maximize2 className="h-4 w-4 text-sky-400" />
                    Mode Layar Penuh (Fullscreen)
                  </span>
                  <span className="font-bold text-sky-400">Ketuk Toggle</span>
                </button>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 text-slate-300">
                <div className="flex items-center gap-2 font-bold text-white">
                  <Gamepad2 className="h-4 w-4 text-indigo-400" />
                  <span>Panduan Kontrol</span>
                </div>
                <p className="mt-1.5">
                  Keyboard: <strong>A / D / Panah Kiri-Kanan</strong> pindah jalur · <strong>W / Spasi / Panah Atas</strong> lompat · <strong>S / Panah Bawah</strong> berguling (roll) · <strong>H</strong> aktifkan Hoverboard · <strong>P / Esc</strong> jeda.
                  Sentuh layar: <strong>Geser (Swipe)</strong> ke segala arah atau tekan tombol sentuh di layar.
                </p>
              </div>
            </div>
          )}

          {tab === 'graphics' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <Sliders className="h-4 w-4 text-sky-400" />
                  <span>Pilihan Grafik 3D (Sedang · HD · HDR)</span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2.5">
                  {(
                    [
                      { id: 'lite', label: 'Sedang', desc: 'Lancar & hemat baterai' },
                      { id: 'hd', label: 'HD', desc: 'Tajam + bayangan' },
                      { id: 'ultra', label: 'HDR', desc: 'Cahaya & kilau HDR' },
                    ] as Array<{ id: GraphicsQuality; label: string; desc: string }>
                  ).map((opt) => {
                    const active = settings.graphicsQuality === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          update({
                            graphicsQuality: opt.id,
                            enableBloom: opt.id === 'ultra' ? true : opt.id === 'lite' ? false : settings.enableBloom,
                          })
                        }
                        className={`flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center transition ${
                          active
                            ? opt.id === 'ultra'
                              ? 'border-amber-300 bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-lg'
                              : 'border-sky-300 bg-sky-400 text-slate-950 shadow-lg'
                            : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        <span className="font-display text-sm font-black uppercase">{opt.label}</span>
                        <span className={`mt-0.5 text-[10px] ${active ? 'text-slate-900 font-semibold' : 'text-slate-400'}`}>
                          {opt.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                  <label className="mb-1.5 block font-bold text-white">Siklus Siang / Malam</label>
                  <select
                    value={settings.dayNightMode}
                    onChange={(e) => update({ dayNightMode: e.target.value as DayNightMode })}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  >
                    <option value="auto">Otomatis Dinamis</option>
                    <option value="day">Siang Cerah</option>
                    <option value="sunset">Senja Keemasan</option>
                    <option value="night">Malam Neon</option>
                  </select>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                  <label className="mb-1.5 block font-bold text-white">Sistem Cuaca 3D</label>
                  <select
                    value={settings.weatherMode}
                    onChange={(e) => update({ weatherMode: e.target.value as WeatherMode })}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  >
                    <option value="auto">Otomatis Sesuai Bioma</option>
                    <option value="clear">Cerah</option>
                    <option value="rain">Hujan Deras</option>
                    <option value="snow">Hujan Salju</option>
                    <option value="sandstorm">Badai Pasir</option>
                    <option value="neon_storm">Badai Neon</option>
                    <option value="meteor_dust">Debu Meteor</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => update({ enableBloom: !settings.enableBloom })}
                  className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-950/70 p-4"
                >
                  <span className="font-bold text-white">Efek Glow & Bloom HDR</span>
                  <span className={settings.enableBloom ? 'font-bold text-emerald-400' : 'text-slate-500'}>
                    {settings.enableBloom ? 'Aktif' : 'Nonaktif'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => update({ showFps: !settings.showFps })}
                  className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-950/70 p-4"
                >
                  <span className="font-bold text-white">Tampilkan FPS Counter</span>
                  <span className={settings.showFps ? 'font-bold text-emerald-400' : 'text-slate-500'}>
                    {settings.showFps ? 'Aktif' : 'Nonaktif'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {tab === 'android' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-sky-400/30 bg-sky-500/10 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                      <Download className="h-4 w-4 text-sky-400" />
                      <span>Pasang sebagai Aplikasi Android / PWA (Offline Ready)</span>
                    </div>
                    <p className="mt-1 text-slate-300">
                      Dilengkapi Service Worker otomatis, App Icon, Splash Screen & mode layar penuh.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={triggerPwaInstall}
                    className="min-h-[40px] whitespace-nowrap rounded-xl bg-sky-400 px-4 py-2 font-extrabold text-slate-950 hover:bg-sky-300"
                  >
                    Install App
                  </button>
                </div>
                {installMsg && <div className="mt-2 text-emerald-300">{installMsg}</div>}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 space-y-2">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <FileText className="h-4 w-4 text-amber-400" />
                  <span>Info Aplikasi Spiderme (APK Android 17)</span>
                </div>
                <p className="text-slate-300">
                  <strong>Spiderme — Open World 3D</strong>: Game kota besar 3D dengan kostum Spiderme &amp; Venom, jaring laba-laba terbang ke tiang lampu panjang, lari Naruto, mobil, motocross, pesawat, Toko Baju, Dojo Latihan, Arcade, dan Bos Master Naga.
                </p>
              </div>

              {screenshots.length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="mb-2 font-bold text-white">Tangkapan Layar Tersimpan ({screenshots.length})</div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {screenshots.map((url, idx) => (
                      <a
                        key={idx}
                        href={url}
                        download={`spiderme-screenshot-${idx + 1}.png`}
                        className="overflow-hidden rounded-xl border border-slate-700"
                      >
                        <img src={url} alt={`Screenshot ${idx + 1}`} className="aspect-video w-full object-cover" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex items-center gap-2 font-bold text-white">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span>Kebijakan Privasi</span>
                </div>
                <p className="mt-1.5 text-slate-400">
                  Spiderme menyimpan progres permainan dan pengaturan grafik secara lokal di perangkat Anda (LocalStorage) dan mendukung mode Offline maupun Online.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
