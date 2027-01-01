// API publik YCS 2026 — satu tabel rute, semua memanggil Code.gs di memori (tanpa lompatan HTTP).
// Kontrak (path, body, status, cache) sama dengan fungsi Vercel lama, jadi frontend tidak berubah.
// Lihat docs/API.md untuk daftar lengkap.
const crypto = require('node:crypto');
const {buatDuta} = require('./duta.cjs');
const {buatDummy} = require('./dummy.cjs');
const {buatDanaDummy} = require('./dana-dummy.cjs');
const {buatPlaza} = require('./plaza.cjs');
const {buatGambar} = require('./gambar.cjs');
const {buatPopupTampil} = require('./popup-tampil.cjs');
const {buatBlast, smtpDariEnv} = require('./blast.cjs');
const {buatGoogle} = require('./google.cjs');
const {buatKartuMisi} = require('./kartu-misi.cjs');
const {buatPantau} = require('./pantau.cjs');
const {buatEvaluasi} = require('./evaluasi.cjs');

// Kode galat → status HTTP (galat lain → 422).
const STATUS = {google_tidak_sah: 401, google_mati: 404, belum_festival: 404, sudah_klaim: 409, habis: 409, kode_salah: 422, kata_ditolak: 422, nama_ditolak: 422, validation: 400, sesi_habis: 401, sandi_salah: 401, terlalu_banyak: 429, rate_limit: 429, busy: 503, server: 502, save_failed: 502, connection: 502};
const STATUS_MONSTER = {sesi_habis: 401, rate_limit: 429, validation: 400, potion_habis: 409, bukan_waktunya: 409, tumbang: 409};

// Formulir: aksi publik → aksi Code.gs + field yang boleh diteruskan. Field lain dibuang.
const FORMULIR = {
  kata: {aksi: {kirim: 'kata-kirim'}, field: ['kata', 'karakter', 'nama', 'sekolah', 'email', 'wa', 'provinsi', 'channelClicked', 'consent', 'ref', 'requestId', 'website', 'perangkat'], maks: 8192},
  // MRKT-102: identitas diambil dari Festival Satu Kata (kontak = email/WA festival); form hanya nomor DANA + HP + kode.
  dana: {aksi: {cek: 'dana-cek', kirim: 'dana-kirim'}, field: ['kontak', 'kodeAkses', 'danaNomor', 'hp', 'ref', 'requestId', 'consent', 'website', 'perangkat'], maks: 8192},
  klaim: {aksi: {cek: 'klaim-cek', verifikasi: 'klaim-verifikasi'}, field: ['kode', 'email', 'perangkat'], maks: 8192},
  survei: {aksi: {kirim: 'survei-kirim'}, field: ['destinasi', 'kegiatan', 'waktu', 'status', 'provinsi', 'impian', 'email', 'ref', 'requestId', 'website', 'perangkat'], maks: 8192},
};
const AKSI_ADMIN = ['admin-login', 'admin-data', 'admin-simpan-pengaturan', 'admin-simpan-live', 'admin-impor', 'admin-ekspor', 'admin-ganti-sandi', 'admin-keluar', 'admin-primer', 'admin-dana'];

const CACHE = {
  tidak: 'no-store',
  config: 'public, max-age=0, s-maxage=30, stale-while-revalidate=300',
  kata: 'public, max-age=0, s-maxage=60, stale-while-revalidate=300',
  stats: 'public, max-age=0, s-maxage=120, stale-while-revalidate=600',
  pemenang: 'public, max-age=0, s-maxage=20, stale-while-revalidate=120',
};

// IP tidak pernah disimpan mentah; hanya hash bergaram untuk batas percobaan di Code.gs.
const ipHash = (ip) => (ip ? crypto.createHash('sha256').update((process.env.YCS_IP_SALT || 'ycs2026-salt') + ip).digest('base64url').slice(0, 32) : '');
const opsional = (v, max, re) => v === undefined || v === '' || (typeof v === 'string' && v.length <= max && (!re || re.test(v)));

