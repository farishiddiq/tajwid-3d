# Tajwid 3D fase 2: jalur belajar dari awam sampai mahir

Tanggal: 22 Desember 2026. Disetujui lewat percakapan ("semua setuju"), dengan arahan tambahan di bawah.

## Tujuan

Alat peraga visual untuk pembelajar. Bacaan yang benar dicontohkan guru langsung 1-on-1; aplikasi ini
memperlihatkan apa yang terjadi di dalam mulut. Tiga hal yang paling penting, sesuai arahan pemilik:

1. **Visual** sebagus mungkin (Three.js).
2. **Akurasi materi.**
3. **Belajar berurutan** dari nol sampai mahir.

## Bukan tujuan

- Fitur suara apa pun (suara qari, rekam, bandingkan rekaman). Ditampilkan hanya sebagai label **Berbayar** yang terkunci,
  tanpa fungsi. Suara sintetis dihapus karena tidak akurat.
- Penilaian bacaan otomatis, akun, pembayaran.
- Qiraat selain Hafs 'an 'Ashim. Panjang mad memakai thariq Syathibiyyah (4–5 harakat untuk mad wajib dan jaiz).

## Pendekatan yang dipertimbangkan

| Pendekatan | Untung-rugi |
| --- | --- |
| Animasi ditulis tangan per contoh | Kontrol penuh, tetapi ratusan contoh mudah tidak konsisten dan sulit dikoreksi |
| Video/animasi jadi | Bagus dilihat, tetapi tidak bisa diputar, dan setiap koreksi berarti membuat ulang |
| **Teks Arab → mesin tajwid → animasi (dipilih)** | Satu mesin membaca teks berharakat, menemukan hukumnya, lalu menyusun gerakan mulut. Setiap contoh otomatis bisa dianimasikan dan diuji |

## Bagian-bagian

- **Mesin tajwid** (`src/tajwid/`): teks Uthmani → daftar bunyi + hukum + alasan. Diuji terhadap label setiap contoh.
- **Mesin rangkaian** (`src/engine/sequence.ts`): daftar bunyi → langkah-langkah pose, aliran udara mulut/hidung, ketukan.
  Memakai `Frame` yang sama dengan animasi satu huruf, sehingga 3D dan 2D ikut berjalan.
- **Materi** (`src/content/*.json`): hukum, contoh ayat, kurikulum. Tetap data, supaya ustadz bisa mengoreksi tanpa mengubah kode.
- **Halaman:** Belajar (jalur), pelajaran, Hukum (rujukan cepat untuk mengajar), Ayat, Latihan ulang.
- **Pemeriksa ayat** (`npm run content:check`): membandingkan setiap kutipan dengan teks Tanzil dan setiap hukum dengan anotasi quran.com.

## Aturan jalur belajar

- 4 tingkat: Awam, Pemula, Menengah, Mahir. Pelajaran terbuka satu per satu setelah latihan pelajaran sebelumnya lulus (≥ 80%).
- Tes tingkat bisa diambil langsung. Lulus berarti tingkat itu selesai, jadi orang yang sudah bisa tidak harus mulai dari nol.
- Guru dapat membuka semua pelajaran lewat pengaturan.
- Soal yang salah masuk latihan ulang dengan jarak 1, 3, 7, 14, 30 hari.

## Batas akurasi

- Seluruh materi tetap berstatus draf sampai ditinjau ustadz bersanad.
- Perbedaan yang mu'tabar ditulis apa adanya (misalnya panjang mad 'aridh 2/4/6, celah bibir pada ikhfa syafawi, tingkatan ghunnah).
- Gerakan organ adalah penyederhanaan, bukan simulasi medis.
