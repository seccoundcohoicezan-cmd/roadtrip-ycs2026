# API YCS 2026

Satu backend: server Dokploy (`server/`). Situs (Vercel) hanya file statis; `vercel.json` meneruskan `/api/*` ke server. Panggil selalu dengan path relatif (`/api/...`) dari halaman situs.

Semua respons JSON berbentuk `{ok: true, ...}` atau `{ok: false, error: "<kode>"}`.

| Status HTTP | Arti |
|---|---|
| 200 | berhasil (`ok: true`) |
| 400 | `validation`: body/aksi tidak valid |
| 401 | `sesi_habis` / `sandi_salah` |
| 422 | galat bisnis lain (mis. `kata_ditolak`, `email_terdaftar`, `kuota_habis`) |
| 425 | `belum_waktunya` (reveal sebelum pengumuman; ada header `Retry-After`) |
| 429 | `rate_limit` / `terlalu_banyak` |
| 503 | `busy`: server baru hidup / sedang impor |

Formulir mengirim `requestId` (UUID) agar kiriman ulang tidak tercatat dua kali. `perangkat` = ID acak di `localStorage.ycs_perangkat`. Field `website` adalah honeypot (harus kosong).

## Baca (GET, di-cache CDN)

| Endpoint | Cache | Isi |
|---|---|---|
| `GET /api/config` | 30 dtk | pengaturan publik: `pengumuman`, `fase` (`pra`/`pasca`), `live[]`, `linkLive`, `klaim`, `survei`, `dana`, `event`, `saluran`, `acara`, `popup`, `monster` |
| `GET /api/now` | — | `{now}` jam server (ms) untuk hitung mundur |
| `GET /api/popup-gambar?v=` | 1 tahun bila `v` cocok | gambar pop-up hasil unggah admin (biner JPEG/PNG/WebP); 404 bila belum ada |
| `GET /api/popup-tampil?w=640\|800` | 60 dtk (browser & CDN) | gambar pop-up yang sedang aktif di alamat tetap (dipreload `<head>` beranda untuk LCP). Unggahan admin dilayani langsung, gambar Google Drive diambil server & disimpan di memori 10 menit, URL https lain → 302; 404 bila pop-up mati/tanpa gambar |
| `GET /api/stats` | 120 dtk | `road {current, target}`, leaderboard `provinsi[]`, `kota[]` |
| `GET /api/reveal` | 5 mnt | `finalis[]` setelah `waktu_pengumuman`; sebelum itu 425 |
| `GET /api/kata` | 60 dtk | awan kata `kata[[kata, n]]`, warga festival `orang[[nama, kata, provinsi, karakter]]`, `total` |
| `GET /api/pemenang` | 20 dtk | pemenang spin `[{nama: "Ani L.", provinsi, hadiah, waktu, ke}]` (tanpa email) |
| `GET /api/monster` | 1–15 dtk | status Lawan Monster (lihat di bawah). `?uji=KODE` untuk mode uji (tanpa cache) |

## Kirim (POST, body JSON)

| Endpoint | `aksi` | Field |
|---|---|---|
| `POST /api/kata` | `kirim` | `nama, sekolah, email` **atau** `wa` (No. WhatsApp), `provinsi, kata, karakter, channelClicked, consent, ref, requestId, website, perangkat` |
| `POST /api/dana` | `cek` · `kirim` | `cek`: `kontak` (email/WA Festival Satu Kata) → `{nama, provinsi}` atau `belum_festival`. `kirim`: `kontak, kodeAkses, danaNomor, hp, ref, requestId, consent, website, perangkat` → `{nominal, label, sisa, papan[]}`; galat `kode_salah`, `habis` (dana kode itu habis, kode lain tetap bisa), `sudah_klaim` (+`nominal`), `belum_festival` |
| `POST /api/klaim` | `cek` · `verifikasi` | `kode, email, perangkat` |
| `POST /api/survei` | `kirim` | `destinasi, kegiatan, waktu, status, provinsi, impian, email, ref, requestId, website, perangkat` |
| `POST /api/google` | — | `credential` (ID token Google Identity Services) → sudah warga: `{terdaftar: true, email, entri{n,k,p,m}, identitas{nama, sekolah, provinsi, email, wa}}`; belum: `{terdaftar: false, email, nama}`. Galat `google_tidak_sah` (401), `google_mati` (404, `GOOGLE_CLIENT_ID` kosong), `google_email_belum_verifikasi` |
| `POST /api/twibbon` | — | `name, school, email, frame (delegasi\|squad), requestId, channelClicked, consent, city, province, ref` (fitur lama) |
| `POST /api/admin` | `admin-login`, `admin-data`, `admin-simpan-pengaturan`, `admin-simpan-live`, `admin-impor` (maks 20.000 baris/permintaan), `admin-ekspor`, `admin-ganti-sandi`, `admin-keluar`, `admin-primer` | semua selain login butuh `token` (sesi 6 jam) |

