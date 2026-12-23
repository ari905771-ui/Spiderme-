import { useState } from 'react';
import { Chrome, Lock, Mail, Play, User, UserPlus } from 'lucide-react';
import splashHero from '../assets/images/runner_dash_splash_1797263005175.jpg';
import { signInWithGooglePopup } from '../firebase';
import { audioEngine } from '../game/audio';
import type { AuthSessionUser } from '../game/types';

interface AuthGateModalProps {
  onAuthenticated: (user: AuthSessionUser, token: string | null) => void;
  onPlayGuest: () => void;
}

export function AuthGateModal({ onAuthenticated, onPlayGuest }: AuthGateModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    audioEngine.unlock();
    audioEngine.playButtonClick();
    setErrorMsg('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { identifier, password }
          : { username, email, password };

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        token?: string;
        user?: { uid: string; username: string; email: string };
      };
      if (!resp.ok || !json.ok || !json.user || !json.token) {
        setErrorMsg(json.error || 'Autentikasi gagal.');
        return;
      }
      onAuthenticated(
        {
          uid: json.user.uid,
          username: json.user.username,
          email: json.user.email,
          provider: 'custom',
        },
        json.token
      );
    } catch {
      setErrorMsg('Gagal menghubungi server akun.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    audioEngine.unlock();
    audioEngine.playButtonClick();
    setErrorMsg('');
    setLoading(true);
    try {
      const cred = await signInWithGooglePopup();
      const idToken = await cred.user.getIdToken();
      onAuthenticated(
        {
          uid: cred.user.uid,
          username: cred.user.displayName || cred.user.email?.split('@')[0] || 'Sprinter',
          email: cred.user.email || '',
          provider: 'google',
        },
        idToken
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login Google dibatalkan.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative h-full w-full overflow-y-auto bg-[#080C16] text-slate-100">
      <img
        src={splashHero}
        alt="Runner Dash 3D"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-30"
      />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[#080C16]/75 via-[#080C16]/85 to-[#080C16]" />

      <div className="relative z-10 flex min-h-full w-full items-center justify-center p-2 sm:p-4">
        <div className="w-full max-w-2xl rounded-2xl border border-slate-700/70 bg-slate-900/95 p-3.5 shadow-2xl sm:rounded-3xl sm:p-5">
          <div className="border-b border-slate-800 pb-2 text-center sm:pb-3">
            <div className="font-hud text-[10px] font-bold uppercase tracking-[0.26em] text-sky-400">
              RUNNER DASH 3D
            </div>
            <h1 className="mt-0.5 font-display text-lg font-extrabold tracking-tight text-white sm:text-xl">
              [ {mode === 'login' ? 'LOGIN' : 'DAFTAR AKUN'} ]
            </h1>
          </div>

          <form onSubmit={handleCustomSubmit} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-center sm:gap-5">
            {/* Left column: inputs */}
            <div className="space-y-2.5">
              {mode === 'login' ? (
                <div>
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-300">Email / Username</label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="username atau email@domain.com"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950/90 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="mb-0.5 block text-[11px] font-semibold text-slate-300">Username</label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={24}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Contoh: SprinterPro"
                        className="w-full rounded-xl border border-slate-700 bg-slate-950/90 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[11px] font-semibold text-slate-300">Email</label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@email.com"
                        className="w-full rounded-xl border border-slate-700 bg-slate-950/90 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="mb-0.5 block text-[11px] font-semibold text-slate-300">Password</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/90 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-[11px] text-rose-200">
                  {errorMsg}
                </div>
              )}
            </div>

            {/* Right column: action buttons */}
            <div className="flex flex-col gap-2">
              <button
                type="submit"
                disabled={loading}
                className="flex min-h-[38px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-sky-400 px-4 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-sky-300 disabled:opacity-50"
              >
                {mode === 'login' ? <Lock className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
                <span>{loading ? 'Memproses...' : mode === 'login' ? 'Masuk' : 'Buat Akun Sekarang'}</span>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleLogin}
                className="flex min-h-[38px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-700 disabled:opacity-50"
              >
                <Chrome className="h-3.5 w-3.5 text-amber-400" />
                <span>Masuk dengan Google</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  audioEngine.unlock();
                  audioEngine.playButtonClick();
                  onPlayGuest();
                }}
                className="flex min-h-[38px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-400/20"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Main Langsung (Guest Mode)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setMode(mode === 'login' ? 'register' : 'login');
                }}
                className="pt-0.5 text-center text-[11px] font-semibold text-sky-400 hover:text-sky-300"
              >
                {mode === 'login' ? 'Belum punya akun? Daftar di sini' : 'Sudah punya akun? Masuk di sini'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
