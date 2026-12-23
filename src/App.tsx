import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoadingScreen } from './components/LoadingScreen';
import { OpenWorldView } from './components/OpenWorldView';
import { SettingsModal } from './components/SettingsModal';
import { auth, signInWithGooglePopup, signOutFirebase } from './firebase';
import { audioEngine } from './game/audio';
import { enterLandscapeFullscreen, isMobileOrTouchDevice } from './game/orientation';
import {
  loadLocalSave,
  persistLocalSave,
  pullPlayerCloudSave,
  syncPlayerCloudSave,
  xpNeededForLevel,
} from './game/storage';
import type {
  AuthSessionUser,
  NetworkMode,
  PlayerSaveData,
  WorldPlayerState,
  WorldVehicleKind,
} from './game/types';

export function App() {
  const [loading, setLoading] = useState(true);
  const [save, setSave] = useState<PlayerSaveData>(() => loadLocalSave());
  const [networkMode, setNetworkMode] = useState<NetworkMode>(() => (navigator.onLine ? 'online' : 'offline'));
  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [mpPlayerId] = useState(() => `p_${Math.random().toString(36).slice(2, 9)}`);
  const autoFullscreenTriedRef = useRef(false);

  const startGame = useCallback(() => setLoading(false), []);

  const handleGoogleLogin = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGooglePopup();
    } catch (error) {
      const code = (error as { code?: string })?.code;
      setAuthError(code === 'auth/unauthorized-domain'
        ? 'Domain game belum diizinkan di Firebase Authentication.'
        : error instanceof Error ? error.message : 'Login Google gagal. Coba lagi.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleGoogleLogout = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutFirebase();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Gagal keluar dari akun.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  // WebSocket Open World (/ws/world)
  const worldWsRef = useRef<WebSocket | null>(null);
  const [worldConnected, setWorldConnected] = useState(false);
  const [worldPeers, setWorldPeers] = useState<WorldPlayerState[]>([]);

  // Sync audio configuration whenever settings change
  useEffect(() => {
    audioEngine.configure({
      musicVolume: save.settings.musicVolume,
      sfxVolume: save.settings.sfxVolume,
      musicMuted: save.settings.musicMuted,
      sfxMuted: save.settings.sfxMuted,
    });
  }, [save.settings]);

  // Stop theme music as soon as gameplay begins (music plays on Loading Screen only)
  useEffect(() => {
    if (!loading) {
      audioEngine.stopMusic();
    }
    return () => {
      audioEngine.stopMusic();
    };
  }, [loading]);

  // Request true landscape fullscreen on first mobile browser touch (native APK handles fullscreen in MainActivity)
  useEffect(() => {
    const isCapacitorNative = Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
    );
    if (isCapacitorNative || !isMobileOrTouchDevice()) return;

    const tryAutoFullscreen = () => {
      if (autoFullscreenTriedRef.current) return;
      autoFullscreenTriedRef.current = true;
      void enterLandscapeFullscreen(true);
    };
    window.addEventListener('pointerdown', tryAutoFullscreen, { passive: true, once: true });
    return () => window.removeEventListener('pointerdown', tryAutoFullscreen);
  }, []);

  // Connect / disconnect real-time Open World WebSocket (/ws/world)
  useEffect(() => {
    if (networkMode !== 'online' || isOffline) {
      if (worldWsRef.current) {
        try {
          worldWsRef.current.close();
        } catch {
          // ignore
        }
        worldWsRef.current = null;
      }
      setWorldConnected(false);
      setWorldPeers([]);
      return;
    }

    let closedByEffect = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (closedByEffect) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/world`);
      worldWsRef.current = ws;

      ws.onopen = () => {
        setWorldConnected(true);
        ws.send(
          JSON.stringify({
            type: 'world:join',
            roomCode: 'KOTA01',
            playerId: mpPlayerId,
            name: save.playerName,
            characterId: save.selectedCharacterId,
            skinId: save.selectedSkinId,
          })
        );
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type?: string;
            players?: WorldPlayerState[];
            playerId?: string;
            emoji?: string;
            ts?: number;
          };
          if (msg.type === 'world:snapshot' && Array.isArray(msg.players)) {
            setWorldPeers(msg.players);
          } else if (msg.type === 'world:emote' && msg.playerId && msg.emoji) {
            setWorldPeers((prev) =>
              prev.map((p) =>
                p.playerId === msg.playerId
                  ? { ...p, emoteEmoji: msg.emoji || '', emoteTs: msg.ts || Date.now() }
                  : p
              )
            );
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onclose = () => {
        setWorldConnected(false);
        if (!closedByEffect) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
      ws.onerror = () => {
        ws.close();
      };
    };

    connect();
    return () => {
      closedByEffect = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (worldWsRef.current) {
        try {
          worldWsRef.current.close();
        } catch {
          // ignore
        }
        worldWsRef.current = null;
      }
      setWorldConnected(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [networkMode, isOffline, mpPlayerId]);

  // Online/offline watcher
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Silent Firebase cloud save sync for returning Google sessions (never blocks gameplay!)
  useEffect(() => {
    const unsub = auth.onAuthStateChanged(async (fbUser) => {
      if (!fbUser) {
        setAuthUser(null);
        return;
      }
      if (fbUser) {
        setAuthUser({
          uid: fbUser.uid,
          username: fbUser.displayName || fbUser.email?.split('@')[0] || 'Spiderme',
          email: fbUser.email || '',
          provider: 'google',
        });
        const merged = await pullPlayerCloudSave(loadLocalSave());
        setSave(merged);
      }
    });
    return () => unsub();
  }, []);

  const updateSave = useCallback(
    (next: PlayerSaveData) => {
      setSave(next);
      persistLocalSave(next);
      if (authUser?.provider === 'google') {
        void syncPlayerCloudSave(next).catch(() => {});
      }
    },
    [authUser]
  );

  const handleWorldCoinEarned = useCallback((coinsDelta: number, xpDelta: number) => {
    setSave((prev) => {
      const totalXp = prev.xp + xpDelta;
      let nextLevel = prev.level;
      let remXp = totalXp;
      while (remXp >= xpNeededForLevel(nextLevel)) {
        remXp -= xpNeededForLevel(nextLevel);
        nextLevel += 1;
      }
      const next: PlayerSaveData = {
        ...prev,
        coins: prev.coins + coinsDelta,
        totalCoinsEarned: prev.totalCoinsEarned + coinsDelta,
        xp: remXp,
        level: nextLevel,
      };
      persistLocalSave(next);
      return next;
    });
  }, []);

  const broadcastWorldState = useCallback(
    (state: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      vehicle: WorldVehicleKind;
      action: 'idle' | 'run' | 'jump' | 'dance' | 'drive';
      coins: number;
    }) => {
      const ws = worldWsRef.current;
      if (networkMode === 'online' && ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'world:state', ...state }));
      }
    },
    [networkMode]
  );

  const broadcastWorldEmote = useCallback(
    (emoji: string, isDance: boolean) => {
      const ws = worldWsRef.current;
      if (networkMode === 'online' && ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'world:emote', emoji, isDance }));
      }
    },
    [networkMode]
  );

  const toggleNetworkMode = useCallback(() => {
    setNetworkMode((prev) => (prev === 'online' ? 'offline' : 'online'));
  }, []);

  return (
    <ErrorBoundary>
      <div className="flex h-full w-full items-center justify-center overflow-hidden bg-[#04070E]">
        <div className="game-frame-16x9 text-slate-100">
          {loading ? (
            <LoadingScreen
            onReady={startGame}
            user={authUser}
            authBusy={authBusy}
            authError={authError}
            onLogin={handleGoogleLogin}
            onLogout={handleGoogleLogout}
          />
          ) : (
            <OpenWorldView
              save={save}
              networkMode={isOffline ? 'offline' : networkMode}
              isDeviceOffline={isOffline}
              localPlayerId={mpPlayerId}
              worldPeers={worldPeers}
              worldConnected={worldConnected}
              onUpdateSave={updateSave}
              onToggleNetworkMode={toggleNetworkMode}
              onCoinEarned={handleWorldCoinEarned}
              onBroadcastState={broadcastWorldState}
              onBroadcastEmote={broadcastWorldEmote}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}

          {settingsOpen && (
            <SettingsModal
              settings={save.settings}
              screenshots={[]}
              onChangeSettings={(nextSettings) => updateSave({ ...save, settings: nextSettings })}
              onClose={() => setSettingsOpen(false)}
            />
          )}
        </div>
      </div>
    </ErrorBoundary>
  );
}

export default App;
