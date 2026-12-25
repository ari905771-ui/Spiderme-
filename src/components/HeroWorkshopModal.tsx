import { useEffect, useState } from 'react';
import { Check, FileUp, Plus, Trash2, X } from 'lucide-react';
import { deleteCustomHero, listCustomHeroes, saveCustomHero, type CustomHeroAsset } from '../game/customHeroes';

interface HeroWorkshopModalProps {
  onClose: () => void;
  onEquip: (hero: CustomHeroAsset) => void;
}

export function HeroWorkshopModal({ onClose, onEquip }: HeroWorkshopModalProps) {
  const [heroes, setHeroes] = useState<CustomHeroAsset[]>([]);
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const refresh = async () => {
    try { setHeroes(await listCustomHeroes()); }
    catch { setMessage('Penyimpanan lokal tidak tersedia di perangkat ini.'); }
  };

  useEffect(() => { void refresh(); }, []);

  const addHero = async () => {
    if (!file || !name.trim()) { setMessage('Isi nama hero dan pilih file GLB.'); return; }
    if (!file.name.toLowerCase().endsWith('.glb')) { setMessage('Gunakan file .GLB agar tekstur dan material ikut terbawa.'); return; }
    if (file.size > 35 * 1024 * 1024) { setMessage('Ukuran maksimal model 35 MB.'); return; }
    setBusy(true);
    setMessage('');
    try {
      const hero: CustomHeroAsset = {
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: name.trim().slice(0, 32),
        model: file,
        updatedAt: Date.now(),
      };
      await saveCustomHero(hero);
      setName('');
      setFile(null);
      const picker = document.getElementById('spiderme-hero-glb') as HTMLInputElement | null;
      if (picker) picker.value = '';
      await refresh();
      setMessage('Hero berhasil ditambahkan ke daftar perangkat ini.');
    } catch {
      setMessage('Gagal menyimpan model. Periksa ruang penyimpanan perangkat.');
    } finally { setBusy(false); }
  };

  const equipHero = async (hero: CustomHeroAsset) => {
    setBusy(true);
    setMessage(`Memuat ${hero.name}...`);
    try {
      onEquip(hero);
      setMessage(`${hero.name} dipilih. Tunggu model selesai dimuat.`);
    } finally { setBusy(false); }
  };

  const removeHero = async (id: string) => {
    await deleteCustomHero(id);
    await refresh();
  };

  return (
    <div className="pointer-events-auto absolute inset-0 z-[80] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm">
      <div className="max-h-[88%] w-full max-w-lg overflow-y-auto rounded-2xl border border-sky-400/40 bg-slate-950 p-4 text-white shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div><h2 className="text-lg font-black text-sky-200">ADD HERO</h2><p className="text-xs text-slate-400">Impor karakter 3D rigged untuk Spiderme</p></div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-white/10"><X className="h-5 w-5" /></button>
        </div>
        <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/80 p-3">
          <label className="block text-xs font-bold text-slate-300">NAMA HERO</label>
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={32} placeholder="Contoh: Trafalgar Law" className="w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-sky-400" />
          <label className="block text-xs font-bold text-slate-300">MODEL 3D (.GLB)</label>
          <input id="spiderme-hero-glb" type="file" accept=".glb,model/gltf-binary" onChange={(event) => setFile(event.target.files?.[0] || null)} className="block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-sky-500 file:px-3 file:py-2 file:font-bold file:text-slate-950" />
          <p className="text-[10px] leading-relaxed text-slate-400">Model perlu humanoid armature. Jika GLB belum memiliki animasi, Spiderme akan membuat gerak idle dan animasi skill dasar otomatis dari tulang rig yang dikenali.</p>
          <button type="button" disabled={busy || !file || !name.trim()} onClick={() => void addHero()} className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-3 py-2 text-sm font-black text-slate-950 disabled:opacity-50"><Plus className="h-4 w-4" /> SIMPAN HERO</button>
        </div>
        {message && <p className="my-2 text-xs text-amber-200">{message}</p>}
        <div className="mt-4 space-y-2">
          <h3 className="text-xs font-black uppercase tracking-wide text-slate-300">Hero tersimpan ({heroes.length})</h3>
          {heroes.length === 0 ? <p className="rounded-lg border border-dashed border-white/15 p-4 text-center text-xs text-slate-500">Belum ada hero tambahan.</p> : heroes.map((hero) => (
            <div key={hero.id} className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900 p-2">
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{hero.name}</p><p className="text-[10px] text-slate-500">{(hero.model.size / 1024 / 1024).toFixed(1)} MB • GLB</p></div>
              <button type="button" disabled={busy} onClick={() => void equipHero(hero)} className="flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-2 text-xs font-bold text-emerald-200 disabled:opacity-50"><Check className="h-3.5 w-3.5" /> PAKAI</button>
              <button type="button" onClick={() => void removeHero(hero.id)} className="rounded-lg p-2 text-rose-300 hover:bg-rose-500/10" aria-label={`Hapus ${hero.name}`}><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2 text-[10px] text-slate-500"><FileUp className="h-3.5 w-3.5" /> Model disimpan lokal di browser/perangkat ini.</div>
      </div>
    </div>
  );
}
