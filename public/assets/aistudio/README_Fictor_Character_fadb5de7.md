# Fictor Character - Blender FBX Generator

## Deskripsi
Script Python untuk Blender yang membangun karakter 3D stylized blockout berdasarkan referensi gambar (T-Pose, jaket hitam FICTOR, celana ripped jeans, rambut ungu-merah, boots).

## Fitur
- **Blockout karakter lengkap**: kepala, torso, lengan, kaki, sepatu boots
- **Material per bagian**: warna sesuai referensi (jaket hitam, stripe merah/hijau, jeans, skin, rambut ungu, rantai silver)
- **Armature humanoid**: siap untuk rigging lebih lanjut atau export ke game engine
- **Pose-T standar**: siap untuk animasi atau sebagai base mesh
- **Auto-export FBX**: langsung menyimpan file `.fbx` setelah build

## Cara Penggunaan

### 1. Buka Blender
Pastikan Anda menggunakan **Blender 3.0 atau lebih baru**.

### 2. Buka Scripting Tab
- Klik tab **Scripting** di bagian atas Blender.
- Klik **Open** dan pilih file `generate_character_fbx.py`.
- Atau copy-paste isi script ke text editor Blender.

### 3. Jalankan Script
- Klik tombol **Run Script** (ikon segitiga/play).
- Tunggu beberapa detik. Karakter akan muncul di viewport.
- File `character_fictor.fbx` akan tersimpan di folder yang sama dengan file `.blend` Anda (jika menggunakan `//` path).

### 4. Atur Lokasi Export (Opsional)
Ubah baris ini di awal script jika ingin menyimpan ke lokasi tertentu:
```python
EXPORT_PATH = "//character_fictor.fbx"   # Relatif ke file .blend
# atau
EXPORT_PATH = "/home/user/Documents/character_fictor.fbx"  # Path absolut
```

## Struktur Output FBX
- **Mesh**: Gabungan primitive stylized (cube, sphere, cylinder) per bagian tubuh
- **Armature**: 15 bones humanoid dasar (Root, Spine, Chest, Neck, Head, UpperArm L/R, ForeArm L/R, Hand L/R, Thigh L/R, Calf L/R, Foot L/R)
- **Material**: Principled BSDF dengan warna sesuai referensi
- **Scale**: 1 Blender unit = 1 meter (proporsi realistik)

## Tips
- Jika ingin melakukan sculpting/detailing lebih lanjut, pilih semua mesh object lalu gunakan `Object > Join` (Ctrl+J) untuk menggabungkan menjadi satu mesh utuh.
- Armature dapat di-export dengan skinning nantinya jika mesh sudah di-join dan di-weight paint.
- File FBX yang dihasilkan kompatibel dengan: Unity, Unreal Engine, Godot, 3ds Max, Maya, dan tentunya GTA SA modding toolchain.

## Kredit
- Script generator oleh Coby Copilot (Web Aridop untuk Arie)
- Referensi karakter: FICTOR stylized character design