`POST /api/kata` juga menerima `google` (ID token): email diambil dari token yang sudah diverifikasi, isian `email`/`wa` diabaikan. `GET /api/config` berisi `google` (Client ID OAuth publik; kosong = tombol Google disembunyikan).

Field di luar daftar dibuang server. Aturan validasi (panjang, format email, kata terlarang, 1 email = 1 warga, pembagian Dana Kaget per kode) ada di `apps-script/Code.gs`.

`GET /api/dana` (cache 10 dtk): papan Dana Kaget publik — maks 3 kode terbaru yang sudah ada penerimanya: `putaran[] {label, terbagi, penerima, habis, pemenang[{n, p, rp}]}` (total & sisa dana sengaja tidak dipublikasikan), `terbaru[]`. Klaim ditolak `perangkat_sudah` bila HP yang sama sudah klaim kode itu. Kode & kontak tidak pernah dikirim.

Admin `admin-dana`: tanpa `sub` = daftar kode + 300 klaim terbaru; `sub: 'buat'` (`total, min, maks, label?, kode?`), `sub: 'status'` (`kode, aktif`), `sub: 'bayar'` (`id, dibayar`).

`admin-primer` + `perintah`:
- `status`: status server & sinkron Sheet.
- `tarik-sheet`: muat ulang isi Sheet.
- `pantau` (MRKT-135): laporan realtime untuk admin → Pengaturan (di-poll tiap 5 dtk, `no-store`): `satuKata` {baris, tampil, disembunyikan, hariIni, satuJam, sepuluhMenit, terakhir, perMenit[60], terbaru[15] tanpa nama/email}, `angka` {asli, duta, dummyTampil, totalPublik, warga, beku, catatan[]} = rincian angka "Warga festival" beranda, `provinsi` {terhitung, baku, tidakBaku[]}, `kiriman` (hasil POST formulir sejak server hidup: ok/sudah/galat + 15 galat terbaru), `server` (simpan disk, sinkron Sheet, galat).
- `popup-gambar` + `data.gambar` (data URL JPEG/PNG/WebP, maks 400 KB): simpan gambar pop-up → `{ok, url:"/api/popup-gambar?v=…"}`. URL ini lalu disimpan ke `popup_gambar` lewat `admin-simpan-pengaturan`. `popup_gambar` juga menerima link berbagi Google Drive (diubah otomatis ke URL gambar langsung).
- `blast` + `data.aksi` (blasting email kode wildcard, MRKT-97 — `server/blast.cjs`):
  - `status` → `{aktif, smtp{siap,host,dari}, hariIni, maksHari, perMenit, kodeBelumKlaim, kampanye[{kampanye, antre, terkirim, gagal, batal, dibuka, diklik, diklaim}], gagalTerakhir[]}`
  - `mulai` (`kampanye` `[a-z0-9_-]{2,40}`, `subjek` opsional, boleh `{{NAMA}}`) → masukkan semua kode **belum klaim** yang emailnya belum antre/terkirim di kampanye itu ke tab *Blast Email*, lalu server mengirim bertahap. Galat `smtp_belum_diatur`.
  - `atur` (`perMenit` ≤ 3000, `maksHari` ≤ 1.000.000, `paralel` ≤ 20 koneksi SMTP) → batas kirim disimpan & langsung berlaku. Nilai di atas batas dijepit ke maksimum.
  - `jeda`, `batal` (`kampanye`), `ulang-gagal` (`kampanye`), `pratinjau` (`subjek`) → `{html, subjek}`, `tes` (`email`) → kirim satu email uji tanpa pelacakan.
