import { useEffect } from 'react';
import { Play, RotateCcw, Settings, Volume2 } from 'lucide-react';
import type { PlayerSaveData } from '../game/types';
import { audioEngine } from '../game/audio';

interface MainMenuProps {
  save: PlayerSaveData;
  onNewGame: () => void;
  onContinue: () => void;
  onSettings: () => void;
}

export function MainMenu({ save, onNewGame, onContinue, onSettings }: MainMenuProps) {
  useEffect(() => () => audioEngine.stopMusic(), []);
  const begin = (action: () => void) => {
    audioEngine.unlock();
    audioEngine.playButtonClick();
    audioEngine.startMusic('spiderme');
    audioEngine.speakDubbingId('Suara cerita Spiderme aktif. Selamat bermain.');
    action();
  };

  return (
    <main className="spiderme-main-menu relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#050914] text-white">
      <style>{`
        @keyframes menu-pan { 0% { transform: scale(1.04) translate3d(0,0,0); } 50% { transform: scale(1.12) translate3d(-1.5%,1% ,0); } 100% { transform: scale(1.04) translate3d(0,0,0); } }
        @keyframes menu-drift { 0% { transform: translateX(0); } 100% { transform: translateX(-50%); } }
        @keyframes menu-float { 0%,100% { transform: translateY(0) rotate(-2deg); } 50% { transform: translateY(-13px) rotate(2deg); } }
        @keyframes menu-glow { 0%,100% { opacity:.35; } 50% { opacity:.85; } }
      `}</style>
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_65%_45%,rgba(14,116,144,.42),transparent_48%),linear-gradient(120deg,#050914_10%,#10152c_52%,#260d19)]" />
        <div className="absolute inset-0 opacity-50" style={{ backgroundImage: 'linear-gradient(rgba(56,189,248,.08) 1px,transparent 1px),linear-gradient(90deg,rgba(56,189,248,.08) 1px,transparent 1px)', backgroundSize: '46px 46px', transform: 'perspective(450px) rotateX(62deg) scale(1.8)', transformOrigin: 'bottom', animation: 'menu-pan 16s ease-in-out infinite' }} />
        <div className="absolute bottom-0 left-0 flex h-[44%] w-[200%] items-end gap-2 opacity-70" style={{ animation: 'menu-drift 32s linear infinite' }}>
          {Array.from({ length: 34 }, (_, i) => <div key={i} className="relative shrink-0 border-x border-sky-300/10 bg-gradient-to-t from-slate-950 to-slate-700/80" style={{ width: `${34 + (i % 5) * 18}px`, height: `${26 + ((i * 37) % 66)}%` }}><div className="absolute inset-x-1 top-3 grid grid-cols-2 gap-1 opacity-50">{Array.from({ length: 8 }, (_, j) => <i key={j} className="h-1 w-1 bg-cyan-300/70" />)}</div></div>)}
        </div>
        <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/80" />
        <div className="absolute right-[8%] top-[15%] h-44 w-44 rounded-full bg-red-500/20 blur-3xl" style={{ animation: 'menu-glow 4s ease-in-out infinite' }} />
      </div>

      <header className="relative z-10 flex items-center justify-between px-5 pt-4 sm:px-9 sm:pt-7">
        <div className="flex items-center gap-3">
          <img src="/pwa-192x192.png" alt="Spiderme" className="h-11 w-11 rounded-xl border border-red-400/60 shadow-xl" />
          <div><p className="text-[10px] font-black tracking-[.35em] text-cyan-300">OPEN WORLD ACTION</p><h1 className="text-xl font-black tracking-wider sm:text-3xl">SPIDERME <span className="text-red-400">CITY</span></h1></div>
        </div>
        <button type="button" onClick={() => { audioEngine.unlock(); audioEngine.playButtonClick(); onSettings(); }} className="flex items-center gap-2 rounded-xl border border-white/20 bg-slate-950/60 px-3 py-2 text-xs font-bold text-slate-200"><Settings className="h-4 w-4" /> Pengaturan</button>
      </header>

      <section className="relative z-10 flex flex-1 items-center px-5 sm:px-10">
        <div className="w-full max-w-xl">
          <p className="mb-2 text-xs font-black uppercase tracking-[.32em] text-red-300">Sebuah cerita dimulai</p>
          <h2 className="max-w-lg text-4xl font-black leading-[.98] sm:text-6xl">KOTA INI<br/><span className="text-cyan-300">PUNYA CERITA.</span></h2>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300 sm:text-base">Hari yang damai. Sepulang sekolah, rasa lapar membawa seorang pemuda ke sebuah burger yang mengubah segalanya.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={() => begin(onNewGame)} className="flex items-center gap-2 rounded-xl bg-red-500 px-6 py-3 text-sm font-black text-white shadow-[0_8px_35px_rgba(239,68,68,.35)] transition hover:bg-red-400 active:scale-95"><Play className="h-4 w-4 fill-current"/> MULAI BARU</button>
            <button type="button" onClick={() => begin(onContinue)} className="flex items-center gap-2 rounded-xl border border-cyan-300/50 bg-slate-950/65 px-5 py-3 text-sm font-black text-cyan-100 transition hover:bg-cyan-950/80 active:scale-95"><RotateCcw className="h-4 w-4"/> LANJUTKAN</button>
          </div>
          <div className="mt-4 flex items-center gap-2 text-[11px] text-slate-400"><Volume2 className="h-3.5 w-3.5 text-cyan-300"/> Sentuh MULAI BARU untuk mengaktifkan suara dubbing dan memulai cerita.</div>
        </div>
        <div className="pointer-events-none absolute bottom-[9%] right-[7%] hidden h-[78%] w-[35%] items-end justify-center sm:flex">
          <div className="absolute bottom-0 h-3/4 w-3/4 rounded-full bg-cyan-400/20 blur-3xl" />
          <img src="/pwa-512x512.png" alt="" className="relative max-h-full max-w-full object-contain drop-shadow-[0_0_35px_rgba(56,189,248,.5)]" style={{ animation: 'menu-float 4.2s ease-in-out infinite' }} />
        </div>
      </section>

      <footer className="relative z-10 flex items-center justify-between border-t border-white/10 bg-black/35 px-5 py-3 text-[10px] font-bold tracking-wider text-slate-500 sm:px-9">
        <span>SPIDERME CITY • ANDROID</span><span>PROGRES: LV.{save.level} · {save.coins.toLocaleString('id-ID')} KOIN</span>
      </footer>
    </main>
  );
}
