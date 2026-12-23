import { useEffect, useRef, useState } from 'react';
import { Coins, Dices, Flame, RotateCw, ShieldAlert, Sparkles, X } from 'lucide-react';
import { audioEngine } from '../game/audio';
import type { PlayerSaveData } from '../game/types';

interface ArcadeHallModalProps {
  save: PlayerSaveData;
  onUpdateSave: (next: PlayerSaveData) => void;
  onArcadePlayed: () => void;
  onClose: () => void;
}

type TileSymbolId = 'dragon_red' | 'dragon_green' | 'white_jade' | 'lantern' | 'bamboo' | 'wan' | 'wild' | 'scatter';

interface SlotCell {
  uid: number;
  symbol: TileSymbolId;
  gold: boolean;
  shattering?: boolean;
  dropping?: boolean;
}

interface SymbolDef {
  id: TileSymbolId;
  glyph: string;
  label: string;
  bg: string;
  shardColor: string;
  pay3: number;
  pay4: number;
  pay5: number;
}

const SYMBOL_DEFS: Record<TileSymbolId, SymbolDef> = {
  dragon_red: {
    id: 'dragon_red',
    glyph: '🀄',
    label: 'Naga',
    bg: 'bg-gradient-to-b from-rose-900 to-red-950 border-rose-400/75',
    shardColor: '#FB7185',
    pay3: 2.2,
    pay4: 5.5,
    pay5: 12,
  },
  dragon_green: {
    id: 'dragon_green',
    glyph: '🀅',
    label: 'Giok',
    bg: 'bg-gradient-to-b from-emerald-800 to-emerald-950 border-emerald-400/75',
    shardColor: '#34D399',
    pay3: 1.8,
    pay4: 4.2,
    pay5: 9,
  },
  white_jade: {
    id: 'white_jade',
    glyph: '🀆',
    label: 'Putih',
    bg: 'bg-gradient-to-b from-slate-700 to-slate-900 border-sky-300/75',
    shardColor: '#7DD3FC',
    pay3: 1.4,
    pay4: 3.0,
    pay5: 6.5,
  },
  lantern: {
    id: 'lantern',
    glyph: '🏮',
    label: 'Lampion',
    bg: 'bg-gradient-to-b from-orange-800 to-amber-950 border-orange-400/75',
    shardColor: '#FB923C',
    pay3: 1.1,
    pay4: 2.4,
    pay5: 5,
  },
  bamboo: {
    id: 'bamboo',
    glyph: '🀐',
    label: 'Bambu',
    bg: 'bg-gradient-to-b from-teal-800 to-teal-950 border-teal-400/70',
    shardColor: '#2DD4BF',
    pay3: 0.85,
    pay4: 1.7,
    pay5: 3.6,
  },
  wan: {
    id: 'wan',
    glyph: '🀇',
    label: 'Koin',
    bg: 'bg-gradient-to-b from-indigo-800 to-slate-950 border-indigo-400/70',
    shardColor: '#818CF8',
    pay3: 0.7,
    pay4: 1.4,
    pay5: 3.0,
  },
  wild: {
    id: 'wild',
    glyph: '🌟',
    label: 'WILD',
    bg: 'bg-gradient-to-b from-amber-400/90 to-yellow-600/90 border-yellow-200 text-slate-950',
    shardColor: '#FDE047',
    pay3: 0,
    pay4: 0,
    pay5: 0,
  },
  scatter: {
    id: 'scatter',
    glyph: '🐉',
    label: 'SKETER',
    bg: 'bg-gradient-to-b from-red-600/90 via-amber-600/90 to-yellow-500/85 border-yellow-200',
    shardColor: '#FACC15',
    pay3: 0,
    pay4: 0,
    pay5: 0,
  },
};

const REGULAR_SYMBOLS: TileSymbolId[] = ['dragon_red', 'dragon_green', 'white_jade', 'lantern', 'bamboo', 'wan'];
const CASCADE_MULTS_NORMAL = [1, 2, 3, 5];
const CASCADE_MULTS_FREE = [2, 4, 6, 10];

const WHEEL_PRIZES = [
  { label: '+120 Koin', coins: 120, free: 0, scatter: false, color: 'border-sky-400 bg-sky-500/20 text-sky-200' },
  { label: '🐉 SKETER +3 FS', coins: 220, free: 3, scatter: true, color: 'border-yellow-300 bg-gradient-to-br from-red-600/60 to-amber-500/50 text-yellow-100' },
  { label: '+80 Koin', coins: 80, free: 0, scatter: false, color: 'border-emerald-400 bg-emerald-500/20 text-emerald-200' },
  { label: '+350 Pecah!', coins: 350, free: 0, scatter: false, color: 'border-amber-400 bg-amber-500/25 text-amber-200' },
  { label: '+180 Koin', coins: 180, free: 0, scatter: false, color: 'border-purple-400 bg-purple-500/20 text-purple-200' },
  { label: '🐉 JACKPOT +800', coins: 800, free: 2, scatter: true, color: 'border-yellow-300 bg-yellow-400/35 text-yellow-100' },
];