- `monster` + `data.aksi`:
  - `tiket`, `spin` (+`latihan`), `spin-info`, `spin-atur` (`hadiah[{nama, stok, bobot}]`, `peluang`)
  - **Skema hadiah (MRKT-62):** kode undian (`#0001`) dicadangkan saat peserta ikut menyerang (status `aktif`). Bila event berakhir tanpa Raja Batu tumbang (monster menang / kabur), semua kode event itu diubah menjadi `hangus · bos tidak tumbang`. `spin` non-latihan pada event yang bosnya tidak tumbang → `{ok:false, error:"bos_tidak_tumbang"}`. Berlaku juga untuk event uji.
  - `uji-mulai` (`menit`, `target`), `uji-stop`, `uji`
  - `lepas-perangkat` (`email`)
  - `curang-info` (`event`) → pemain yang ditandai anti-curang; `curang-atur` (`event`, `pid`, `status`: diskualifikasi | aman | curiga). Diskualifikasi = tap ditolak, tiket `DISKUALIFIKASI`, keluar dari Top; Top disusun ulang bila hadiahnya belum dibayar.

## Lawan Monster

`GET /api/monster` →
`{fase, nama, wujud, id, mulai, selesai, live, level, levelMaks, target[], poin[], skala[], tenaga, total, pemain, tiket, interval, hidup, totalWarga, nyawa (% hidup), hpMaks, jurusTarget[[nama, kata, nyawa]], jurus, hindarMs, jurusMs, jurusAnimMs, jurusDmgMaks, jurusKe, jurusJenis (tusuk|tebas|hentak|meteor — tiap jurus ke-3 = Hujan Meteor, serangan area; aksi `hindar` saat meteor = PERISAI), jurusBerikut, jurusInfo{jenis,…}, kalah, monsterMenang, uji?}`

`fase`:

| Nilai | Arti |
|---|---|
| `mati` | fitur off / STOP |
| `tidak_ada` | tidak ada event terjadwal |
| `tunggu` | hitung mundur ≤ 24 jam |
| `tanding` | event berjalan |
| `menang` | monster dikalahkan |
| `monster_menang` | nyawa warga habis |
| `habis` | waktu habis, monster kabur |

`POST /api/monster`:
- `{aksi: "masuk", perangkat, email | wa, fp, uji?}` → `{token, nama, tiket, saya, mati}`. Galat:
  - `belum_festival`
  - `perangkat_dipakai` (+`nama`)
  - `email_perangkat_lain`
  - `uji_berakhir`
- `{aksi: "tap", token, n (≤200), seq, e (id event), uji?}` → `{terima, dup, buang, saya, tiket, mati, status}`. Karakter tumbang → `mati: true`, `terima: 0`.
- `{aksi: "hindar", token, e, uji?}` → `{aman, ke}` hanya ≤ 2,5 dtk sebelum jurus (`bukan_waktunya` di luar itu).
- `{aksi: "saya", token, uji?}` → `{mati, matiKe, hp, hpMaks, sasaran, tiket, saya}` status karakter sendiri (dipanggil setelah tiap jurus).
  - Server membatasi 10 tap/dtk/pemain.
  - `seq` lama = duplikat (aman dikirim ulang).

## Pelacakan email blasting (dibuka dari email, bukan dari frontend)

| Rute | Hasil |
|---|---|
| `GET /api/blast/buka?i=<id>` | GIF 1×1, `no-store`; catat *Dibuka* (perkiraan — banyak aplikasi email memblokir gambar) |
| `GET /api/blast/klik?i=<id>` | `302` → `/klaim/?kode=<KODE>&utm_source=email&utm_medium=blast&utm_campaign=<kampanye>&utm_content=tombol_klaim#email=<email>`; catat *Diklik*. ID tak dikenal → `/klaim/` tanpa kode. |

