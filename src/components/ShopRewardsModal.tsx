import { useEffect, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  Coins,
  Disc,
  Gift,
  Package,
  Sparkles,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { audioEngine } from '../game/audio';
import { COSMETIC_TRAILS } from '../game/characters';
import {
  DAILY_REWARDS,
  LUCKY_SPIN_SLICES,
  POWERUPS,
  TOPUP_PACKAGES,
} from '../game/progressionData';
import type { AuthSessionUser, PlayerSaveData } from '../game/types';

interface ShopRewardsModalProps {
  save: PlayerSaveData;
  authUser: AuthSessionUser | null;
  authToken: string | null;
  initialTab?: 'shop' | 'rewards' | 'topup';
  onUpdateSave: (next: PlayerSaveData) => void;
  onRequestAuth: () => void;
  onClose: () => void;
}

interface PendingPurchase {
  title: string;
  cost: number;
  onConfirm: () => void;
}

export function ShopRewardsModal({
  save,
  authUser,
  authToken,
  initialTab = 'shop',
  onUpdateSave,
  onRequestAuth,
  onClose,
}: ShopRewardsModalProps) {
  const [tab, setTab] = useState<'shop' | 'rewards' | 'topup'>(initialTab);
  const [confirmItem, setConfirmItem] = useState<PendingPurchase | null>(null);
  const [rewardBanner, setRewardBanner] = useState('');
  const [spinning, setSpinning] = useState(false);

  // DANA Checkout state
  const [selectedPackId, setSelectedPackId] = useState<'pack_starter' | 'pack_turbo' | 'pack_ultimate'>('pack_starter');
  const [gateway, setGateway] = useState<'dana_direct' | 'midtrans_dana' | 'xendit_dana'>('dana_direct');
  const [danaPhone, setDanaPhone] = useState('081234567890');
  const [orderStep, setOrderStep] = useState<{ orderId: string; mode: string; masked: string } | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [paymentMsg, setPaymentMsg] = useState('');
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [gatewayModes, setGatewayModes] = useState<Array<{ id: string; label: string; mode: string }>>([]);

  useEffect(() => {
    fetch('/api/payment/status')
      .then((r) => r.json())
      .then((d: { supportedGateways?: Array<{ id: string; label: string; mode: string }> }) => {
        if (d.supportedGateways) setGatewayModes(d.supportedGateways);
      })
      .catch(() => {});
  }, []);

  const todayKey = new Date().toISOString().slice(0, 10);
  const canClaimDaily = save.lastDailyClaimDate !== todayKey;
  const canSpinToday = save.lastLuckySpinDate !== todayKey;

  const claimDailyReward = () => {
    if (!canClaimDaily) return;
    const nextIdx = save.dailyRewardStreak % DAILY_REWARDS.length;
    const rw = DAILY_REWARDS[nextIdx];
    audioEngine.playReward();
    onUpdateSave({
      ...save,
      coins: save.coins + rw.coins,
      dailyRewardStreak: save.dailyRewardStreak + 1,
      lastDailyClaimDate: todayKey,
      inventory: {
        ...save.inventory,
        reviveTokens: save.inventory.reviveTokens + (rw.reviveTokens || 0),
        xpBoosters: save.inventory.xpBoosters + (rw.xpBoosters || 0),
      },
    });
    setRewardBanner(`Hadiah Harian Hari ke-${rw.day}: ${rw.label} berhasil diklaim!`);
  };

  const spinWheel = () => {
    if (!canSpinToday || spinning) return;
    setSpinning(true);
    audioEngine.playButtonClick();
    window.setTimeout(() => {
      const slice = LUCKY_SPIN_SLICES[Math.floor(Math.random() * LUCKY_SPIN_SLICES.length)];
      audioEngine.playReward();
      onUpdateSave({
        ...save,
        coins: save.coins + slice.coins,
        lastLuckySpinDate: todayKey,
        inventory: {
          ...save.inventory,
          reviveTokens: save.inventory.reviveTokens + (slice.reviveTokens || 0),
          xpBoosters: save.inventory.xpBoosters + (slice.xpBoosters || 0),
        },
      });
      setSpinning(false);
      setRewardBanner(`Lucky Spin berhenti di: ${slice.label}!`);
    }, 900);
  };

  const openMysteryBox = () => {
    if (save.inventory.mysteryBoxes <= 0) return;
    const coins = 250 + Math.floor(Math.random() * 550);
    const bonusRevive = Math.random() < 0.35 ? 1 : 0;
    audioEngine.playReward();
    onUpdateSave({
      ...save,
      coins: save.coins + coins,
      inventory: {
        ...save.inventory,
        mysteryBoxes: save.inventory.mysteryBoxes - 1,
        reviveTokens: save.inventory.reviveTokens + bonusRevive,
      },
    });
    setRewardBanner(`Mystery Box terbuka: +${coins} Koin${bonusRevive ? ' + 1 Revive Token' : ''}!`);
  };

  const openRewardChest = () => {
    if (save.inventory.rewardChests <= 0) return;
    const coins = 550 + Math.floor(Math.random() * 650);
    audioEngine.playReward();
    onUpdateSave({
      ...save,
      coins: save.coins + coins,
      inventory: {
        ...save.inventory,
        rewardChests: save.inventory.rewardChests - 1,
        hoverboardCharges: save.inventory.hoverboardCharges + 2,
      },
    });
    setRewardBanner(`Reward Chest terbuka: +${coins} Koin + 2 Hoverboard!`);
  };

  const startDanaCheckout = async () => {
    if (!authUser || !authToken || authUser.provider === 'guest') {
      onRequestAuth();
      return;
    }
    setPaymentBusy(true);
    setPaymentMsg('');
    try {
      const resp = await fetch('/api/payment/dana/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ packId: selectedPackId, gateway, danaPhone }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        orderId?: string;
        mode?: string;
        danaMaskedPhone?: string;
      };
      if (!resp.ok || !json.ok || !json.orderId) {
        setPaymentMsg(json.error || 'Checkout DANA gagal.');
        return;
      }
      setOrderStep({
        orderId: json.orderId,
        mode: json.mode || 'sandbox_demo',
        masked: json.danaMaskedPhone || danaPhone,
      });
      setPaymentMsg('Order dibuat. Masukkan 6 digit PIN/OTP konfirmasi (sandbox: contoh 123456).');
    } catch {
      setPaymentMsg('Gagal menghubungi server pembayaran.');
    } finally {
      setPaymentBusy(false);
    }
  };

  const verifyDanaCheckout = async () => {
    if (!orderStep || !authToken) return;
    setPaymentBusy(true);
    setPaymentMsg('');
    try {
      const resp = await fetch('/api/payment/dana/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ orderId: orderStep.orderId, authOtp: otpInput }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        coinsCredited?: number;
        grantVip?: 1 | 2 | 3;
        receiptSignature?: string;
      };
      if (!resp.ok || !json.ok) {
        setPaymentMsg(json.error || 'Verifikasi pembayaran gagal.');
        return;
      }
      audioEngine.playReward();
      const nextVip = Math.max(save.vipLevel, json.grantVip || 1) as 0 | 1 | 2 | 3;
      onUpdateSave({
        ...save,
        coins: save.coins + (json.coinsCredited || 0),
        vipLevel: nextVip,
        battlePassPremium: nextVip >= 3 ? true : save.battlePassPremium,
      });
      setPaymentMsg(
        `Top-Up berhasil! +${json.coinsCredited} Koin & VIP ${nextVip} aktif. Resi: ${json.receiptSignature}`
      );
      setOrderStep(null);
      setOtpInput('');
    } catch {
      setPaymentMsg('Gagal memverifikasi transaksi.');
    } finally {
      setPaymentBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-6">
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="font-display text-xl font-extrabold">Toko, Hadiah & Top-Up DANA</h2>
            <p className="text-xs text-slate-400">Power-Up, Kosmetik, Peti Hadiah, Lucky Spin & Gateway Resmi</p>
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
            { id: 'shop', label: 'Toko Power-Up & Kosmetik' },
            { id: 'rewards', label: 'Hadiah Harian & Lucky Spin' },
            { id: 'topup', label: 'VIP & Top-Up DANA' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`min-h-[38px] whitespace-nowrap rounded-xl px-4 py-2 ${
                tab === t.id ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'shop' && (
            <div className="space-y-6">
              <div>
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Power-Up & Item Habis Pakai
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {POWERUPS.map((pw) => {
                    const lvl = pw.id === 'revive_token' ? 1 : save.powerupLevels[pw.id] || 1;
                    const upCost = pw.upgradeBaseCost + (lvl - 1) * 160;
                    return (
                      <div
                        key={pw.id}
                        className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-950/70 p-4"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-2 font-display text-sm font-bold text-white">
                              <Zap className="h-4 w-4" style={{ color: pw.colorHex }} />
                              {pw.name}
                            </span>
                            {!pw.isConsumable && (
                              <span className="font-mono-num text-xs font-bold text-sky-400">Lv.{lvl}</span>
                            )}
                          </div>
                          <p className="mt-1.5 text-xs text-slate-400">{pw.description}</p>
                        </div>
                        <div className="mt-4 flex gap-2">
                          {pw.isConsumable ? (
                            <button
                              type="button"
                              disabled={save.coins < pw.shopPrice}
                              onClick={() =>
                                setConfirmItem({
                                  title: `Beli 1x ${pw.name}`,
                                  cost: pw.shopPrice,
                                  onConfirm: () => {
                                    audioEngine.playReward();
                                    onUpdateSave({
                                      ...save,
                                      coins: save.coins - pw.shopPrice,
                                      inventory: {
                                        ...save.inventory,
                                        hoverboardCharges:
                                          pw.id === 'hoverboard'
                                            ? save.inventory.hoverboardCharges + 1
                                            : save.inventory.hoverboardCharges,
                                        reviveTokens:
                                          pw.id === 'revive_token'
                                            ? save.inventory.reviveTokens + 1
                                            : save.inventory.reviveTokens,
                                      },
                                    });
                                  },
                                })
                              }
                              className="min-h-[38px] flex-1 whitespace-nowrap rounded-xl bg-sky-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-300 disabled:opacity-45"
                            >
                              Beli ({pw.shopPrice} Koin)
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={lvl >= 6 || save.coins < upCost}
                              onClick={() =>
                                setConfirmItem({
                                  title: `Upgrade ${pw.name} ke Lv.${lvl + 1}`,
                                  cost: upCost,
                                  onConfirm: () => {
                                    audioEngine.playReward();
                                    onUpdateSave({
                                      ...save,
                                      coins: save.coins - upCost,
                                      powerupLevels: { ...save.powerupLevels, [pw.id]: lvl + 1 },
                                    });
                                  },
                                })
                              }
                              className="min-h-[38px] flex-1 whitespace-nowrap rounded-xl bg-amber-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-45"
                            >
                              {lvl >= 6 ? 'MAX' : `Upgrade Durasi (${upCost})`}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Toko Kosmetik Jejak Kecepatan (Speed Trail)
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {COSMETIC_TRAILS.map((tr) => {
                    const owned = save.unlockedTrails.includes(tr.id);
                    const equipped = save.selectedTrailId === tr.id;
                    return (
                      <div
                        key={tr.id}
                        className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-950/70 p-4"
                      >
                        <div>
                          <div className="flex items-center gap-2 font-bold text-white">
                            <Sparkles className="h-4 w-4" style={{ color: tr.trailHex }} />
                            <span className="text-sm">{tr.name}</span>
                          </div>
                          <p className="mt-1 text-xs text-slate-400">{tr.description}</p>
                        </div>
                        <button
                          type="button"
                          disabled={!owned && save.coins < tr.price}
                          onClick={() => {
                            if (owned) {
                              onUpdateSave({ ...save, selectedTrailId: tr.id });
                            } else {
                              setConfirmItem({
                                title: `Beli Kosmetik ${tr.name}`,
                                cost: tr.price,
                                onConfirm: () => {
                                  audioEngine.playReward();
                                  onUpdateSave({
                                    ...save,
                                    coins: save.coins - tr.price,
                                    unlockedTrails: [...save.unlockedTrails, tr.id],
                                    selectedTrailId: tr.id,
                                  });
                                },
                              });
                            }
                          }}
                          className="mt-4 min-h-[36px] whitespace-nowrap rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-45"
                        >
                          {equipped ? 'Dipakai' : owned ? 'Pasang' : `Beli (${tr.price})`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'rewards' && (
            <div className="space-y-5">
              {rewardBanner && (
                <div className="flex items-center gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-sm font-semibold text-emerald-200">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  <span>{rewardBanner}</span>
                </div>
              )}

              {/* Daily Login Rewards */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarCheck className="h-5 w-5 text-sky-400" />
                    <div>
                      <h3 className="font-display text-base font-bold">Hadiah Login Harian (7 Hari)</h3>
                      <p className="text-xs text-slate-400">Streak aktif: {save.dailyRewardStreak} hari</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canClaimDaily}
                    onClick={claimDailyReward}
                    className="min-h-[40px] whitespace-nowrap rounded-xl bg-sky-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-300 disabled:opacity-45"
                  >
                    {canClaimDaily ? 'Klaim Hadiah Hari Ini' : 'Sudah Diklaim Hari Ini'}
                  </button>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                  {DAILY_REWARDS.map((d, idx) => {
                    const activeDay = save.dailyRewardStreak % 7;
                    const claimed = idx < activeDay || (!canClaimDaily && idx === (activeDay + 6) % 7);
                    return (
                      <div
                        key={d.day}
                        className={`rounded-xl border p-2.5 text-center text-xs ${
                          idx === activeDay && canClaimDaily
                            ? 'border-sky-400 bg-sky-500/15'
                            : claimed
                            ? 'border-emerald-500/40 bg-emerald-500/10'
                            : 'border-slate-800 bg-slate-900/80'
                        }`}
                      >
                        <div className="font-bold text-slate-300">Hari {d.day}</div>
                        <div className="mt-1 font-semibold text-amber-300">{d.label}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Lucky Spin + Mystery Box + Reward Chest */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="flex items-center gap-2 font-display text-base font-bold text-white">
                    <Disc className={`h-5 w-5 text-amber-400 ${spinning ? 'animate-spin' : ''}`} />
                    <span>Lucky Spin Harian</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Putar roda keberuntungan untuk jackpot hingga 1.000 koin atau item langka.
                  </p>
                  <button
                    type="button"
                    disabled={!canSpinToday || spinning}
                    onClick={spinWheel}
                    className="mt-4 min-h-[42px] w-full whitespace-nowrap rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-45"
                  >
                    {spinning ? 'Memutar Roda...' : canSpinToday ? 'Putar Lucky Spin Gratis' : 'Kembali Besok'}
                  </button>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-display text-base font-bold text-white">
                      <Package className="h-5 w-5 text-purple-400" />
                      Mystery Box
                    </span>
                    <span className="font-mono-num text-xs font-bold text-purple-300">
                      x{save.inventory.mysteryBoxes}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Berisi koin acak & peluang mendapatkan Revive Token tambahan.
                  </p>
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      disabled={save.inventory.mysteryBoxes <= 0}
                      onClick={openMysteryBox}
                      className="min-h-[40px] flex-1 whitespace-nowrap rounded-xl bg-purple-500 px-3 py-2 text-xs font-extrabold text-white hover:bg-purple-400 disabled:opacity-45"
                    >
                      Buka Kotak
                    </button>
                    <button
                      type="button"
                      disabled={save.coins < 300}
                      onClick={() =>
                        onUpdateSave({
                          ...save,
                          coins: save.coins - 300,
                          inventory: { ...save.inventory, mysteryBoxes: save.inventory.mysteryBoxes + 1 },
                        })
                      }
                      className="min-h-[40px] whitespace-nowrap rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-slate-700 disabled:opacity-45"
                    >
                      Beli (300)
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-display text-base font-bold text-white">
                      <Gift className="h-5 w-5 text-emerald-400" />
                      Reward Chest
                    </span>
                    <span className="font-mono-num text-xs font-bold text-emerald-300">
                      x{save.inventory.rewardChests}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Peti premium berisi ratusan koin + 2 Hoverboard siap pakai.
                  </p>
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      disabled={save.inventory.rewardChests <= 0}
                      onClick={openRewardChest}
                      className="min-h-[40px] flex-1 whitespace-nowrap rounded-xl bg-emerald-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-45"
                    >
                      Buka Peti
                    </button>
                    <button
                      type="button"
                      disabled={save.coins < 600}
                      onClick={() =>
                        onUpdateSave({
                          ...save,
                          coins: save.coins - 600,
                          inventory: { ...save.inventory, rewardChests: save.inventory.rewardChests + 1 },
                        })
                      }
                      className="min-h-[40px] whitespace-nowrap rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-slate-700 disabled:opacity-45"
                    >
                      Beli (600)
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'topup' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-7">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Pilih Paket Top-Up Koin & VIP
                </h3>
                {TOPUP_PACKAGES.map((pk) => (
                  <button
                    key={pk.id}
                    type="button"
                    onClick={() => setSelectedPackId(pk.id)}
                    className={`flex w-full items-center justify-between rounded-2xl border p-4 text-left transition ${
                      selectedPackId === pk.id
                        ? 'border-sky-400 bg-sky-400/10'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="font-display text-base font-bold text-white">{pk.name}</div>
                      <div className="text-xs text-slate-400">{pk.tagline}</div>
                    </div>
                    <div className="text-right font-mono-num">
                      <div className="text-sm font-extrabold text-amber-300">
                        Rp {pk.priceIdr.toLocaleString('id-ID')}
                      </div>
                      <div className="text-[11px] text-emerald-400">
                        +{(pk.coins + pk.bonusCoins).toLocaleString('id-ID')} Koin
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-950/75 p-4 lg:col-span-5">
                <div className="flex items-center gap-2 font-display text-base font-bold text-white">
                  <Wallet className="h-5 w-5 text-sky-400" />
                  <span>Checkout DANA</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Status VIP Anda: <strong className="text-amber-300">VIP {save.vipLevel}</strong>
                </p>

                <div className="mt-3 space-y-3 text-xs">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-300">Gateway Pembayaran</label>
                    <select
                      value={gateway}
                      onChange={(e) => setGateway(e.target.value as typeof gateway)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                    >
                      <option value="dana_direct">DANA Official SNAP API</option>
                      <option value="midtrans_dana">Midtrans (DANA)</option>
                      <option value="xendit_dana">Xendit E-Wallet (DANA)</option>
                    </select>
                    {gatewayModes.length > 0 && (
                      <div className="mt-1 text-[11px] text-slate-400">
                        Mode aktif:{' '}
                        {gatewayModes.find((g) => g.id === gateway)?.mode === 'live_api'
                          ? 'Live Production Gateway'
                          : 'Sandbox Demo (Masukkan 6 digit OTP untuk uji coba)'}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-300">Nomor DANA</label>
                    <input
                      type="tel"
                      value={danaPhone}
                      onChange={(e) => setDanaPhone(e.target.value)}
                      placeholder="081234567890"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                    />
                  </div>

                  {!orderStep ? (
                    <button
                      type="button"
                      disabled={paymentBusy}
                      onClick={startDanaCheckout}
                      className="min-h-[42px] w-full whitespace-nowrap rounded-xl bg-sky-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-300 disabled:opacity-45"
                    >
                      {paymentBusy ? 'Memproses...' : 'Buat Transaksi DANA'}
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-xl border border-sky-400/35 bg-sky-500/10 p-3">
                      <div className="font-mono-num text-[11px] text-sky-300">
                        Order: {orderStep.orderId} · {orderStep.masked}
                      </div>
                      <input
                        type="text"
                        maxLength={6}
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value)}
                        placeholder="6 digit kode (contoh: 123456)"
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-center font-mono-num text-sm tracking-widest text-white"
                      />
                      <button
                        type="button"
                        disabled={paymentBusy}
                        onClick={verifyDanaCheckout}
                        className="min-h-[40px] w-full whitespace-nowrap rounded-xl bg-emerald-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-300"
                      >
                        Verifikasi & Klaim Koin
                      </button>
                    </div>
                  )}

                  {paymentMsg && (
                    <div className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200">
                      {paymentMsg}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Purchase Confirmation Dialog */}
      {confirmItem && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-5 text-center shadow-2xl">
            <h3 className="font-display text-lg font-extrabold text-white">Konfirmasi Pembelian</h3>
            <p className="mt-1.5 text-xs text-slate-300">{confirmItem.title}</p>
            <div className="mt-3 font-mono-num text-lg font-extrabold text-amber-300">
              {confirmItem.cost.toLocaleString('id-ID')} Koin
            </div>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmItem(null)}
                className="min-h-[40px] flex-1 rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  confirmItem.onConfirm();
                  setConfirmItem(null);
                }}
                className="min-h-[40px] flex-1 rounded-xl bg-sky-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-300"
              >
                Ya, Beli Sekarang
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