let nextCellUid = 1;

function pickRandomCell(col: number, allowGold: boolean, isFreeMode: boolean, dropping = false): SlotCell {
  const r = Math.random();
  let symbol: TileSymbolId;
  const scatterChance = isFreeMode ? 0.085 : 0.105;
  const wildChance = isFreeMode ? 0.07 : 0.04;
  if (r < scatterChance) symbol = 'scatter';
  else if (r < scatterChance + wildChance) symbol = 'wild';
  else if (r < 0.25) symbol = 'dragon_red';
  else if (r < 0.38) symbol = 'dragon_green';
  else if (r < 0.53) symbol = 'white_jade';
  else if (r < 0.68) symbol = 'lantern';
  else if (r < 0.84) symbol = 'bamboo';
  else symbol = 'wan';

  const isMiddleCol = col >= 1 && col <= 3;
  const canGold = allowGold && isMiddleCol && symbol !== 'scatter' && symbol !== 'wild';
  const gold = canGold && Math.random() < (isFreeMode ? 0.34 : 0.24);
  return { uid: nextCellUid++, symbol, gold, dropping };
}

function createInitialGrid(cols: number, rows: number, isFreeMode = false): SlotCell[][] {
  return Array.from({ length: cols }, (_, c) =>
    Array.from({ length: rows }, () => pickRandomCell(c, true, isFreeMode, false))
  );
}

// Ways win evaluator for 5x4 Mahjong Slot (left-to-right consecutive columns >= 3)
function evaluateWaysWin(grid: SlotCell[][], bet: number, mult: number) {
  const matched = new Set<string>();
  let roundWin = 0;
  const matchedNames: string[] = [];

  for (const sym of REGULAR_SYMBOLS) {
    let colsConsec = 0;
    let ways = 1;
    const coords: Array<[number, number]> = [];
    for (let c = 0; c < grid.length; c += 1) {
      const hits: number[] = [];
      for (let r = 0; r < grid[c].length; r += 1) {
        const cellSym = grid[c][r].symbol;
        if (cellSym === sym || cellSym === 'wild') {
          hits.push(r);
        }
      }
      if (hits.length === 0) break;
      colsConsec += 1;
      ways *= hits.length;
      hits.forEach((r) => coords.push([c, r]));
    }
    if (colsConsec >= 3) {
      const def = SYMBOL_DEFS[sym];
      const basePay = colsConsec >= 5 ? def.pay5 : colsConsec === 4 ? def.pay4 : def.pay3;
      const winAmt = Math.round(bet * basePay * Math.min(6, ways) * 0.45 * mult);
      roundWin += winAmt;
      coords.forEach(([c, r]) => matched.add(`${c},${r}`));
      matchedNames.push(def.label);
    }
  }

  return { matched, roundWin, matchedNames };
}

// Evaluator for 3x3 Mini Slot (rows, diagonals, or 4+ cluster)
function evaluateMini3x3Win(grid: SlotCell[][], bet: number, mult: number) {
  const matched = new Set<string>();
  let roundWin = 0;
  const matchedNames: string[] = [];

  // Rows + Diagonals (3 consecutive on 3x3)
  const lines: Array<Array<[number, number]>> = [
    [[0, 0], [1, 0], [2, 0]],
    [[0, 1], [1, 1], [2, 1]],
    [[0, 2], [1, 2], [2, 2]],
    [[0, 0], [1, 1], [2, 2]],
    [[0, 2], [1, 1], [2, 0]],
  ];

  for (const sym of REGULAR_SYMBOLS) {
    for (const line of lines) {
      const ok = line.every(([c, r]) => grid[c][r].symbol === sym || grid[c][r].symbol === 'wild');
      if (ok) {
        const def = SYMBOL_DEFS[sym];
        roundWin += Math.round(bet * def.pay3 * mult * 0.95);
        line.forEach(([c, r]) => matched.add(`${c},${r}`));
        if (!matchedNames.includes(def.label)) matchedNames.push(def.label);
      }
    }
    // Cluster 4+ anywhere
    const allCoords: Array<[number, number]> = [];
    for (let c = 0; c < 3; c += 1) {
      for (let r = 0; r < 3; r += 1) {
        if (grid[c][r].symbol === sym || grid[c][r].symbol === 'wild') allCoords.push([c, r]);
      }
    }
    if (allCoords.length >= 4) {
      const def = SYMBOL_DEFS[sym];
      roundWin += Math.round(bet * def.pay4 * mult * 0.65);
      allCoords.forEach(([c, r]) => matched.add(`${c},${r}`));
      if (!matchedNames.includes(def.label)) matchedNames.push(def.label);
    }
  }

  return { matched, roundWin, matchedNames };
}