function buatApi(data, o = {}) {
  const app = () => data.app;
  const duta = buatDuta(app, {state: () => data.monster.state, ubah: () => data.tandai()});
  // Kartu Misi peserta lolos (MRKT-124): peserta = duta; PIN diturunkan dari PRIMARY_SECRET.
  const kartuMisi = buatKartuMisi({duta: () => duta, state: () => data.monster.state, ubah: () => data.tandai(), rahasia: o.rahasia, now: o.now});
  const dummy = buatDummy({state: () => data.monster.state, ubah: () => data.tandai()});
  const danaDummy = buatDanaDummy({state: () => data.monster.state, ubah: () => data.tandai(), now: o.now});
  const plaza = buatPlaza();
  const pantau = buatPantau({now: o.now});
  // Evaluasi kegiatan + predikat karakter (MRKT-143): halaman khusus di subdomain, predikat terbuka setelah evaluasi terkirim.
  const evaluasi = buatEvaluasi({app, duta: () => duta, state: () => data.monster.state, ubah: () => data.tandai(), rahasia: o.rahasia, now: o.now});
  const gambar = buatGambar(data.dataDir);
  const popupTampil = buatPopupTampil({config: () => app().get('config'), gambar, ambil: o.ambilGambar});
  // Blasting email kode wildcard (server/blast.cjs). SMTP dari env; uji memberi o.smtp tiruan.
  const smtp = o.smtp || smtpDariEnv();
  const blast = buatBlast({app, ubah: () => data.tandai(), smtp, siap: () => data.siap !== false, situs: o.situs || process.env.BLAST_SITUS,
    perMenit: o.blastPerMenit || process.env.BLAST_PER_MENIT, maksHari: o.blastMaksHari || process.env.BLAST_MAKS_HARI, paralel: o.blastParalel || process.env.BLAST_PARALEL, mulaiTimer: !o.tanpaTimer && smtp.siap(), tanpaTimer: o.tanpaTimer, now: o.now});
  // Login Google (MRKT-105): GOOGLE_CLIENT_ID dari env; uji memberi o.google tiruan.
  const google = o.google || buatGoogle();
  const hitungAsli = () => { try { const d = app().get('kata'); return d && d.ok ? d.total || 0 : 0; } catch (e) { return 0; } };
  // Jumlah warga asli untuk "pejuang tampilan" di GET /api/monster. app.get('kata') menyusun seluruh daftar Satu Kata
  // (±3 ms untuk 5.000 baris) → dimemo 5 detik agar ribuan permintaan status per detik tetap ringan.
  let memoAsli = {t: -Infinity, n: 0};
  const nAsliCepat = () => { const t = Date.now(); if (t - memoAsli.t >= 5000) memoAsli = {t, n: hitungAsli()}; return memoAsli.n; };
  const nAsli = hitungAsli;
  const kataDiblokir = (k) => { try { return !!app().ctx.kataDiblokir_(k, app().ctx.bacaPengaturan_()); } catch (e) { return false; } };
  const jawab = (body, cache = CACHE.tidak, kode, header) => ({kode: kode || (body.ok ? 200 : (STATUS[body.error] || 422)), body, cache, header});
  // GET Code.gs: bila skema ikut diperbarui (pastikanSkema_), tandai agar tersimpan & diteruskan.
  function baca(aksi) {
    const skema = app().props.get('skema_versi');
    const out = app().get(aksi);
    if (app().props.get('skema_versi') !== skema) data.tandai();
    return out;
  }
  function tulis(payload) {
    const out = app().post(payload);
    data.tandai();
    data.monster.segarkan();
    return out;
  }

  /* ---------- baca ---------- */
  function config() {
    const d = baca('config');
    if (d.ok !== true) return jawab({ok: false, error: 'connection'});
    delete d.now;
    d.google = google.clientId(); // Client ID OAuth bersifat publik; kosong = tombol Google disembunyikan
    return jawab(d, CACHE.config);
  }
  function revealTunggu(buka) {
    const sisa = Math.floor((buka - Date.now()) / 1000);
    return jawab({ok: false, error: 'belum_waktunya', buka: new Date(buka).toISOString()}, 'public, max-age=0, s-maxage=' + Math.max(1, Math.min(30, sisa - 1)), 425, {'Retry-After': String(Math.max(1, Math.min(30, sisa)))});
  }
  // Daftar finalis baru bisa diambil setelah waktu_pengumuman (jam server).
  function reveal() {
    const cfg = baca('config');
    const buka = cfg.pengumuman ? Date.parse(cfg.pengumuman) : null;
    if (!buka) return jawab({ok: false, error: 'belum_diatur'}, 'public, max-age=0, s-maxage=30');
    if (Date.now() < buka) return revealTunggu(buka);
    const d = baca('reveal');
    if (d.error === 'belum_waktunya') return revealTunggu(Date.parse(d.buka) || Date.now() + 2000);
    if (d.ok !== true) return jawab({ok: false, error: 'connection'});
    const kosong = !d.finalis || !d.finalis.length;
    return jawab(d, kosong ? 'public, max-age=0, s-maxage=30' : 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400');
  }

  /* ---------- tulis ---------- */
  function formulir(nama, p, ip) {
    const f = FORMULIR[nama];
    const aksi = p && f.aksi[p.aksi];
    if (!aksi) return jawab({ok: false, error: 'validation'});
    const payload = {aksi, ipHash: ipHash(ip)};
    f.field.forEach((k) => { if (p[k] !== undefined) payload[k] = p[k]; });
    const out = tulis(payload);
    pantau.catat(nama, p.aksi, out);
    return jawab(out);
  }
  // Twibbon (fitur lama, masih diterima): validasi ketat sebelum disimpan.
  function twibbon(p) {
    if (!p || JSON.stringify(p).length > 4096 || typeof p.name !== 'string' || typeof p.school !== 'string' || typeof p.email !== 'string' || p.name.trim().length < 2 || p.name.length > 60 || p.school.trim().length < 2 || p.school.length > 100 || p.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(p.email.trim()) || !/^[a-f0-9-]{36}$/i.test(p.requestId || '') || !['delegasi', 'squad'].includes(p.frame) || p.consent !== true || p.channelClicked !== true || p.website || !opsional(p.city, 80) || !opsional(p.province, 40) || !opsional(p.ref, 40, /^[\w-]+$/)) return jawab({ok: false, error: 'validation'}, CACHE.tidak, 400);
    const r = tulis(p);
    if (r.ok !== true || r.requestId !== p.requestId) return jawab({ok: false, error: r.error || 'save_failed'}, CACHE.tidak, r.error === 'rate_limit' ? 429 : 502);
    return jawab({ok: true, requestId: r.requestId});
  }
  // Pantau data masuk (MRKT-135): satu laporan untuk admin → Pengaturan, di-poll tiap beberapa detik.
  function laporanPantau() {
    const t = (o.now || Date.now)();
    const d = app().get('kata');
    const asli = d && d.ok ? d.total || 0 : 0;
    const dt = duta.orangPlaza();
    const dm = dummy.tampil(asli);
    const orang = plaza.sampel(dt, (d && d.orang) || [], dm);
    const sk = app().sheets['Satu Kata'];
    return {
      ok: true, sekarang: new Date(t).toISOString(),
      server: {hidupSejak: new Date(pantau.hidupSejak).toISOString(), siap: data.siap !== false, ...(data.status ? data.status() : {...data.info, tertunda: !!data.tertunda()})},
      satuKata: pantau.bedahSatuKata(sk ? sk.rows : [], (v) => app().ctx.waktu_(v), t),
      angka: pantau.bedahAngka({asli, duta: dt.length, dummyCfg: dummy.konfig(), dummyTampil: dm.length, tampilPlaza: orang.length, maksPlaza: plaza.TAMPIL}),
      provinsi: pantau.bedahProvinsi(((d && d.orang) || []).concat(dt, dm)),
      kiriman: pantau.ringkasKiriman(t),
      cachePublik: CACHE.kata,
    };
  }
  // Admin: semua cek password/sesi terjadi di Code.gs; admin-primer (status server, ambil ulang Sheet, monster) di sini.
  async function admin(p, ip) {
    if (!p || !AKSI_ADMIN.includes(p.aksi)) return jawab({ok: false, error: 'validation'});
    if (p.aksi !== 'admin-primer') return jawab(tulis({...p, ipHash: ipHash(ip)}));
    const sah = typeof p.token === 'string' && p.token.length >= 40 && !!app().cache.get('adm:' + app().ctx.hash_(p.token));
    if (!sah) return jawab({ok: false, error: 'sesi_habis'});
    if (p.perintah === 'dana-dummy') { const d = danaDummy.admin(p.data || {}); if (d.ok && p.data && p.data.aksi === 'dana-dummy-simpan') app().ctx.logAdmin_('dana kaget dummy', `${d.aktif ? 'aktif' : 'nonaktif'} ${d.jumlah} (Rp${d.min}–${d.maks}, ${d.sebar} mnt)`); return jawab(d); }
    if (p.perintah === 'monster' && p.data && /^dummy-/.test(p.data.aksi)) { const d = dummy.admin(p.data, nAsli(), kataDiblokir); if (d.ok) app().ctx.logAdmin_('warga dummy', `${d.aktif ? 'aktif' : 'nonaktif'} ${d.jumlah}`); return jawab(d); }
    if (p.perintah === 'monster') return jawab(data.monster.admin({...p.data, token: p.token}));
    if (p.perintah === 'kartu-misi') { const d = kartuMisi.admin(p.data); if (d.ok && p.data && p.data.aksi && p.data.aksi !== 'daftar') app().ctx.logAdmin_('kartu misi ' + p.data.aksi, String(p.data.aksi === 'reset-referral' ? (d.direset || 0) + ' peserta' : p.data.kode || (p.data.kunci ? 'kunci' : 'buka'))); return jawab(d, CACHE.tidak, d.ok ? 200 : d.error === 'validation' ? 400 : 404); }
    if (p.perintah === 'blast') { const d = await blast.admin(p.data || {}); return jawab(d, CACHE.tidak, d.ok ? 200 : d.error === 'validation' ? 400 : 422); }
    if (p.perintah === 'evaluasi') { const d = evaluasi.admin(p.data); if (d.ok && p.data && !p.data.uji && ['impor', 'hapus', 'buka'].includes(p.data.aksi)) app().ctx.logAdmin_('evaluasi ' + p.data.aksi, String(p.data.aksi === 'impor' ? d.diimpor + ' peserta' : p.data.aksi === 'buka' ? (p.data.buka ? 'dibuka' : 'ditutup') : p.data.id)); return jawab(d, CACHE.tidak, d.ok ? 200 : d.error === 'validation' ? 400 : 404); }
    if (p.perintah === 'pantau') return jawab(laporanPantau(), CACHE.tidak);
    if (p.perintah === 'popup-gambar') { const d = gambar.simpan(p.data && p.data.gambar); if (d.ok) app().ctx.logAdmin_('unggah gambar pop-up', d.url); return jawab(d); }
    if (p.perintah === 'tarik-sheet') {
      if (!data.adaSheet) return jawab({ok: false, error: 'tanpa_sheet'});
      if (data.tertunda()) return jawab({ok: false, error: 'masih_sinkron'});
      const kunci = 'adm:' + app().ctx.hash_(p.token), sesi = app().cache.get(kunci);
      await data.impor();
      app().cache.put(kunci, sesi || '1', 21600); // sesi admin tetap berlaku setelah impor
      app().ctx.logAdmin_('ambil ulang data dari Sheet', '');
      data.tandai();
    }
    return jawab({ok: true, tertunda: data.tertunda(), ...data.info});
  }

  /* ---------- Login Google (MRKT-105) ---------- */
  // Indeks warga Satu Kata per email (kolom 9), dibangun ulang bila jumlah baris berubah.
  let idxGoogle = {n: -1, map: new Map()};
  function wargaEmail(email) {
    const sh = app().sheets['Satu Kata'];
    const rows = sh ? sh.rows : [];
    if (rows.length !== idxGoogle.n) {
      const map = new Map();
      rows.slice(1).forEach((r) => { const e = String(r[8] || '').trim().toLowerCase(); if (e.includes('@') && !map.has(e)) map.set(e, r); });
      idxGoogle = {n: rows.length, map};
    }
    return idxGoogle.map.get(email) || null;
  }
  // Masuk dengan Google: sudah warga → identitas & karakter dipulihkan di perangkat ini (tanpa isi form);
  // belum → nama + email terverifikasi untuk mengisi form gabung.
  async function googleMasuk(p) {
    const g = await google.verifikasi(p && p.credential);
    if (!g.ok) return jawab(g);
    const r = wargaEmail(g.email);
    if (!r) return jawab({ok: true, terdaftar: false, email: g.email, nama: g.nama, foto: g.foto});
    const wa = String(r[11] || '').replace(/^'/, '');
    return jawab({ok: true, terdaftar: true, email: g.email, foto: g.foto, entri: {...app().ctx.entriKata_(r)},
      identitas: {nama: String(r[6] || '').replace(/^'/, ''), sekolah: String(r[7] || '').replace(/^'/, ''), provinsi: String(r[3] || ''), email: g.email, wa: /^62\d+$/.test(wa) ? wa : ''}});
  }
  /* ---------- Masuk dengan kode email (MRKT-120) ---------- */
  // "Sudah isi festival di HP lain?": dulu cukup mengetik email/WA yang terdaftar → siapa pun bisa memakai identitas
  // orang lain. Kini pemilik email harus membuktikan aksesnya: kode 6 angka dikirim ke email terdaftar (berlaku 10
  // menit, maks 5 kali coba). Kode hanya disimpan sebagai hash di memori; berhasil → identitas dipulihkan seperti
  // Masuk dengan Google.
  const MASUK = {berlaku: 10 * 60e3, coba: 5, jedaKirim: 60e3, kirimPerJam: 5, ipPerJam: 30};
  const now = o.now || Date.now;
  const kodeMasuk = new Map(); // email → {hash, exp, coba}
  const jejakMasuk = new Map(); // 'e:'+email | 'i:'+ipHash → [waktu kirim]
  const hashKode = (email, kode) => crypto.createHash('sha256').update('masuk|' + email + '|' + kode).digest('base64url');
  function bolehKirim(kunci, maks) {
    const t = now(), arr = (jejakMasuk.get(kunci) || []).filter((x) => t - x < 3600e3);
    jejakMasuk.set(kunci, arr);
    return arr.length < maks;
  }
  function bersihMasuk() {
    const t = now();
    for (const [k, v] of kodeMasuk) if (v.exp < t) kodeMasuk.delete(k);
    for (const [k, v] of jejakMasuk) if (!v.some((x) => t - x < 3600e3)) jejakMasuk.delete(k);
  }
  const jawabWarga = (r, email) => {
    const wa = String(r[11] || '').replace(/^'/, '');
    return {ok: true, terdaftar: true, email, entri: {...app().ctx.entriKata_(r)},
      identitas: {nama: String(r[6] || '').replace(/^'/, ''), sekolah: String(r[7] || '').replace(/^'/, ''), provinsi: String(r[3] || ''), email, wa: /^62\d+$/.test(wa) ? wa : ''}};
  };
  const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  function emailKode(email, nama, kode) {
    const teks = `Halo ${nama || 'Sobat YCS'},\n\nKode masuk Festival Satu Kata YCS 2026 kamu:\n\n    ${kode}\n\nMasukkan kode ini di ycs.topstar.id dalam 10 menit. Jangan berikan kode ini ke siapa pun, termasuk yang mengaku panitia.\n\nBila kamu tidak meminta kode ini, abaikan email ini.\n\nPanitia Youth Character Summit 2026`;
    const html = `<!doctype html><html><body style="margin:0;background:#eef4ff;font-family:Arial,Helvetica,sans-serif;color:#0B2A6B">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px;padding:28px">
<tr><td style="font-size:14px;color:#3b4a6b">Halo ${esc(nama || 'Sobat YCS')},</td></tr>
<tr><td style="padding-top:8px;font-size:18px;font-weight:bold">Kode masuk Festival Satu Kata</td></tr>
<tr><td align="center" style="padding:20px 0"><div style="display:inline-block;padding:14px 22px;border-radius:12px;background:#FFC93C;font-size:32px;font-weight:bold;letter-spacing:8px;color:#0B2A6B">${kode}</div></td></tr>
<tr><td style="font-size:14px;line-height:1.5;color:#3b4a6b">Masukkan kode ini di <b>ycs.topstar.id</b> dalam 10 menit. Jangan berikan kode ini ke siapa pun, termasuk yang mengaku panitia.</td></tr>
<tr><td style="padding-top:14px;font-size:12px;color:#7a86a3">Bila kamu tidak meminta kode ini, abaikan email ini.<br>Panitia Youth Character Summit 2026</td></tr>
</table></td></tr></table></body></html>`;
    return {ke: email, subjek: `${kode} adalah kode masuk Festival YCS 2026`, teks, html};
  }
  async function masukEmail(p, ip) {
    bersihMasuk();
    const email = String((p && p.email) || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) return jawab({ok: false, error: 'validation'});
    if (p.aksi === 'kode') {
      const r = wargaEmail(email);
      if (!r) return jawab({ok: true, terdaftar: false});
      if (!smtp || !smtp.siap()) return jawab({ok: false, error: 'email_mati'}, CACHE.tidak, 503);
      const lalu = kodeMasuk.get(email);
      if (lalu && lalu.dibuat && now() - lalu.dibuat < MASUK.jedaKirim) return jawab({ok: false, error: 'tunggu', detik: Math.ceil((MASUK.jedaKirim - (now() - lalu.dibuat)) / 1000)}, CACHE.tidak, 429);
      const ki = 'i:' + ipHash(ip), ke = 'e:' + email;
      if (!bolehKirim(ke, MASUK.kirimPerJam) || !bolehKirim(ki, MASUK.ipPerJam)) return jawab({ok: false, error: 'terlalu_banyak'}, CACHE.tidak, 429);
      const kode = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
      try { await smtp.kirim(emailKode(email, String(r[6] || '').replace(/^'/, '').split(/\s+/)[0], kode)); }
      catch (e) { return jawab({ok: false, error: 'email_gagal'}, CACHE.tidak, 502); }
      kodeMasuk.set(email, {hash: hashKode(email, kode), exp: now() + MASUK.berlaku, coba: 0, dibuat: now()});
      jejakMasuk.get(ke).push(now()); jejakMasuk.get(ki).push(now());
      return jawab({ok: true, terdaftar: true, terkirim: true, berlaku: MASUK.berlaku / 60e3});
    }
    if (p.aksi === 'cek') {
      const kode = String(p.kode || '').replace(/\D/g, '');
      const k = kodeMasuk.get(email);
      if (!k || k.exp < now()) return jawab({ok: false, error: 'kode_kedaluwarsa'}, CACHE.tidak, 410);
      if (kode.length !== 6 || hashKode(email, kode) !== k.hash) {
        k.coba++;
        if (k.coba >= MASUK.coba) { kodeMasuk.delete(email); return jawab({ok: false, error: 'kode_kedaluwarsa'}, CACHE.tidak, 410); }
        return jawab({ok: false, error: 'kode_salah', sisa: MASUK.coba - k.coba});
      }
      kodeMasuk.delete(email);
      const r = wargaEmail(email);
      if (!r) return jawab({ok: false, error: 'belum_festival'});
      return jawab(jawabWarga(r, email));
    }
    return jawab({ok: false, error: 'validation'});
  }
  // Gabung festival lewat Google: email diambil dari token yang sudah diverifikasi, bukan dari isian.
  async function kataKirim(p, ip) {
    if (p && p.google !== undefined && p.aksi === 'kirim') {
      const g = await google.verifikasi(p.google);
      if (!g.ok) { pantau.catat('kata', 'kirim', g); return jawab(g); }
      p = {...p, email: g.email, wa: ''};
    }
    return formulir('kata', p, ip);
  }

  /* ---------- Lawan Monster ---------- */
  function monsterGet(uji) {
    let st = data.monster.lihat(uji);
    if (!uji && st.id && st.fase !== 'tunggu') { const r = dummy.ramai(nAsliCepat()); if (r) st = {...st, ramai: r}; } // pejuang tampilan (warga plaza)
    const cache = uji ? CACHE.tidak : st.fase === 'tanding' ? 'public, max-age=0, s-maxage=1, stale-while-revalidate=2'
      : st.mulai && st.fase === 'tunggu' ? 'public, max-age=0, s-maxage=' + Math.max(1, Math.min(15, Math.floor((Date.parse(st.mulai) - Date.now()) / 1000) - 1)) : 'public, max-age=0, s-maxage=10';
    return jawab(st, cache);
  }
  function monsterPost(p, ip, adminSaja) {
    const aksi = {masuk: () => data.monster.masuk(p, ip), tap: () => data.monster.tap(p), hindar: () => data.monster.hindar(p), saya: () => data.monster.saya(p), misi: () => data.monster.klaimMisi(p), potion: () => data.monster.pakaiPotion(p)}[p && p.aksi];
    const out = adminSaja ? data.monster.admin(p || {}) : aksi ? aksi() : {ok: false, error: 'validation'};
    return jawab(out, CACHE.tidak, out.ok ? 200 : (STATUS_MONSTER[out.error] || 422));
  }

  // rute: 'METODE nama' → {maks: byte body, fn(body, ip, url)}
  const rute = {
    'GET config': {fn: config},
    'GET popup-gambar': {fn: (p, ip, url) => {
      const g = gambar.ambil();
      if (!g) return jawab({ok: false, error: 'tidak_ada'}, 'public, max-age=0, s-maxage=30', 404);
      const tepat = url.searchParams.get('v') === g.v;
      return {kode: 200, mentah: g.buf, cache: tepat ? 'public, max-age=31536000, immutable' : 'public, max-age=0, s-maxage=30', header: {'Content-Type': g.mime}};
    }},
    'GET popup-tampil': {fn: (p, ip, url) => popupTampil(p, ip, url)},
    'GET now': {fn: () => jawab({ok: true, now: Date.now()})},
    'GET stats': {fn: () => { const d = baca('stats'); return d.ok === true ? jawab(d, CACHE.stats) : jawab({ok: false, error: 'connection'}); }},
    'GET reveal': {fn: reveal},
    'GET kata': {fn: (p, ip, url) => {
      const d = baca('kata');
      if (d.ok !== true) return jawab({ok: false, error: 'connection'});
      const dt = duta.orangPlaza(); // peserta lolos = warga plaza (kata tulisan mereka sendiri; tidak menambah hitungan kata)
      const asli = d.orang || [], dm = dummy.tampil(d.total || 0);
      const q = url && url.searchParams.get('cari');
      if (q != null) return jawab({ok: true, hasil: plaza.cari(q.slice(0, 40), asli, dt, dm)}, 'public, max-age=0, s-maxage=30, stale-while-revalidate=60');
      // Plaza bergilir: semua warga dihitung (hingga 50.000+), yang digambar maks 2.000 sekaligus & berganti tiap menit.
      const orang = plaza.sampel(dt, asli, dm);
      return jawab({...d, orang, kata: dummy.hitungKata(d.kata, dm), total: (d.total || 0) + dm.length, duta: dt.length, tampil: orang.length}, CACHE.kata);
    }},
    'POST kata': {maks: FORMULIR.kata.maks, fn: kataKirim},
    'POST google': {maks: 8192, fn: googleMasuk},
    'POST masuk': {maks: 1024, fn: masukEmail},
    'GET dana': {fn: () => { const d = baca('dana'); return d.ok === true ? jawab(danaDummy.gabung(d), 'public, max-age=0, s-maxage=10, stale-while-revalidate=30') : jawab({ok: false, error: 'connection'}); }},
    'POST dana': {maks: FORMULIR.dana.maks, fn: (p, ip) => formulir('dana', p, ip)},
    'POST klaim': {maks: FORMULIR.klaim.maks, fn: (p, ip) => formulir('klaim', p, ip)},
    'POST survei': {maks: FORMULIR.survei.maks, fn: (p, ip) => formulir('survei', p, ip)},
    'POST twibbon': {maks: 4096, fn: (p) => twibbon(p)},
    'POST admin': {maks: 4000000, fn: admin},
    'GET monster': {fn: (p, ip, url) => monsterGet(url.searchParams.get('uji'))},
    'POST monster': {maks: 4096, fn: (p, ip) => monsterPost(p, ip, false)},
    'POST monster/admin': {maks: 4096, fn: (p, ip) => monsterPost(p, ip, true)},
    'GET blast/buka': {fn: (p, ip, url) => ({kode: 200, mentah: blast.buka(url.searchParams.get('i')), cache: 'no-store, private', header: {'Content-Type': 'image/gif'}})},
    'GET blast/klik': {fn: (p, ip, url) => jawab({ok: true}, 'no-store, private', 302, {Location: blast.klik(url.searchParams.get('i')), 'Referrer-Policy': 'no-referrer'})},
    'GET pemenang': {fn: () => jawab(data.monster.pemenangPublik(), CACHE.pemenang)},
    'GET misi': {fn: () => jawab(data.monster.misiLobi(), 'public, max-age=0, s-maxage=30, stale-while-revalidate=30')},
    'POST duta': {maks: 2048, fn: (p, ip) => { const d = p && p.aksi === 'kata' ? duta.tulisKata(p, ipHash(ip) || 'x') : {ok: false, error: 'validation'}; return jawab(d, CACHE.tidak, d.ok ? 200 : d.error === 'terlalu_banyak' ? 429 : d.error === 'tidak_ditemukan' ? 404 : 422); }},
    'GET evaluasi': {fn: (p, ip, url) => { const u = url && url.searchParams.get('uji'); return jawab(evaluasi.daftar(u), u ? CACHE.tidak : 'public, max-age=0, s-maxage=15, stale-while-revalidate=60'); }},
    'POST evaluasi': {maks: 16384, fn: (p, ip) => { const d = evaluasi.post(p, ipHash(ip) || 'x'); return jawab(d, CACHE.tidak, d.ok ? 200 : ({validation: 400, hp_salah: 401, sesi_habis: 401, tidak_ditemukan: 404, ditutup: 423, terlalu_banyak: 429}[d.error] || 422)); }},
    'GET kartu-misi': {fn: () => jawab(kartuMisi.publik(), 'public, max-age=0, s-maxage=15, stale-while-revalidate=60')},
    'POST kartu-misi': {maks: 1024, fn: (p, ip) => { const d = kartuMisi.post(p, ipHash(ip) || 'x'); return jawab(d, CACHE.tidak, d.ok ? 200 : ({validation: 400, sandi_lemah: 400, sandi_template: 400, pin_salah: 401, sandi_salah: 401, sesi_habis: 401, perlu_sandi: 403, tidak_ditemukan: 404, terkunci: 423, terlalu_banyak: 429}[d.error] || 422)); }},
    'GET duta': {fn: (p, ip, url) => { const d = duta.lihat(url.searchParams.get('kode') || ''); return jawab(d, 'public, max-age=0, s-maxage=20, stale-while-revalidate=60', d.ok ? 200 : 404); }},
  };
  return {rute, STATUS, blast};
}

module.exports = {buatApi, FORMULIR, AKSI_ADMIN, ipHash};
