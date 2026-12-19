# HONEST Web

Dashboard web untuk **HONEST (Honey Electrical Sensing Tool)**, alat uji kemurnian madu berbasis daya hantar listrik.
Alat ESP32 mengirim setiap hasil uji ke database Supabase; web ini menampilkannya secara langsung.

## Halaman

| Halaman | Isi |
| --- | --- |
| Dashboard | Hasil terakhir, posisi sampel pada kurva kalibrasi, ringkasan hari ini, nama sampel berikutnya |
| Riwayat pengujian | Semua hasil, saring per tanggal/hasil, unduh CSV atau PDF |
| Database madu | Madu acuan, jumlah pengukuran, rekam pengukuran ke madu tertentu |
| Tanya AI | Tanya-jawab tentang hasil uji (khusus admin, butuh kunci API Anthropic) |
| Pengaturan alat | Status alat, kurva kalibrasi, batas asli/encer, konstanta sel K |

Semua orang bisa **melihat** dashboard. Hanya **admin** yang bisa mengubah data.

## Susunan sistem

```
ESP32 (HONEST-01) --HTTPS--> Supabase Edge Function "ingest" --> database Supabase
                                                                     |
                     Web Next.js (Vercel) <--- baca + realtime ------+
```

- `app/` : halaman web (Next.js)
- `app/api/ai/route.js` : penghubung ke AI (kunci API disimpan di server Vercel, tidak di browser)
- `firmware/HONEST_ESP32_WiFi/` : kode ESP32 versi WiFi
- `supabase/` : salinan skema database dan fungsi ingest

## Deploy ke Vercel

1. Buka [vercel.com/new](https://vercel.com/new), pilih **Import** repo `honest-web`.
2. Framework otomatis terbaca **Next.js**. Klik **Deploy**. Web sudah langsung tersambung ke database.
3. (Opsional, untuk Tanya AI) Buka **Settings → Environment Variables**, tambahkan:
   - `ANTHROPIC_API_KEY` = kunci API dari console.anthropic.com
   - `ANTHROPIC_MODEL` (opsional) = nama model, default `claude-haiku-5-5`

   Lalu **Redeploy**.

Setiap kali ada push ke GitHub, Vercel otomatis memperbarui web.

## Menjadikan akun sebagai admin

1. Buka web, klik **Masuk sebagai admin → Buat akun**, isi email dan kata sandi, lalu konfirmasi lewat email.
2. Di Supabase (project `honest`) buka **SQL Editor**, jalankan:

   ```sql
   insert into public.admins (email) values ('emailkamu@contoh.com');
   ```

   Email ditulis huruf kecil semua.
3. Masuk ulang di web. Di menu samping akan tertulis **Admin**.

Supaya orang lain tidak bisa membuat akun, di Supabase buka **Authentication → Sign In / Providers** dan matikan **Allow new users to sign up** setelah akun admin dibuat.

## Kode ESP32

Buka `firmware/HONEST_ESP32_WiFi/HONEST_ESP32_WiFi.ino` di Arduino IDE, lalu isi bagian atas:

```cpp
const char *WIFI_SSID     = "nama WiFi";
const char *WIFI_PASSWORD = "password WiFi";
const char *DEVICE_KEY    = "kunci alat";   // jangan di-commit ke GitHub
```

Tambahkan library **ArduinoJson** (versi 7) selain library versi offline. Kunci alat diberikan terpisah; jangan ditulis di repo publik.