Halaman `/klaim/` mengisi kode (query) dan email (fragmen `#email=`, tidak terkirim ke server/log) otomatis, lalu menghapus keduanya dari bilah alamat (utm_* tetap).

## Internal (bukan untuk frontend)

- `GET /health`: status server & sinkron.
- `POST /internal/sandi-baru {rahasia}`: reset password admin.
- Alias lama: `/exec` (protokol Apps Script), `/monster`, `/monster/pemenang`.

### Spin undian 2 tahap (admin, `POST /api/admin` → `admin-primer`, `perintah: monster`)
- `peserta {sumber: lolos|wildcard|semua|tiket, event?}` → `{peserta[{id, sumber, nama, sekolah, kota, provinsi, jalur, menang?}], hasil[], tunda}` — lolos = tab Finalis (impor), wildcard = tab Kode Wildcard.
- `spin-nama {sumber, event?, latihan}` → pemenang dipilih acak di server (crypto), pemenang lama tidak ikut; disimpan sebagai `tunda`.
- `spin-hadiah` → hadiah dipilih sesuai bobot & stok untuk pemenang `tunda`; hasil asli dicatat di `st.spin.hasil` + tab **Hasil Undian** (+ status tiket bila sumber tiket).
- `spin-batal`, `hadiah-gambar {id, gambar: data:image/webp|png;base64 ≤200 KB}` (foto diperkecil & latarnya dihapus di browser admin).

### Duta (peserta lolos) — `GET /api/duta[?kode=duta-xxxxxx]`
- Tiap baris tab **Finalis** = 1 duta dengan kode referral stabil `duta-` + 6 karakter (hash nama+sekolah). Link: `/?ref=duta-xxxxxx#satu-kata`.
- Warga Satu Kata yang kolom **Sumber**-nya = kode itu dihitung sebagai ajakan duta. Daftar: `{totalDuta, totalWarga, duta[{kode,nama,sekolah,kota,provinsi,warga,peringkat}]}`; detail `?kode=`: + 10 warga terbaru (nama disingkat, provinsi, kata; tanpa email).
- Halaman `/duta/` (noindex, tidak ditautkan dari beranda). Duta otomatis tampil sebagai warga plaza (`/api/kata` → `orang` dengan kata "duta") dan **tidak ikut undian** (spin hanya sumber tiket / wild card; tiket milik duta dikecualikan).

### Top kontributor, riwayat & misi
- Pengaturan `monster_hadiah_top` (Rp per peringkat, mis. `100000,50000,50000`) + `monster_hadiah_top_syarat` (`selalu`/`menang`). Saat event selesai server menetapkan Top N dari tenaga terbanyak → tab **Top Kontributor** (kontak untuk panitia) dan `status.top` (nama disingkat, tenaga, nominal).
- `POST /api/monster {aksi:'saya', token, e}` kini juga mengembalikan `peringkat`, `pemain`, `top` (untuk riwayat match di HP pemain).
- `GET /api/misi` → daftar misi lobi; admin `misi-info` / `misi-atur {misi:[{id?, judul, sub, jenis: gabung|latihan|ingat|bagi|link, link}]}`; admin `top-info {event}`.

### Equipment / potion (Misi Pejuang → Lawan Monster)
`POST /api/monster` (butuh `token` dari `masuk`):
- `{aksi: "misi", token, misi: ["gabung", "wa", ...], uji?}` → klaim misi yang selesai di HP. Hanya id yang ada di daftar misi yang dihitung. Respons `{ok, baru, bekal}`.
- `{aksi: "potion", token, jenis: "racun"|"gempa"|"petir", rid, e, uji?}` → pakai potion saat event aktif. Tenaga = tap × poin level (racun 50, gempa 150, petir 200). `rid` membuat kirim ulang tidak terpakai dua kali. Galat: `potion_habis`, `bukan_waktunya`, `tumbang` (409).
- Misi **harian**: dihitung per hari WIB, reset 00.00 WIB. Menyelesaikan 5 misi (atau semua bila kurang dari 5) = hadiah sekali per hari sesuai `monster_hadiah_misi`: `gilir` (bawaan, bergantian Racun → Petir → Gempa), `racun`/`petir`/`gempa` (tetap), atau `semua` (1 tiap jenis). Respons `misi` berisi `hadiah` (jenis yang baru didapat, atau null).
- `bekal` = `{misi, totalMisi, perPeti, peti, sisa: {racun, gempa, petir}, tap, hpMaks, selesai, hari, hadiahHari, besok, sudahDapat, mode, reset}`. Ikut juga di respons `saya`.
- `GET /api/misi` kini juga berisi `hadiah: {mode, hariIni, besok, reset, perPeti}` untuk lobi.
- `GET /api/monster` kini selalu menyertakan `hadiahTop` (nominal Top kontributor dari `monster_hadiah_top`) bila diatur, untuk papan hadiah lobi.

