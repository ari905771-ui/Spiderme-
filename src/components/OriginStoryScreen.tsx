import { useEffect, useRef, useState } from 'react';
import { SkipForward, Volume2 } from 'lucide-react';
import { audioEngine } from '../game/audio';

interface OriginStoryScreenProps {
  onComplete: () => void;
}

const STORY = [
  {
    chapter: 'PROLOG · KOTA SPIDERME',
    title: 'KOTA YANG DAMAI',
    description: 'Pagi menyinari gedung-gedung Spiderme City. Warga menjalani hari dengan tenang, kendaraan melintas, dan kota terlihat begitu hidup.',
    voice: 'Pagi yang cerah menyinari Spiderme City. Kota itu damai. Semua warga menjalani aktivitas seperti biasanya, tanpa menyangka sesuatu akan segera berubah.',
    accent: 'from-sky-950/90 via-slate-950/55 to-slate-950',
    scene: 'city',
  },
  {
    chapter: 'BAB 01 · ANCAMAN DATANG',
    title: 'MUSUH MUNCUL',
    description: 'Suasana kota mendadak berubah. Sosok musuh datang dan membuat warga panik. Kota yang damai kini membutuhkan seseorang untuk melindunginya.',
    voice: 'Namun kedamaian itu tidak berlangsung lama. Seorang musuh datang ke kota. Warga mulai panik, dan suasana Spiderme City berubah menjadi tegang.',
    accent: 'from-red-950/95 via-slate-950/65 to-slate-950',
    scene: 'threat',
  },
  {
    chapter: 'BAB 02 · SEPULANG SEKOLAH',
    title: 'PATRION YANG LAPAR',
    description: 'Di tengah kejadian itu, Patrion baru saja pulang sekolah. Ia belum tahu apa yang sedang terjadi di kotanya. Rasa lapar membuatnya mampir membeli makanan.',
    voice: 'Di sisi lain kota, Patrion baru saja pulang sekolah. Ia belum tahu keadaan kota sedang berubah. Perutnya terasa lapar, jadi ia mampir untuk membeli makanan kesukaannya.',
    accent: 'from-amber-950/90 via-slate-950/55 to-slate-950',
    scene: 'street',
  },
  {
    chapter: 'BAB 03 · KEJADIAN TAK DISENGAJA',
    title: 'LABA-LABA MISTERIUS',
    description: 'Saat menikmati makanannya, seekor laba-laba kecil tanpa sengaja ikut tertelan. Patrion tidak menyadari kejadian itu dan melanjutkan perjalanannya.',
    voice: 'Saat sedang makan, seekor laba-laba kecil tanpa sengaja ikut tertelan. Patrion sama sekali tidak menyadarinya. Ia hanya melanjutkan perjalanan seperti biasa.',
    accent: 'from-violet-950/95 via-slate-950/60 to-slate-950',
    scene: 'spider',
  },
  {
    chapter: 'BAB 04 · KEKUATAN TERBANGUN',
    title: 'APA YANG TERJADI PADAKU?',
    description: 'Tak lama kemudian, Patrion merasakan perubahan aneh. Refleksnya menjadi lebih cepat dan ia mulai menyadari kemampuan baru yang tidak pernah dimilikinya.',
    voice: 'Tidak lama kemudian, Patrion merasakan sesuatu yang aneh. Gerakannya menjadi sangat cepat. Ia bisa merasakan bahaya sebelum terjadi. Patrion mulai bertanya-tanya, kekuatan apa ini?',
    accent: 'from-cyan-950/95 via-violet-950/60 to-slate-950',
    scene: 'energy',
  },
  {
    chapter: 'BAB 05 · LAHIRNYA PAHLAWAN',
    title: 'NAMANYA SPIDERME!',
    description: 'Patrion menyadari bahwa kekuatan barunya bisa digunakan untuk membantu orang lain. Ia berdiri menghadapi ancaman dan memilih melindungi Spiderme City.',
    voice: 'Patrion akhirnya mengerti. Ia memiliki kekuatan laba-laba. Kota ini membutuhkan seseorang untuk melindunginya. Dengan tekad yang kuat, Patrion bangkit menjadi Spiderme!',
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
      <div className={`origin-story-stage origin-story-stage-${scene.scene} absolute inset-0 overflow-hidden`}>
        <div className="origin-story-city">
          {Array.from({ length: 18 }, (_, i) => (
            <div key={i} className="origin-story-building" style={{ height: `${24 + ((i * 19) % 48)}%`, width: `${5 + (i % 3)}%` }}>
              <span />
            </div>
          ))}
        </div>
        <div className="origin-story-orb" />
        <div className="origin-story-web origin-story-web-one" />
        <div className="origin-story-web origin-story-web-two" />
        {scene.scene === 'threat' && <div className="origin-story-threat"><span>!</span></div>}
        {scene.scene === 'spider' && <div className="origin-story-small-spider" aria-hidden="true">✦</div>}
        <div className="absolute inset-x-0 bottom-0 h-[48%] bg-gradient-to-t from-black via-slate-950/75 to-transparent" />
        <div className="absolute bottom-[14%] left-[8%] right-[8%] flex items-end justify-center">
          <div className={`origin-story-hero origin-story-actor-${scene.scene}`}>
            <img src="/pwa-512x512.png" alt="Patrion dan Spiderme" className="h-full w-full object-contain drop-shadow-[0_0_35px_rgba(56,189,248,.55)]" />
          </div>
        </div>
      </div>

      <header className="relative z-10 flex items-center justify-between px-5 pt-4 sm:px-9 sm:pt-7">
        <div className="flex items-center gap-3">
          <img src="/pwa-192x192.png" alt="Logo Spiderme" className="h-10 w-10 rounded-xl border border-red-400/60 shadow-lg" />
          <div>
            <p className="text-[10px] font-black tracking-[.3em] text-cyan-300">SPIDERME CITY · ORIGIN STORY</p>
            <h1 className="text-xl font-black tracking-wider sm:text-2xl">AWAL MULA SPIDERME</h1>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => { const nextMuted = !muted; setMuted(nextMuted); if (!nextMuted) audioEngine.speakDubbingId(scene.voice); }} className="rounded-xl border border-white/20 bg-black/40 p-2.5" aria-label="Suara narasi"><Volume2 className={`h-4 w-4 ${muted ? 'text-slate-500' : 'text-cyan-300'}`} /></button>
          <button type="button" onClick={next} className="flex items-center gap-2 rounded-xl border border-white/20 bg-black/45 px-3 py-2 text-xs font-bold"><SkipForward className="h-4 w-4" /> Lewati</button>
        </div>
      </header>

      <section className="relative z-10 mt-auto border-t border-white/15 bg-black/60 px-5 py-5 backdrop-blur-md sm:px-10 sm:py-7">
        <p className="text-[10px] font-black tracking-[.28em] text-red-300">{scene.chapter}</p>
        <h2 className="mt-2 text-3xl font-black sm:text-5xl">{scene.title}</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-base">{scene.description}</p>
        <div className="mt-5 flex items-center justify-between gap-4">
          <div className="flex gap-1.5" aria-label={`Adegan ${sceneIndex + 1} dari ${STORY.length}`}>
            {STORY.map((item, index) => <span key={item.chapter} className={`h-1.5 w-7 rounded-full sm:w-9 ${index <= sceneIndex ? 'bg-cyan-300' : 'bg-white/20'}`} />)}
          </div>
          <button type="button" onClick={next} className="rounded-xl bg-red-500 px-6 py-3 text-xs font-black tracking-wider text-white shadow-lg shadow-red-950/50 transition hover:bg-red-400 active:scale-95">
            {sceneIndex === STORY.length - 1 ? 'MULAI PETUALANGAN' : 'LANJUT CERITA'}
          </button>
        </div>
      </section>
    </main>
  );
}
