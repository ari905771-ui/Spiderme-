import { useEffect, useRef, useState } from 'react';
import { SkipForward, Volume2 } from 'lucide-react';
import { audioEngine } from '../game/audio';

interface OriginStoryScreenProps {
  onComplete: () => void;
}

const STORY = [
  {
    chapter: 'BAB 01 · HARI YANG DAMAI',
    title: 'KOTA YANG TENANG',
    description: 'Pagi itu berjalan seperti biasanya. Fictor menjalani hari sekolah tanpa mengetahui bahwa hidupnya akan segera berubah.',
    voice: 'Pagi itu, kota terasa damai. Fictor menjalani hari sekolah seperti biasanya, tanpa mengetahui apa yang menantinya.',
    accent: 'from-sky-950/90 via-slate-950/55 to-slate-950',
    scene: 'school',
  },
  {
    chapter: 'BAB 02 · SEPULANG SEKOLAH',
    title: 'RASA LAPAR',
    description: 'Bel pulang berbunyi. Fictor berjalan menyusuri jalan kota, lalu berhenti untuk membeli makanan kesukaannya.',
    voice: 'Bel pulang akhirnya berbunyi. Fictor berjalan pulang. Karena lapar, ia mampir membeli makanan yang enak.',
    accent: 'from-amber-950/90 via-slate-950/55 to-slate-950',
    scene: 'street',
  },
  {
    chapter: 'BAB 03 · KEJADIAN MISTERIUS',
    title: 'AWAL SEBUAH KEKUATAN',
    description: 'Cahaya aneh muncul di dekatnya. Sebuah energi misterius menyelimuti tubuh Fictor. Ia terkejut, tetapi mulai menyadari ada sesuatu yang berbeda.',
    voice: 'Tiba-tiba, cahaya misterius muncul. Energi asing menyelimuti tubuh Fictor. Ia belum mengerti apa yang terjadi.',
    accent: 'from-violet-950/95 via-red-950/65 to-slate-950',
    scene: 'energy',
  },
  {
    chapter: 'BAB 04 · KELAHIRAN PAHLAWAN',
    title: 'LAHIRNYA SPIDERME',
    description: 'Fictor mendapatkan kekuatan baru. Ia bertekad menggunakan kekuatan itu untuk melindungi kota dan orang-orang di dalamnya.',
    voice: 'Kini Fictor memiliki kekuatan luar biasa. Ia memilih untuk melindungi kota. Hari itu, seorang pahlawan baru lahir. Namanya Spiderme!',
    accent: 'from-red-950/95 via-sky-950/65 to-slate-950',
    scene: 'hero',
  },
];

export function OriginStoryScreen({ onComplete }: OriginStoryScreenProps) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const [muted, setMuted] = useState(false);
  const completedRef = useRef(false);
  const scene = STORY[sceneIndex];

  useEffect(() => {
    if (muted) {
      audioEngine.stopDubbing();
      return;
    }
    audioEngine.speakDubbingId(scene.voice);
    return () => audioEngine.stopDubbing();
  }, [sceneIndex, muted, scene.voice]);

  useEffect(() => {
    audioEngine.startMusic('spiderme');
    return () => {
      audioEngine.stopDubbing();
      audioEngine.stopMusic();
    };
  }, []);

  const next = () => {
    if (sceneIndex < STORY.length - 1) {
      setSceneIndex((current) => current + 1);
      return;
    }
    if (completedRef.current) return;
    completedRef.current = true;
    audioEngine.stopDubbing();
    audioEngine.stopMusic();
    onComplete();
  };

  return (
    <main className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#050914] text-white">
      <div className={`absolute inset-0 bg-gradient-to-br ${scene.accent} transition-colors duration-700`} />
      <div className="origin-story-grid absolute inset-0 opacity-25" />
      <div className="absolute inset-0 overflow-hidden">
        <div className={`origin-story-orb origin-story-${scene.scene}`} />
        <div className="absolute inset-x-0 bottom-0 h-[42%] bg-gradient-to-t from-black via-slate-950/80 to-transparent" />
        <div className="absolute bottom-[13%] left-[8%] right-[8%] flex items-end justify-center">
          <div className={`origin-story-hero ${scene.scene === 'hero' ? 'origin-story-awakened' : ''}`}>
            <img src="/pwa-512x512.png" alt="Fictor dan Spiderme" className="h-full w-full object-contain drop-shadow-[0_0_35px_rgba(56,189,248,.55)]" />
          </div>
        </div>
      </div>

      <header className="relative z-10 flex items-center justify-between px-5 pt-4 sm:px-9 sm:pt-7">
        <div>
          <p className="text-[10px] font-black tracking-[.3em] text-cyan-300">SPIDERME CITY · ORIGIN STORY</p>
          <h1 className="text-xl font-black tracking-wider sm:text-2xl">AWAL MULA PAHLAWAN</h1>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => { const nextMuted = !muted; setMuted(nextMuted); if (!nextMuted) audioEngine.speakDubbingId(scene.voice); }} className="rounded-xl border border-white/20 bg-black/40 p-2.5" aria-label="Suara narasi"><Volume2 className={`h-4 w-4 ${muted ? 'text-slate-500' : 'text-cyan-300'}`} /></button>
          <button type="button" onClick={next} className="flex items-center gap-2 rounded-xl border border-white/20 bg-black/45 px-3 py-2 text-xs font-bold"><SkipForward className="h-4 w-4" /> Lewati</button>
        </div>
      </header>

      <section className="relative z-10 mt-auto border-t border-white/15 bg-black/55 px-5 py-5 backdrop-blur-md sm:px-10 sm:py-7">
        <p className="text-[10px] font-black tracking-[.28em] text-red-300">{scene.chapter}</p>
        <h2 className="mt-2 text-3xl font-black sm:text-5xl">{scene.title}</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-base">{scene.description}</p>
        <div className="mt-5 flex items-center justify-between gap-4">
          <div className="flex gap-1.5" aria-label={`Adegan ${sceneIndex + 1} dari ${STORY.length}`}>
            {STORY.map((item, index) => <span key={item.chapter} className={`h-1.5 w-9 rounded-full ${index <= sceneIndex ? 'bg-cyan-300' : 'bg-white/20'}`} />)}
          </div>
          <button type="button" onClick={next} className="rounded-xl bg-red-500 px-6 py-3 text-xs font-black tracking-wider text-white shadow-lg shadow-red-950/50 transition hover:bg-red-400 active:scale-95">
            {sceneIndex === STORY.length - 1 ? 'MULAI PETUALANGAN' : 'LANJUT CERITA'}
          </button>
        </div>
      </section>
    </main>
  );
}