### Evaluasi & Predikat Karakter (MRKT-143) — `server/evaluasi.cjs`, halaman `/karakter-ycs/` (`ycs.topstar.id/karakter-ycs`)
Peserta memilih nama → 4 digit terakhir No HP → 8 pertanyaan evaluasi → predikat (Gold/Silver/Bronze) baru dikirim server. Data = tab **Predikat Karakter** (impor admin) dan **Evaluasi YCS** (1 baris per peserta), ikut primer.json + Sheet cadangan. Nama/predikat/No HP tidak pernah ada di repo.
- `GET /api/evaluasi[?uji=<token>]` (cache 15 dtk; dengan `uji` no-store) → `{buka, uji, peserta[{id, nama, sekolah}], nilai[9], aspek[{k, l}]}`. Tanpa predikat & tanpa No HP. `buka:false` = pengisian ditutup admin (peserta yang sudah mengisi tetap bisa melihat predikat).
- **Mode uji coba**: semua POST boleh membawa `uji:<token>` (token dari admin `aksi:'uji'`, berlaku 12 jam). Daftar peserta diganti 3 peserta tiruan `uji-gold/uji-silver/uji-bronze`, tanpa No HP, jawaban divalidasi tapi **tidak disimpan**, tetap jalan walau pengisian ditutup. Halaman: `/karakter-ycs/?uji=<token>` (sessionStorage terpisah).
- `POST /api/evaluasi`:
  - `{aksi:'masuk', id, hp4}` → `{id, nama, sekolah, token, sudah, hasil?}`. `hasil` hanya bila evaluasi sudah tersimpan. Peserta tanpa No HP di data cukup `id`.
  - `{aksi:'kirim', id, token, jawaban:{q1 1–5, q2 3–300 kar, q3[nilai], q3lain ≤60, q4 1–5, q5 10–2000, q6:{materi, pemateri, aktivitas, panitia, penyelenggaraan} 1–5, q7 10–2000, q8 3–200}, perangkat}` → `{sudah:true, baru?, hasil:{nama, sekolah, kategori, love}}`. Idempoten: kirim ulang tidak menambah baris.
  - `{aksi:'lihat', id, token}` → seperti `masuk` tanpa HP (buka ulang di perangkat yang sama; token berlaku 24 jam, diperbarui tiap buka).
  - `masuk`/`lihat` juga mengembalikan `buka`. `kirim` saat ditutup → `ditutup` 423 (kecuali peserta yang sudah mengisi: hasil dikembalikan idempoten).
  - Galat: `validation` 400, `hp_salah` (+`sisa`) / `sesi_habis` 401, `tidak_ditemukan` 404, `ditutup` 423, `terlalu_banyak` 429 (5 salah/peserta → kunci 15 menit; 40 salah/IP per jam).
