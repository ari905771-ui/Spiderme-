import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LogIn, LogOut, Play, Sparkles, UserRound, Volume2 } from 'lucide-react';
import type { AuthSessionUser } from '../game/types';
import { audioEngine } from '../game/audio';
import { animateCharacterRig, buildCharacterRig } from '../game/models3d';
import { enterLandscapeFullscreen, isMobileOrTouchDevice } from '../game/orientation';

interface LoadingScreenProps {
  onReady: () => void;
  user: AuthSessionUser | null;
  authBusy: boolean;
  authError: string | null;
  onLogin: () => void;
  onLogout: () => void;
}

const LOADING_DURATION_MS = 12000;

export function LoadingScreen({ onReady, user, authBusy, authError, onLogin, onLogout }: LoadingScreenProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [progress, setProgress] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(12);
  const [phaseLabel, setPhaseLabel] = useState('Memuat Kota 3D Spiderme...');
  const [audioHint, setAudioHint] = useState(false);
  const [ready, setReady] = useState(false);
  const doneCalledRef = useRef(false);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const width = Math.max(320, el.clientWidth);
    const height = Math.max(220, el.clientHeight);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070D1F');
    scene.fog = new THREE.FogExp2('#0B1736', 0.032);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 100);
    camera.position.set(0, 2.05, 6.4);
    camera.lookAt(0, 1.15, 0);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRt = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRt.texture;
    scene.environmentIntensity = 0.85;

    scene.add(new THREE.HemisphereLight('#E0F2FE', '#1E1B4B', 1.15));
    const keyLight = new THREE.DirectionalLight('#FFFBEB', 2.2);
    keyLight.position.set(4, 9, 6);
    scene.add(keyLight);

    const auraLight = new THREE.PointLight('#38BDF8', 9, 14);
    auraLight.position.set(0, 1.8, 2.2);
    scene.add(auraLight);

    // Transformation Pedestal
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 3.8, 0.3, 32),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.35, metalness: 0.45 })
    );
    floor.position.y = -0.15;
    scene.add(floor);

    const glowRing = new THREE.Mesh(
      new THREE.RingGeometry(1.55, 1.78, 40),
      new THREE.MeshBasicMaterial({ color: '#38BDF8', side: THREE.DoubleSide })
    );
    glowRing.rotation.x = -Math.PI / 2;
    glowRing.position.y = 0.02;
    scene.add(glowRing);

    // Rising Transformation Energy Rings around Fictor
    const energyRings: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i += 1) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(0.95 + i * 0.16, 0.045, 8, 28),
        new THREE.MeshBasicMaterial({
          color: i === 1 ? '#EF4444' : '#38BDF8',
          transparent: true,
          opacity: 0.82,
        })
      );
      r.rotation.x = Math.PI / 2;
      r.position.y = 0.3 + i * 0.65;
      scene.add(r);
      energyRings.push(r);
    }

    // Center Transforming Hero: Fictor -> Spiderme! (No fighting clash!)
    const fictor = buildCharacterRig('fictor', 'fictor_default');
    const spiderme = buildCharacterRig('spider', 'spider_default');
    spiderme.root.visible = false;
    scene.add(fictor.root, spiderme.root);

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;

    const handleResize = () => {
      const w = Math.max(320, el.clientWidth);
      const h = Math.max(220, el.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(el);

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt;

      const morphPhase = elapsed % 3.2;
      const isTransformed = morphPhase >= 1.7;

      fictor.root.visible = !isTransformed;
      spiderme.root.visible = isTransformed;

      if (!isTransformed) {
        fictor.root.rotation.y = Math.sin(elapsed * 1.4) * 0.45;
        animateCharacterRig(fictor, morphPhase > 1.0 ? 'Victory' : 'Idle', elapsed, dt);
        setPhaseLabel('Fictor (Geng Arie) mengumpulkan energi...');
        auraLight.color.set('#FACC15');
        (glowRing.material as THREE.MeshBasicMaterial).color.set('#FACC15');
      } else {
        spiderme.root.rotation.y = Math.sin(elapsed * 1.6) * 0.45;
        animateCharacterRig(spiderme, morphPhase > 2.5 ? 'WebShot' : 'Victory', elapsed, dt);
        setPhaseLabel('Berubah Jadi Spiderme Merah-Biru!');
        auraLight.color.set('#EF4444');
        (glowRing.material as THREE.MeshBasicMaterial).color.set('#EF4444');
      }

      energyRings.forEach((ringMesh, idx) => {
        const yLoop = ((elapsed * 1.2 + idx * 0.33) % 1) * 2.25;
        ringMesh.position.y = 0.15 + yLoop;
        const sc = 0.85 + Math.sin(yLoop * Math.PI) * 0.35;
        ringMesh.scale.setScalar(sc);
        ringMesh.rotation.z = elapsed * (idx % 2 === 0 ? 2.5 : -2.5);
        (ringMesh.material as THREE.MeshBasicMaterial).opacity = 1 - yLoop / 2.4;
      });

      camera.position.x = Math.sin(elapsed * 0.55) * 0.8;
      camera.lookAt(0, 1.12, 0);

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          if (Array.isArray(m.material)) m.material.forEach((x) => x.dispose());
          else m.material.dispose();
        }
      });
      envRt.dispose();
      pmrem.dispose();
      renderer.dispose();
      el.innerHTML = '';
    };
  }, []);

  useEffect(() => {
    audioEngine.startMusic('spiderme');
    const startTs = performance.now();
    const interval = window.setInterval(() => {
      const elapsedMs = performance.now() - startTs;
      const pct = Math.min(100, Math.round((elapsedMs / LOADING_DURATION_MS) * 100));
      const rem = Math.max(0, Math.ceil((LOADING_DURATION_MS - elapsedMs) / 1000));
      setProgress(pct);
      setSecondsLeft(rem);
      if (pct >= 100) {
        setReady(true);
        window.clearInterval(interval);
      }
    }, 100);
    return () => {
      window.clearInterval(interval);
      audioEngine.stopMusic();
    };
  }, [onReady]);

  const unlockThemeSong = () => {
    audioEngine.unlock();
    audioEngine.startMusic('spiderme');
    setAudioHint(true);
  };

  const finishNow = () => {
    audioEngine.unlock();
    audioEngine.stopMusic();
    const isCapacitorNative = Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
    );
    if (!isCapacitorNative && isMobileOrTouchDevice()) {
      void enterLandscapeFullscreen(true);
    }
    if (doneCalledRef.current) return;
    doneCalledRef.current = true;
    onReady();
  };

  return (
    <div
      onPointerDown={unlockThemeSong}
      className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#070D1F] text-white select-none"
    >
      <div ref={stageRef} className="absolute inset-0 h-full w-full" />

      {/* Top Header */}
      <div className="hud-safe-modal pointer-events-none relative z-10 flex items-start justify-between bg-gradient-to-b from-slate-950/90 via-slate-950/40 to-transparent pb-4">
        <div className="flex min-w-0 items-center gap-2">
          <img
            src="/pwa-192x192.png"
            alt="Spiderme"
            className="h-8 w-8 shrink-0 rounded-xl border border-red-400/60 object-cover shadow-lg sm:h-10 sm:w-10"
          />
          <div className="min-w-0">
            <h1 className="font-display truncate text-lg font-black tracking-tight text-white sm:text-2xl">
              SPIDERME <span className="text-red-400">3D</span>
            </h1>
            <p className="truncate text-[10px] font-bold uppercase tracking-wider text-sky-300 sm:text-xs">
              Menyiapkan Open World Kota 3D
            </p>
          </div>
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              unlockThemeSong();
            }}
            className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-black shadow-lg active:scale-95 sm:px-3 sm:text-xs ${
              audioHint
                ? 'border-sky-300 bg-sky-500/30 text-sky-100'
                : 'border-white/25 bg-slate-900/85 text-amber-200'
            }`}
          >
            <Volume2 className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Lagu Spiderme</span>
            <span className="sm:hidden">Lagu</span>
          </button>
          <button
            type="button"
            disabled={authBusy}
            onClick={(e) => {
              e.stopPropagation();
              if (user) onLogout(); else onLogin();
            }}
            className="flex items-center gap-1 rounded-xl border border-white/25 bg-slate-900/85 px-2.5 py-1.5 text-[11px] font-black text-white shadow-lg disabled:opacity-60 sm:px-3 sm:text-xs"
          >
            {user ? <LogOut className="h-3.5 w-3.5" /> : <LogIn className="h-3.5 w-3.5" />}
            <span>{authBusy ? 'Tunggu...' : user ? 'Keluar' : 'Login Google'}</span>
          </button>
        </div>
      </div>

      {/* Loading completes into a title screen; gameplay starts only after Play is pressed. */}
      <div className="hud-safe-bottom pointer-events-auto relative z-10 bg-gradient-to-t from-slate-950/95 via-slate-950/75 to-transparent pt-5">
        <div className="mx-auto max-w-xl px-2">
          {ready ? (
            <div className="rounded-2xl border border-sky-300/35 bg-slate-950/85 p-3 text-center shadow-2xl backdrop-blur-md sm:p-4">
              <div className="mb-2 flex items-center justify-center gap-2 text-xs font-bold text-sky-200">
                <UserRound className="h-4 w-4" />
                <span>{user ? `Masuk sebagai ${user.username}` : 'Mode Tamu · Progres tersimpan di perangkat'}</span>
              </div>
              <h2 className="font-display text-xl font-black tracking-wide text-white sm:text-2xl">KOTA SUDAH SIAP!</h2>
              <p className="mb-3 mt-1 text-[11px] text-slate-300 sm:text-xs">Pilih karakter, jelajahi kota, ayunkan jaring, dan selesaikan misi.</p>
              <button
                type="button"
                onClick={finishNow}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-200/70 bg-gradient-to-r from-amber-300 to-orange-400 px-5 py-3 text-sm font-black text-slate-950 shadow-[0_0_30px_rgba(251,191,36,0.28)] transition-transform active:scale-[0.98]"
              >
                <Play className="h-5 w-5 fill-current" /> PLAY SEKARANG
              </button>
              {authError && <p role="alert" className="mt-2 text-[11px] font-semibold text-rose-300">{authError}</p>}
            </div>
          ) : (
            <>
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                <span className="flex min-w-0 items-center gap-1.5 truncate font-bold text-amber-200">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <span className="truncate">{phaseLabel}</span>
                </span>
                <span className="font-mono-num shrink-0 font-black text-sky-400">{progress}% · {secondsLeft}d</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-900 ring-1 ring-white/20">
                <div className="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-400 to-red-500 transition-all duration-100" style={{ width: `${progress}%` }} />
              </div>
              {authError && <p role="alert" className="mt-2 text-center text-[11px] font-semibold text-rose-300">{authError}</p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
