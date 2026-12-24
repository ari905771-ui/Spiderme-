export interface CustomHeroAsset {
  id: string;
  name: string;
  model: Blob;
  updatedAt: number;
}

const DB_NAME = 'spiderme-custom-heroes';
const STORE_NAME = 'heroes';

function openHeroDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Tidak bisa membuka penyimpanan hero.'));
  });
}

export async function listCustomHeroes(): Promise<CustomHeroAsset[]> {
  const db = await openHeroDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
    request.onsuccess = () => { db.close(); resolve((request.result || []) as CustomHeroAsset[]); };
    request.onerror = () => { db.close(); reject(request.error || new Error('Gagal membaca daftar hero.')); };
  });
}

export async function saveCustomHero(hero: CustomHeroAsset): Promise<void> {
  const db = await openHeroDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).put(hero);
    request.onsuccess = () => { db.close(); resolve(); };
    request.onerror = () => { db.close(); reject(request.error || new Error('Gagal menyimpan hero.')); };
  });
}

export async function deleteCustomHero(id: string): Promise<void> {
  const db = await openHeroDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).delete(id);
    request.onsuccess = () => { db.close(); resolve(); };
    request.onerror = () => { db.close(); reject(request.error || new Error('Gagal menghapus hero.')); };
  });
}