function ShatterParticles({ color }: { color: string }) {
  const dirs = [
    { tx: '-26px', ty: '-26px' },
    { tx: '26px', ty: '-24px' },
    { tx: '-24px', ty: '24px' },
    { tx: '26px', ty: '26px' },
  ];
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible">
      {dirs.map((d, i) => (
        <span
          key={i}
          className="slot-shard absolute h-2.5 w-2.5 rounded-sm border border-white/70"
          style={{
            backgroundColor: color,
            ['--tx' as string]: d.tx,
            ['--ty' as string]: d.ty,
          }}
        />
      ))}
    </div>
  );
}

export function ArcadeHallModal({ save, onUpdateSave, onArcadePlayed, onClose }: ArcadeHallModalProps) {
  const [tab, setTab] = useState<'mahjong' | 'mini3x3' | 'wheel_dice'>('mahjong');
  const [bet, setBet] = useState<50 | 100 | 200>(50);
  const [spinning, setSpinning] = useState(false);
  const [freeSpins, setFreeSpins] = useState(0);

  // 5x4 Mahjong Slot State
  const [grid5x4, setGrid5x4] = useState<SlotCell[][]>(() => createInitialGrid(5, 4, false));
  const [cascadeIdx, setCascadeIdx] = useState(0);
  const [spinWin, setSpinWin] = useState(0);
  const [revealedCols, setRevealedCols] = useState(5);

  // 3x3 Mini Slot State (inherits identical Pecah & Sketer Naga mechanics!)
  const [grid3x3, setGrid3x3] = useState<SlotCell[][]>(() => createInitialGrid(3, 3, false));
  const [miniCascadeIdx, setMiniCascadeIdx] = useState(0);
  const [miniSpinWin, setMiniSpinWin] = useState(0);

  // Wheel & Dice Mini State (with Pecah burst + Sketer Naga trigger!)
  const [wheelIdx, setWheelIdx] = useState<number | null>(null);
  const [wheelShatter, setWheelShatter] = useState(false);
  const [diceVal, setDiceVal] = useState<[number, number]>([6, 6]);
  const [dicePick, setDicePick] = useState<'kecil' | 'besar' | 'kembar'>('besar');
  const [diceShatter, setDiceShatter] = useState(false);

  // Shared Dragon Scatter Celebration Overlay
  const [dragonBanner, setDragonBanner] = useState<{
    scatters: number;
    freeAdded: number;
    bonusCoins: number;
    label: string;
  } | null>(null);
  const [winBanner, setWinBanner] = useState<'big' | 'super' | null>(null);
  const [msg, setMsg] = useState('Putar Slot Mahjong! Pecah beruntun x5 & 3+ 🐉 SKETER NAGA = 10 Free Spin!');

  const timersRef = useRef<number[]>([]);
  const saveRef = useRef(save);
  saveRef.current = save;

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  };

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const grantCoinsAndNotify = (deltaCoins: number, totalEarnedDelta: number) => {
    const cur = saveRef.current;
    onUpdateSave({
      ...cur,
      coins: Math.max(0, cur.coins + deltaCoins),
      totalCoinsEarned: cur.totalCoinsEarned + Math.max(0, totalEarnedDelta),
    });
    onArcadePlayed();
  };

  const triggerDragonScatterFx = (scatters: number, freeAdded: number, bonusCoins: number, label: string) => {
    audioEngine.playDragonScatter();
    setDragonBanner({ scatters, freeAdded, bonusCoins, label });
    schedule(() => setDragonBanner(null), 2600);
  };

  const runCascadeLoop = (
    mode: '5x4' | '3x3',
    currentGrid: SlotCell[][],
    stepIdx: number,
    runningWin: number,
    isFreeMode: boolean,
    pendingFreeCount: number
  ) => {
    const multLadder = isFreeMode ? CASCADE_MULTS_FREE : CASCADE_MULTS_NORMAL;
    const mult = multLadder[Math.min(stepIdx, multLadder.length - 1)];
    const evalRes =
      mode === '5x4' ? evaluateWaysWin(currentGrid, bet, mult) : evaluateMini3x3Win(currentGrid, bet, mult);

    if (evalRes.matched.size === 0) {
      // Check Dragon Scatters across whole board!
      let scatterCount = 0;
      currentGrid.forEach((col) =>
        col.forEach((cell) => {
          if (cell.symbol === 'scatter') scatterCount += 1;
        })
      );

      let addedFree = 0;
      let scatterBonus = 0;
      if (scatterCount >= 3) {
        addedFree = scatterCount >= 5 ? 15 : scatterCount === 4 ? 12 : 10;
        scatterBonus = bet * scatterCount;
        triggerDragonScatterFx(
          scatterCount,
          addedFree,
          scatterBonus,
          `🐉 SKETER NAGA x${scatterCount}! +${addedFree} Free Spin & +${scatterBonus} Koin!`
        );
      }

      const finalWin = runningWin + scatterBonus;
      if (finalWin > 0) {
        grantCoinsAndNotify(finalWin, finalWin);
        if (addedFree === 0) {
          if (finalWin >= 800) {
            audioEngine.playSuperWin();
            setWinBanner('super');
            schedule(() => setWinBanner(null), 3200);
          } else if (finalWin >= 300) {
            audioEngine.playBigWin();
            setWinBanner('big');
            schedule(() => setWinBanner(null), 2800);
          } else {
            audioEngine.playReward();
          }
        }
      } else {
        onArcadePlayed();
      }
      setFreeSpins(pendingFreeCount + addedFree);

      if (addedFree > 0) {
        setMsg(`🐉 SKETER NAGA ${scatterCount}x! +${addedFree} Free Spin & Total +${finalWin} Koin!`);
      } else if (finalWin > 0) {
        setMsg(`💥 PECAH COMBO! Total Menang +${finalWin} Koin (Pengali x${mult})!`);
      } else if (scatterCount === 2) {
        setMsg('⚡ Hampir! 2 🐉 Sketer Naga muncul — butuh 3 Sketer untuk Free Spin!');
      } else {
        setMsg('Putar lagi! Ubin Emas yang pecah langsung berubah menjadi WILD!');
      }
      setSpinning(false);
      return;
    }

    // 1) Mark matched tiles as shattering ("Efek Pecah")
    audioEngine.playTileShatter(stepIdx + 1);
    const nextTotalWin = runningWin + evalRes.roundWin;
    if (mode === '5x4') {
      setCascadeIdx(stepIdx);
      setSpinWin(nextTotalWin);
    } else {
      setMiniCascadeIdx(stepIdx);
      setMiniSpinWin(nextTotalWin);
    }
    setMsg(`💥 PECAH x${mult}! ${evalRes.matchedNames.slice(0, 2).join(' + ')} (+${evalRes.roundWin} Koin)`);

    const shatteredGrid = currentGrid.map((col, c) =>
      col.map((cell, r) => (evalRes.matched.has(`${c},${r}`) ? { ...cell, shattering: true } : cell))
    );
    if (mode === '5x4') setGrid5x4(shatteredGrid);
    else setGrid3x3(shatteredGrid);

    // 2) Tumble gravity drop + Gold->Wild conversion + New random top tiles
    schedule(() => {
      const rows = currentGrid[0].length;
      const tumbledGrid: SlotCell[][] = shatteredGrid.map((col, c) => {
        const survivors: SlotCell[] = [];
        for (let r = 0; r < rows; r += 1) {
          const cell = col[r];
          const isMatch = evalRes.matched.has(`${c},${r}`);
          if (isMatch) {
            // Gold-plated tile transforms into WILD instead of disappearing!
            if (cell.gold) {
              survivors.push({
                uid: nextCellUid++,
                symbol: 'wild',
                gold: false,
                dropping: true,
              });
            }
          } else {
            survivors.push({ ...cell, dropping: false, shattering: false });
          }
        }
        const missing = rows - survivors.length;
        const freshTop = Array.from({ length: missing }, () => pickRandomCell(c, true, isFreeMode, true));
        return [...freshTop, ...survivors];
      });

      if (mode === '5x4') setGrid5x4(tumbledGrid);
      else setGrid3x3(tumbledGrid);

      schedule(() => {
        runCascadeLoop(mode, tumbledGrid, stepIdx + 1, nextTotalWin, isFreeMode, pendingFreeCount);
      }, 280);
    }, 360);
  };

  const spinMahjongSlot = () => {
    if (spinning) return;
    audioEngine.unlock();
    const isFree = freeSpins > 0;
    if (!isFree && save.coins < bet) {
      audioEngine.playHit();
      setMsg('Koin kurang! Tekan tombol "+150 Koin Gratis" di sebelah kanan.');
      return;
    }

    setSpinning(true);
    setDragonBanner(null);
    setCascadeIdx(0);
    setSpinWin(0);
    setRevealedCols(0);

    const nextFree = isFree ? freeSpins - 1 : freeSpins;
    if (!isFree) {
      onUpdateSave({ ...save, coins: save.coins - bet });
    }
    setFreeSpins(nextFree);
    setMsg(isFree ? '🐉 FREE SPIN AKTIF! Pengali Mulai x2!' : 'Memutar 5 Gulungan Mahjong Naga...');

    const freshGrid = createInitialGrid(5, 4, isFree);
    setGrid5x4(freshGrid.map((col) => col.map((cell) => ({ ...cell, dropping: true }))));

    // Staggered slot reel reveal 1..5
    for (let c = 0; c < 5; c += 1) {
      schedule(() => {
        audioEngine.playReelStop(c);
        setRevealedCols(c + 1);
      }, 95 + c * 90);
    }

    schedule(() => {
      runCascadeLoop('5x4', freshGrid, 0, 0, isFree, nextFree);
    }, 620);
  };

  const spinMini3x3Slot = () => {
    if (spinning) return;
    audioEngine.unlock();
    const isFree = freeSpins > 0;
    if (!isFree && save.coins < bet) {
      audioEngine.playHit();
      setMsg('Koin kurang! Tekan "+150 Koin Gratis" untuk lanjut main.');
      return;
    }

    setSpinning(true);
    setDragonBanner(null);
    setMiniCascadeIdx(0);
    setMiniSpinWin(0);

    const nextFree = isFree ? freeSpins - 1 : freeSpins;
    if (!isFree) {
      onUpdateSave({ ...save, coins: save.coins - bet });
    }
    setFreeSpins(nextFree);
    setMsg('Memutar Mini Slot 3x3 Efek Pecah & Sketer Naga...');

    const freshGrid = createInitialGrid(3, 3, isFree);
    setGrid3x3(freshGrid.map((col) => col.map((cell) => ({ ...cell, dropping: true }))));
    audioEngine.playReelStop(1);

    schedule(() => {
      audioEngine.playReelStop(3);
      runCascadeLoop('3x3', freshGrid, 0, 0, isFree, nextFree);
    }, 360);
  };

  const spinWheelMini = () => {
    if (spinning) return;
    audioEngine.unlock();
    const cost = 50;
    if (save.coins < cost) {
      audioEngine.playCoin();
      onUpdateSave({ ...save, coins: save.coins + 150 });
      setMsg('Bonus hiburan gratis +150 koin game!');
      return;
    }
    setSpinning(true);
    setWheelShatter(false);
    audioEngine.playReelStop(0);
    schedule(() => {
      const picked = Math.floor(Math.random() * WHEEL_PRIZES.length);
      const prize = WHEEL_PRIZES[picked];
      setWheelIdx(picked);
      setWheelShatter(true);
      audioEngine.playTileShatter(2);
      if (prize.scatter) {
        triggerDragonScatterFx(3, prize.free, prize.coins, `🐉 RODA SKETER NAGA! ${prize.label}!`);
      } else {
        audioEngine.playReward();
      }
      setFreeSpins((f) => f + prize.free);
      setMsg(`💥 Roda Pecah di ${prize.label}!`);
      grantCoinsAndNotify(-cost + prize.coins, prize.coins);
      schedule(() => setWheelShatter(false), 450);
      setSpinning(false);
    }, 420);
  };

  const rollDiceMini = () => {
    if (spinning) return;
    audioEngine.unlock();
    if (save.coins < bet) {
      audioEngine.playHit();
      setMsg('Koin game kurang! Tekan "+150 Koin Gratis".');
      return;
    }
    setSpinning(true);
    setDiceShatter(false);
    audioEngine.playReelStop(2);
    schedule(() => {
      const d1 = 1 + Math.floor(Math.random() * 6);
      const d2 = 1 + Math.floor(Math.random() * 6);
      setDiceVal([d1, d2]);
      const sum = d1 + d2;
      const isDouble = d1 === d2;
      let win = 0;
      if (dicePick === 'kembar' && isDouble) win = bet * 4;
      else if (dicePick === 'kecil' && sum <= 6) win = bet * 2;
      else if (dicePick === 'besar' && sum >= 8) win = bet * 2;

      if (d1 === 6 && d2 === 6) {
        win += bet * 3;
        setDiceShatter(true);
        setFreeSpins((f) => f + 3);
        triggerDragonScatterFx(3, 3, win, `🐉 DADU KEMBAR 6-6 SKETER NAGA! +3 Free Spin & +${win} Koin!`);
        setMsg(`🐉 KEMBAR 6-6 SKETER NAGA! +${win} Koin & +3 Free Spin!`);
      } else if (win > 0) {
        setDiceShatter(true);
        audioEngine.playTileShatter(2);
        setMsg(`💥 Dadu Pecah ${d1}+${d2}=${sum}! Menang +${win} Koin!`);
      } else {
        setMsg(`Dadu ${d1}+${d2}=${sum}. Coba tebak lagi!`);
      }
      grantCoinsAndNotify(-bet + win, win);
      schedule(() => setDiceShatter(false), 450);
      setSpinning(false);
    }, 340);
  };

  const activeMultLadder = freeSpins > 0 ? CASCADE_MULTS_FREE : CASCADE_MULTS_NORMAL;
  const activeLadderIdx = tab === 'mahjong' ? cascadeIdx : miniCascadeIdx;

  return (
    <div className="hud-safe-modal absolute inset-0 z-40 overflow-y-auto bg-slate-950/94">
      <div className="relative mx-auto flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-amber-400/55 bg-gradient-to-b from-[#130816] via-[#091815] to-[#050e12] shadow-2xl">
        {/* DRAMATIC DRAGON SCATTER OVERLAY */}
        {dragonBanner && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-slate-950/65 px-4">
            <div className="dragon-scatter-pulse flex max-w-md flex-col items-center rounded-2xl border-2 border-yellow-300 bg-gradient-to-br from-red-700/95 via-amber-600/95 to-yellow-500/95 px-5 py-4 text-center shadow-2xl">
              <div className="flex items-center gap-2 text-3xl">
                <span>🐉</span>
                <Flame className="h-7 w-7 text-yellow-200" />
                <span>🐉</span>
              </div>
              <div className="font-display mt-1 text-base font-black uppercase tracking-wide text-white sm:text-xl">
                SKETER NAGA {dragonBanner.scatters}x!
              </div>
              <div className="mt-1 text-xs font-extrabold text-yellow-100">{dragonBanner.label}</div>
            </div>
          </div>
        )}

        {/* BIG WIN / SUPER WIN CELEBRATION OVERLAY */}
        {winBanner && (
          <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-slate-950/75 px-4 animate-pulse">
            <div className={`flex max-w-lg flex-col items-center rounded-3xl border-4 ${winBanner === 'super' ? 'border-yellow-200 bg-gradient-to-br from-amber-600 via-yellow-500 to-rose-600' : 'border-amber-300 bg-gradient-to-br from-indigo-900 via-purple-800 to-amber-600'} px-8 py-6 text-center shadow-2xl`}>
              <div className="font-display text-4xl sm:text-6xl font-black text-yellow-100 tracking-wider drop-shadow-lg">
                {winBanner === 'super' ? '🚀 SUPER WIN!! 🚀' : '🔥 BIG WIN! 🔥'}
              </div>
              <div className="mt-2 text-base sm:text-xl font-extrabold text-white">
                {winBanner === 'super' ? 'JACKPOT MAHJONG NAGA KASINO ASLI!' : 'LUAR BIASA! KEMENANGAN BESAR BERUNTUN!'}
              </div>
            </div>
          </div>
        )}

        {/* SLOT GAME LOGO BANNER */}
        <div className="mx-3 mt-2 flex items-center justify-between rounded-xl border border-amber-400/40 bg-gradient-to-r from-amber-500/20 via-yellow-500/30 to-rose-500/20 px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🎰</span>
            <div>
              <div className="font-display text-xs sm:text-sm font-black text-amber-300 tracking-wider">
                MAHJONG DRAGON SLOT &amp; ARCADE KASINO
              </div>
              <div className="text-[9px] font-bold text-yellow-200">
                Resmi • Efek Pecah Cascade • Sketer Naga • Big Win &amp; Super Win Audio Dubbing
              </div>
            </div>
          </div>
          <span className="hidden sm:inline-block rounded-lg bg-yellow-400/20 px-2 py-1 text-[10px] font-black text-yellow-300 border border-yellow-400/40">
            RNG VERIFIED
          </span>
        </div>

        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-400/25 bg-gradient-to-r from-rose-950/90 via-emerald-950/90 to-slate-950/90 px-3 py-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-yellow-300/40 bg-amber-400/20 text-base">
              🐉
            </div>
            <div>
              <h2 className="font-display text-xs font-black text-amber-300 sm:text-sm">
                SLOT MAHJONG NAGA • EFEK PECAH &amp; SKETER
              </h2>
              <p className="flex items-center gap-1 text-[9px] font-bold text-emerald-200 sm:text-[10px]">
                <ShieldAlert className="h-3 w-3 text-emerald-400" />
                Koin Game Saja (Random RNG) — Semua Game Mini Punya Efek Pecah &amp; Sketer!
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {save.coins < 200 && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playCoin();
                  onUpdateSave({ ...save, coins: save.coins + 150 });
                  setMsg('Bonus hiburan +150 koin game ditambahkan!');
                }}
                className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2 py-1 text-[10px] font-black text-emerald-200 active:scale-95"
              >
                +150 Gratis
              </button>
            )}
            <div className="font-mono-num flex items-center gap-1 rounded-xl border border-amber-400/40 bg-amber-400/15 px-2.5 py-1 text-xs font-black text-amber-300">
              <Coins className="h-3.5 w-3.5" />
              {save.coins.toLocaleString('id-ID')}
            </div>
            <button
              type="button"
              onClick={() => {
                audioEngine.playButtonClick();
                onClose();
              }}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mode Tabs & Bet Selector */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950/60 px-3 py-1.5">
          <div className="flex items-center gap-1 overflow-x-auto">
            {[
              { id: 'mahjong' as const, label: 'Slot Mahjong 5x4', icon: Sparkles },
              { id: 'mini3x3' as const, label: 'Mini Slot 3x3', icon: Flame },
              { id: 'wheel_dice' as const, label: 'Roda & Dadu Naga', icon: Dices },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    if (spinning) return;
                    audioEngine.playButtonClick();
                    setTab(t.id);
                  }}
                  className={`flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-black transition ${
                    tab === t.id ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            <span className="hidden text-[10px] font-bold text-slate-400 sm:inline">Koin/Spin:</span>
            {([50, 100, 200] as const).map((b) => (
              <button
                key={b}
                type="button"
                disabled={spinning}
                onClick={() => setBet(b)}
                className={`rounded-md px-2 py-0.5 font-mono-num text-[10px] font-black ${
                  bet === b ? 'bg-emerald-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {b}
              </button>
            ))}
          </div>
        </div>

        {/* Content Body */}
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-2.5 sm:p-3">
          {/* Multiplier Ladder + Status Message */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-slate-950/80 px-2.5 py-1.5">
            <p className="min-w-0 flex-1 truncate text-[11px] font-extrabold text-amber-200">{msg}</p>
            {(tab === 'mahjong' || tab === 'mini3x3') && (
              <div className="flex shrink-0 items-center gap-1">
                {activeMultLadder.map((m, idx) => (
                  <span
                    key={m}
                    className={`rounded-md px-1.5 py-0.5 font-mono-num text-[10px] font-black transition ${
                      idx === Math.min(activeLadderIdx, activeMultLadder.length - 1)
                        ? 'bg-gradient-to-r from-amber-400 to-rose-500 text-white shadow'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    x{m}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* TAB 1: SLOT MAHJONG NAGA 5x4 (Pecah + Emas->Wild + Sketer Naga) */}
          {tab === 'mahjong' && (
            <div className="flex flex-col items-center gap-2 sm:flex-row sm:items-stretch sm:gap-3">
              <div className="grid flex-1 grid-cols-5 gap-1 rounded-xl border border-amber-400/35 bg-slate-950/75 p-1.5">
                {Array.from({ length: 4 }, (_, r) =>
                  Array.from({ length: 5 }, (_, c) => {
                    const cell = grid5x4[c][r];
                    const def = SYMBOL_DEFS[cell.symbol];
                    const hidden = c >= revealedCols;
                    return (
                      <div
                        key={cell.uid}
                        className={`relative flex h-10 flex-col items-center justify-center rounded-lg border-2 shadow-inner sm:h-12 ${
                          cell.gold
                            ? 'border-yellow-300 bg-gradient-to-b from-amber-500/80 to-yellow-700/90 ring-1 ring-yellow-200'
                            : def.bg
                        } ${hidden ? 'scale-90 opacity-35' : cell.shattering ? 'slot-tile-shatter' : cell.dropping ? 'slot-tile-drop' : ''}`}
                      >
                        <span className="text-lg leading-none sm:text-xl">{def.glyph}</span>
                        <span className="text-[7px] font-black uppercase tracking-tight text-white/95 sm:text-[8px]">
                          {cell.gold ? 'EMAS' : def.label}
                        </span>
                        {cell.shattering && <ShatterParticles color={cell.gold ? '#FDE047' : def.shardColor} />}
                      </div>
                    );
                  })
                )}
              </div>

              <div className="flex w-full shrink-0 flex-row items-center justify-between gap-2 sm:w-36 sm:flex-col">
                <div className="flex flex-1 flex-col items-center rounded-xl border border-yellow-400/40 bg-yellow-400/10 px-2.5 py-1.5 text-center sm:w-full sm:flex-none">
                  <span className="text-[9px] font-bold uppercase text-yellow-200">Free Spin Sketer</span>
                  <span className="font-mono-num text-lg font-black text-yellow-300">{freeSpins}</span>
                </div>
                {spinWin > 0 && (
                  <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-center sm:w-full">
                    <div className="text-[8px] font-bold uppercase text-emerald-200">Menang Putaran</div>
                    <div className="font-mono-num text-xs font-black text-emerald-300">+{spinWin}</div>
                  </div>
                )}
                <button
                  type="button"
                  disabled={spinning}
                  onClick={spinMahjongSlot}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 px-4 py-3 text-xs font-black text-slate-950 shadow-lg active:scale-95 disabled:opacity-60 sm:w-full sm:flex-none"
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span>{spinning ? 'PECAH...' : freeSpins > 0 ? 'SPIN GRATIS' : `SPIN (${bet})`}</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: MINI SLOT 3x3 NAGA (Same Shatter Pecah + Gold->Wild + Dragon Scatter!) */}
          {tab === 'mini3x3' && (
            <div className="flex flex-col items-center gap-2 sm:flex-row sm:items-stretch sm:gap-3">
              <div className="grid flex-1 grid-cols-3 gap-1.5 rounded-xl border border-rose-400/40 bg-slate-950/75 p-2">
                {Array.from({ length: 3 }, (_, r) =>
                  Array.from({ length: 3 }, (_, c) => {
                    const cell = grid3x3[c][r];
                    const def = SYMBOL_DEFS[cell.symbol];
                    return (
                      <div
                        key={cell.uid}
                        className={`relative flex h-14 flex-col items-center justify-center rounded-xl border-2 shadow-inner sm:h-16 ${
                          cell.gold
                            ? 'border-yellow-300 bg-gradient-to-b from-amber-500/80 to-yellow-700/90 ring-1 ring-yellow-200'
                            : def.bg
                        } ${cell.shattering ? 'slot-tile-shatter' : cell.dropping ? 'slot-tile-drop' : ''}`}
                      >
                        <span className="text-2xl leading-none">{def.glyph}</span>
                        <span className="mt-0.5 text-[9px] font-black uppercase text-white/95">
                          {cell.gold ? 'EMAS' : def.label}
                        </span>
                        {cell.shattering && <ShatterParticles color={cell.gold ? '#FDE047' : def.shardColor} />}
                      </div>
                    );
                  })
                )}
              </div>

              <div className="flex w-full shrink-0 flex-row items-center justify-between gap-2 sm:w-36 sm:flex-col">
                <div className="flex flex-1 flex-col items-center rounded-xl border border-yellow-400/40 bg-yellow-400/10 px-2.5 py-1.5 text-center sm:w-full sm:flex-none">
                  <span className="text-[9px] font-bold uppercase text-yellow-200">Free Spin Sketer</span>
                  <span className="font-mono-num text-lg font-black text-yellow-300">{freeSpins}</span>
                </div>
                {miniSpinWin > 0 && (
                  <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-center sm:w-full">
                    <div className="text-[8px] font-bold uppercase text-emerald-200">Total Pecah</div>
                    <div className="font-mono-num text-xs font-black text-emerald-300">+{miniSpinWin}</div>
                  </div>
                )}
                <button
                  type="button"
                  disabled={spinning}
                  onClick={spinMini3x3Slot}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 via-amber-400 to-yellow-300 px-4 py-3 text-xs font-black text-slate-950 shadow-lg active:scale-95 disabled:opacity-60 sm:w-full sm:flex-none"
                >
                  <Flame className="h-4 w-4 shrink-0" />
                  <span>{spinning ? 'PECAH...' : freeSpins > 0 ? 'SPIN GRATIS' : `MINI (${bet})`}</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: RODA & DADU NAGA (Shared Pecah & Sketer Naga Triggers!) */}
          {tab === 'wheel_dice' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-2 rounded-xl border border-emerald-400/30 bg-slate-950/75 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-emerald-300">Roda Sketer Naga (50)</span>
                  <button
                    type="button"
                    disabled={spinning}
                    onClick={spinWheelMini}
                    className="flex items-center gap-1 rounded-lg bg-emerald-400 px-3 py-1 text-[10px] font-black text-slate-950 active:scale-95"
                  >
                    <RotateCw className={`h-3 w-3 ${spinning ? 'animate-spin' : ''}`} />
                    <span>Putar</span>
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {WHEEL_PRIZES.map((p, idx) => (
                    <div
                      key={idx}
                      className={`relative flex h-12 items-center justify-center rounded-lg border-2 px-1 text-center text-[10px] font-black transition ${
                        p.color
                      } ${wheelIdx === idx ? 'scale-105 ring-2 ring-white' : 'opacity-85'}`}
                    >
                      {p.label}
                      {wheelIdx === idx && wheelShatter && <ShatterParticles color="#FDE047" />}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col justify-between gap-2 rounded-xl border border-amber-400/30 bg-slate-950/75 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-amber-300">Dadu Pecah (6-6 = Sketer!)</span>
                  <span className="text-[10px] font-bold text-yellow-200">FS: {freeSpins}</span>
                </div>
                <div className="flex items-center justify-center gap-3 py-1">
                  {diceVal.map((val, idx) => (
                    <div
                      key={idx}
                      className={`relative flex h-14 w-14 items-center justify-center rounded-xl border-2 border-amber-300 bg-white font-mono-num text-2xl font-black text-slate-900 shadow-lg ${
                        spinning ? 'animate-bounce' : ''
                      }`}
                    >
                      {val}
                      {diceShatter && <ShatterParticles color="#F97316" />}
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-1">
                  {[
                    { id: 'kecil' as const, label: 'Kecil ≤6' },
                    { id: 'besar' as const, label: 'Besar ≥8' },
                    { id: 'kembar' as const, label: 'Kembar x4' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDicePick(opt.id)}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-black ${
                        dicePick === opt.id
                          ? 'border-amber-400 bg-amber-400 text-slate-950'
                          : 'border-white/15 bg-slate-800 text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={spinning}
                    onClick={rollDiceMini}
                    className="rounded-lg bg-amber-400 px-3 py-1 text-[10px] font-black text-slate-950 active:scale-95"
                  >
                    Lempar ({bet})
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