- Admin `admin-primer` + `perintah: 'evaluasi'`, `data.aksi`: `ringkas` (jumlah, rata-rata skala, daftar status), `impor` (`peserta[{nama, sekolah, kategori, love, hp}]`, `uji?` → dicocokkan ke database Finalis/Duta (`server/cocok-nama.cjs`: ejaan beda, disingkat, sekolah sebagai penentu); cocok → ID = kode duta, nama & sekolah mengikuti database; laporan `cocok`, `tidakCocok[]`, `beda[]`; `uji: true` tidak menyimpan; jawaban tetap), `ekspor` (`{header, rows, belum}` → admin membuat .xlsx), `hapus` (`id` → peserta mengisi ulang). `buka` (`{buka:boolean}` → buka/tutup pengisian, disimpan di state server, default dibuka), `uji` (→ `{uji: token, berlakuJam:12}` untuk mode uji coba), `template` (→ `{kolom:['Nama','Sekolah','Kategori','Love','No HP'], rows}` dari database Finalis + predikat yang sudah diimpor; admin membuat .xlsx sheet **Predikat** + **Petunjuk**, bisa langsung diunggah kembali).

### Kartu Misi peserta lolos (MRKT-124) — `server/kartu-misi.cjs`
10 misi × 3 tingkat; 1 tingkat = 1 stempel = 10 poin (maks 30 stempel / 300 poin). Peserta = baris tab **Finalis** yang tampil (kode sama dengan duta, `duta-xxxxxx`). Stempel disimpan di state server (`primer.json`), tidak diteruskan ke Sheet.
- `GET /api/kartu-misi` (cache 15 dtk) → `{misi[{id, judul, nama, ikon, waktu, tempat, ket, tingkat[3]}], poinStempel, maksTingkat, kunci, peserta[{kode, nama, sekolah, kota, provinsi, s[10] (jumlah 0–3), b[10] (bitmask tingkat 0–7, bit 0 = T1; MRKT-141), stempel, poin, selesai, peringkat|null, t}], diperbarui}`. Tanpa PIN. Beranda mencocokkan peserta ke kartu finalis lewat nama+sekolah.
- `POST /api/kartu-misi` — kredensial: `token` (sesi perangkat) **atau** `pin` (= PIN panitia bila belum punya sandi, atau sandi pribadi):
  - `{aksi:'masuk', kode, pin|token}` → `{peserta, kunci, perluSandi, token}`. `perluSandi: true` = masuk pertama dengan PIN → wajib `sandi` dulu.
  - `{aksi:'sandi', kode, pin|token, sandiBaru (6–40 karakter)}` → buat/ganti sandi pribadi (scrypt + salt); PIN tidak berlaku lagi; token lama batal → `{token}` baru.
  - `{aksi:'simpan', kode, token, misi (0–9), tingkat (1–3), centang (bool)}` → `{peserta}`. Ditolak `perlu_sandi` (403) sebelum sandi dibuat. MRKT-141: tingkat dicentang/dilepas **bebas** (T3 dulu boleh); poin = jumlah tingkat tercentang × 10. Bentuk lama `{misi, stempel (0–3)}` masih diterima & diartikan berurutan (T1..n). Data lama tanpa `b` dibaca berurutan dari `s`.
  - Galat: `validation`/`sandi_lemah` 400, `pin_salah`/`sandi_salah`/`sesi_habis` 401, `perlu_sandi` 403, `tidak_ditemukan` 404, `terkunci` 423 (dikunci admin), `terlalu_banyak` 429 (8 salah/peserta atau 30/IP per 15 menit).
- PIN 6 karakter = HMAC(`PRIMARY_SECRET`, kode + versi) — tidak disimpan. Token = HMAC(kode + versi + hash sandi) → batal otomatis saat sandi diganti / di-reset.
- Admin `admin-primer` + `perintah: 'kartu-misi'`, `data.aksi`: `daftar` (+PIN, `sandi` bool, 10 log terakhir per peserta, dan `log[]` = 200 pembaruan terbaru semua peserta `{t, kode, nama, sekolah, misi (0–9 | 'sandi' | 'reset'), dari, ke, oleh}`), `atur {kode, b[10] (bitmask 0–7)}` (bentuk lama `s[10]` 0–3 = berurutan), `reset-referral` (MRKT-141: stempel misi Share Referral semua peserta → 0, misi lain tetap, tercatat di log `oleh: 'admin reset referral'`; respons `direset` = jumlah peserta), log juga membawa `dariB`/`keB` (bitmask), `pin-baru {kode}` (= reset: PIN baru + sandi dihapus), `kunci {kunci}`. Halaman peserta: `/kartu-misi/` (noindex).
