// Kartu Misi peserta lolos (MRKT-124): 10 misi × 3 tingkat, 1 tingkat = 1 stempel = 10 poin (maks 30 stempel / 300 poin).
// Peserta = baris tab Finalis (sama dengan Duta, kode `duta-xxxxxx`). Peserta sendiri yang mencatat stempel yang sudah
// diberikan Kakak Pembimbing di /kartu-misi/ memakai PIN pribadi; semua orang bisa melihat progresnya di beranda.
// Masuk pertama kali memakai SANDI AWAL template yang sama untuk semua (MRKT-138: `12345678`, agar tidak menyulitkan);
// peserta langsung wajib membuat sandi pribadi. Admin "Reset sandi" = sandi pribadi dihapus → kembali ke sandi awal.
// State disimpan di state server (primer.json) seperti kata duta: st.kartuMisi = {p: {kode: {s: [10], b: [10], t, log[]}}, ver: {kode: n}, kunci}.
// MRKT-141: tingkat boleh dicentang bebas (tidak harus berurutan). `b[i]` = bitmask tingkat yang tercentang (bit 0 = Tingkat 1,
// bit 1 = Tingkat 2, bit 2 = Tingkat 3); `s[i]` = jumlah stempel (jumlah bit) tetap disimpan & dikirim agar poin/peringkat sama.
// Data lama tanpa `b` dibaca sebagai berurutan: s=2 → Tingkat 1 & 2.
const crypto = require('node:crypto');

const POIN_STEMPEL = 10, MAKS_TINGKAT = 3;
// Urutan & nama pendek mengikuti kartu fisik; rincian dari dokumen "Mission Card".
const MISI = [
  {id: 'opening', judul: 'Opening Mission', nama: 'Opening Mission', ikon: '🚀', waktu: '23 Des 2026 · 15.00–18.00', tempat: 'Universitas STEKOM', ket: 'Misi pembuka untuk peserta YCS.', tingkat: ['Pasang link referral', 'Pasang sorotan Universitas STEKOM', 'Pasang sorotan Toploker.com']},
  {id: 'berburu', judul: 'Berburu', nama: 'Mencari Objek', ikon: '🔎', waktu: '25 Des 2026 · 09.00–13.00', tempat: 'SMKN 1 Gerokgak', ket: 'Dilakukan saat sampai di SMKN 1 Gerokgak.', tingkat: ['Jas hujan', 'Soffel obat nyamuk', 'Jepit baju']},
  {id: 'batu', judul: 'Stone Tower', nama: 'Misi Tumpuk Batu', ikon: '🪨', waktu: '25 Des 2026 · 14.00–18.00', tempat: 'Pantai depan sekolah', ket: 'Per regu, menumpuk batu pantai setinggi mungkin.', tingkat: ['7 batu', '14 batu', '20 batu']},
  {id: 'isyarat', judul: 'Bahasa Isyarat', nama: 'Bahasa Isyarat', ikon: '🤟', waktu: '26 Des 2026 · 07.30–12.00', tempat: '', ket: '', tingkat: ['A–Z BISINDO', 'Spell nama lengkap', 'Menyebutkan alamat rumah']},
  {id: 'baksos', judul: 'Bakti Sosial', nama: 'Bakti Sosial', ikon: '🧹', waktu: '26–29 Des 2026', tempat: '', ket: 'Membersihkan sampah sepanjang jalan.', tingkat: ['Perjalanan ke Pantai Pasir Putih (26 Des, 14.00–18.00)', 'Perjalanan ke Air Terjun Aling-Aling (27 Des, 09.00–11.30)', 'Perjalanan ke SMKN 1 Banjar (29 Des, 07.30–08.00)']},
  {id: 'konten', judul: 'Content', nama: 'Konten', ikon: '🎬', waktu: '23 Des 2026 – 1 Jan 2027', tempat: '', ket: 'Sejak kedatangan hingga kepulangan.', tingkat: ['11 konten dalam 11 hari', 'Akumulasi 500 ribu view', '1 konten kolaborasi akun pribadi, sekolah & Universitas STEKOM (kolaborasi diterima)']},
  {id: 'pose', judul: 'Pose Hunter', nama: 'Pose Challenge', ikon: '📸', waktu: '23 Des 2026 – 1 Jan 2027', tempat: '', ket: 'Satu orang mengajarkan pose, satu berpose, Kakak Pembimbing merekam (portrait).', tingkat: ['7 pose di tempat berbeda', '15 pose di tempat berbeda', '20 pose di tempat berbeda']},
  {id: 'referral', judul: 'Share Referral', nama: 'Referral Festival Satu Kata', ikon: '🔗', waktu: '23 Des 2026 – 1 Jan 2027', tempat: '', ket: 'Ajak teman ikut Festival Satu Kata lewat link referralmu.', tingkat: ['40 orang', '80 orang', '120 orang']},
  {id: 'helper', judul: 'Helper', nama: 'Membantu Kakak Pembimbing', ikon: '🤝', waktu: '23 Des 2026 – 1 Jan 2027', tempat: '', ket: '', tingkat: ['Membantu loading barang', 'Membantu merakit kipas', 'Membantu prepare & membersihkan ruangan']},
  {id: 'kenalan', judul: 'Kenalan', nama: 'Menghafal Nama Panitia & Peserta', ikon: '💬', waktu: '23 Des 2026 – 1 Jan 2027', tempat: '', ket: '', tingkat: ['Menghafal nama seluruh panitia', 'Menghafal nama 50 peserta', 'Menghafal nama 150 peserta']},
];
const N = MISI.length;
const PENUH = (1 << MAKS_TINGKAT) - 1; // 0b111
const jumlahBit = (m) => { let n = 0; for (let x = m; x; x >>= 1) n += x & 1; return n; };
const maskDariJumlah = (c) => (1 << Math.max(0, Math.min(MAKS_TINGKAT, c | 0))) - 1;
const IDX_REFERRAL = MISI.findIndex((m) => m.id === 'referral');
// Foto finalis (kolom "Foto (URL)") → URL gambar langsung, sama seperti reveal di Code.gs (urlFoto_). Dipakai papan poin.
function urlFoto(u) {
  u = String(u || '').trim();
  const m = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{20,})/);
  return m ? 'https://lh3.googleusercontent.com/d/' + m[1] + '=w480' : (/^https:\/\//.test(u) ? u : '');
}
const SANDI_AWAL = '12345678'; // MRKT-138: sandi template masuk pertama, sama untuk semua peserta

function buatKartuMisi(o) {
  const now = o.now || Date.now;
  const rahasia = o.rahasia || crypto.randomBytes(32).toString('hex'); // tanpa rahasia (uji): token sesi berubah tiap restart
  const sandiAwal = String(o.sandiAwal || SANDI_AWAL);
  const st = () => { const s = o.state(); s.kartuMisi = s.kartuMisi || {}; const k = s.kartuMisi; k.p = k.p || {}; k.ver = k.ver || {}; k.sandi = k.sandi || {}; return k; };
  const gagal = new Map(); // 'k:'+kode | 'i:'+ip → {n, sampai}

  // "PIN" = sandi awal template (berlaku hanya selama peserta belum membuat sandi pribadi).
  const pinDari = () => sandiAwal;
  const samaPin = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
  const maskDari = (kode) => {
    const r = st().p[kode];
    if (r && Array.isArray(r.b)) return MISI.map((_, i) => (r.b[i] | 0) & PENUH);
    return r && Array.isArray(r.s) ? MISI.map((_, i) => maskDariJumlah(r.s[i])) : new Array(N).fill(0);
  };
  const stempelDari = (kode) => maskDari(kode).map(jumlahBit);
  const jumlah = (s) => s.reduce((a, b) => a + b, 0);

  // Semua peserta + stempel + peringkat (seri = peringkat sama). Peserta tanpa stempel tidak diberi peringkat.
  function daftar() {
    const ps = o.duta().semua().map((d) => {
      const b = maskDari(d.kode), s = b.map(jumlahBit), stempel = jumlah(s);
      return {kode: d.kode, nama: d.nama, sekolah: d.sekolah, kota: d.kota, provinsi: d.provinsi, foto: urlFoto(d.foto), s, b, stempel, poin: stempel * POIN_STEMPEL, selesai: s.filter((x) => x === MAKS_TINGKAT).length, t: (st().p[d.kode] || {}).t || null};
    });
    const urut = ps.slice().sort((a, b) => b.stempel - a.stempel || (a.t || 0) - (b.t || 0) || a.nama.localeCompare(b.nama, 'id'));
    let rank = 0, lalu = -1;
    urut.forEach((p, i) => { if (p.stempel !== lalu) { rank = i + 1; lalu = p.stempel; } p.peringkat = p.stempel ? rank : null; });
    return urut;
  }
  const publik = () => ({ok: true, misi: MISI, poinStempel: POIN_STEMPEL, maksTingkat: MAKS_TINGKAT, kunci: !!st().kunci, peserta: daftar(), diperbarui: new Date(now()).toISOString()});

  function batas(kunci) { const g = gagal.get(kunci); return g && g.sampai > now() ? g.n : 0; }
  function catatGagal(kunci) { const g = gagal.get(kunci); const baru = g && g.sampai > now() ? g : {n: 0, sampai: now() + 15 * 60e3}; baru.n++; gagal.set(kunci, baru); }

  // Sandi pribadi (MRKT-124 lanjutan): setelah masuk pertama dengan PIN dari panitia, peserta wajib membuat sandi
  // sendiri yang mudah diingat. Sejak itu PIN tidak berlaku lagi; admin "Reset sandi" = PIN baru + sandi dihapus.
  // Disimpan sebagai scrypt(salt) — sandi asli tidak pernah disimpan.
  const sandiDari = (kode) => st().sandi[kode] || null;
  const hashSandi = (sandi, salt) => crypto.scryptSync(String(sandi), Buffer.from(salt, 'base64'), 32, {N: 8192}).toString('base64');
  // Token sesi di perangkat peserta: turunan rahasia + versi PIN + hash sandi → otomatis batal saat sandi/PIN berubah.
  const tokenDari = (kode) => 's1.' + crypto.createHmac('sha256', rahasia).update('sesi|' + kode + '|' + (st().ver[kode] || 0) + '|' + ((sandiDari(kode) || {}).h || '')).digest('base64url').slice(0, 32);
  function catat(kode, entri) {
    const k = st(), r = k.p[kode] || {s: stempelDari(kode), log: []};
    r.log = [entri, ...(r.log || [])].slice(0, 40);
    k.p[kode] = r;
  }
  // Verifikasi kode + (token | sandi pribadi | PIN bila belum punya sandi): maks 8 salah per peserta & 30 per IP / 15 menit.
  function sahkan(p, ip) {
    const kode = String((p && p.kode) || '').trim().toLowerCase();
    if (!/^duta-[a-z0-9]{6}$/.test(kode)) return {error: 'validation'};
    const peserta = daftar().find((x) => x.kode === kode);
    if (!peserta) return {error: 'tidak_ditemukan'};
    if (typeof p.token === 'string' && p.token) return samaPin(p.token, tokenDari(kode)) ? {peserta} : {error: 'sesi_habis'};
    if (batas('k:' + kode) >= 8 || batas('i:' + ip) >= 30) return {error: 'terlalu_banyak'};
    const sd = sandiDari(kode), isian = String(p.pin || '');
    const sah = sd ? samaPin(hashSandi(isian, sd.salt), sd.h) : samaPin(isian.trim(), pinDari(kode));
    if (!sah) { catatGagal('k:' + kode); catatGagal('i:' + ip); return {error: sd ? 'sandi_salah' : 'pin_salah'}; }
    return {peserta};
  }
  // `mask` = bitmask tingkat baru untuk satu misi. Log: [t, misi, jumlahDari, jumlahKe, oleh, maskDari, maskKe].
  // massal (reset referral): satu o.ubah() di akhir & waktu `t` (penentu seri peringkat) tidak diubah.
  function ubah(kode, misi, mask, oleh, massal) {
    const k = st(), r = k.p[kode] || {log: []};
    const b = maskDari(kode), dariM = b[misi];
    if (dariM === mask) return false;
    b[misi] = mask;
    r.b = b; r.s = b.map(jumlahBit);
    if (!massal) r.t = now();
    k.p[kode] = r;
    catat(kode, [now(), misi, jumlahBit(dariM), jumlahBit(mask), oleh, dariM, mask]);
    if (!massal) o.ubah();
    return true;
  }
  const sandiValid = (x) => typeof x === 'string' && x.length >= 6 && x.length <= 40 && /\S/.test(x);

  // POST publik: masuk · sandi (buat/ganti sandi pribadi) · simpan. Simpan (MRKT-141): {misi, tingkat: 1–3, centang: bool}
  // mencentang / melepas satu tingkat secara bebas. Bentuk lama {misi, stempel: 0–3} (klien versi lama) tetap diterima
  // dan diartikan berurutan (Tingkat 1..n).
  function post(p, ip) {
    if (!p || !['masuk', 'sandi', 'simpan'].includes(p.aksi)) return {ok: false, error: 'validation'};
    const v = sahkan(p, ip || 'x');
    if (v.error) return {ok: false, error: v.error};
    const kode = v.peserta.kode;
    if (p.aksi === 'masuk') return {ok: true, peserta: v.peserta, kunci: !!st().kunci, perluSandi: !sandiDari(kode), token: tokenDari(kode)};
    if (p.aksi === 'sandi') {
      if (!sandiValid(p.sandiBaru)) return {ok: false, error: 'sandi_lemah'};
      if (p.sandiBaru.trim() === sandiAwal) return {ok: false, error: 'sandi_template'}; // wajib beda dari sandi awal
      const salt = crypto.randomBytes(16).toString('base64');
      const lama = !!sandiDari(kode);
      st().sandi[kode] = {h: hashSandi(p.sandiBaru, salt), salt, t: now()};
      catat(kode, [now(), 'sandi', 0, 0, lama ? 'peserta ganti sandi' : 'peserta buat sandi']);
      o.ubah();
      return {ok: true, peserta: v.peserta, kunci: !!st().kunci, perluSandi: false, token: tokenDari(kode)};
    }
    if (!sandiDari(kode)) return {ok: false, error: 'perlu_sandi'};
    if (st().kunci) return {ok: false, error: 'terkunci'};
    const misi = Number(p.misi);
    if (!Number.isInteger(misi) || misi < 0 || misi >= N) return {ok: false, error: 'validation'};
    let mask;
    if (p.tingkat !== undefined) {
      const t = Number(p.tingkat);
      if (!Number.isInteger(t) || t < 1 || t > MAKS_TINGKAT || typeof p.centang !== 'boolean') return {ok: false, error: 'validation'};
      const bit = 1 << (t - 1), lama = maskDari(kode)[misi];
      mask = p.centang ? lama | bit : lama & ~bit;
    } else {
      const nilai = Number(p.stempel);
      if (!Number.isInteger(nilai) || nilai < 0 || nilai > MAKS_TINGKAT) return {ok: false, error: 'validation'};
      mask = maskDariJumlah(nilai);
    }
    ubah(kode, misi, mask, 'peserta');
    return {ok: true, peserta: daftar().find((x) => x.kode === kode)};
  }

  // Admin (POST /api/admin → admin-primer, perintah 'kartu-misi'): daftar + PIN, ubah stempel (`b` = bitmask per misi 0–7;
  // `s` = jumlah 0–3 bentuk lama), reset sandi/PIN, kunci, reset-referral (MRKT-141: stempel misi Share Referral semua
  // peserta → 0, tercatat di log tiap peserta), dan `log` = 200 perubahan terbaru semua peserta (siapa, misi apa, dari → ke, oleh peserta/admin, kapan).
  function admin(d) {
    d = d || {};
    const kode = String(d.kode || '').toLowerCase();
    if (d.aksi === 'kunci') { st().kunci = !!d.kunci; o.ubah(); }
    else if (d.aksi === 'pin-baru') {
      if (!daftar().some((x) => x.kode === kode)) return {ok: false, error: 'tidak_ditemukan'};
      const k = st(); k.ver[kode] = (k.ver[kode] || 0) + 1; delete k.sandi[kode];
      catat(kode, [now(), 'reset', 0, 0, 'admin reset sandi']);
      o.ubah();
    } else if (d.aksi === 'atur') {
      if (!daftar().some((x) => x.kode === kode)) return {ok: false, error: 'tidak_ditemukan'};
      const sahArr = (a, maks) => Array.isArray(a) && a.length === N && a.every((x) => Number.isInteger(x) && x >= 0 && x <= maks);
      if (d.b !== undefined) { if (!sahArr(d.b, PENUH)) return {ok: false, error: 'validation'}; d.b.forEach((x, i) => ubah(kode, i, x, 'admin')); }
      else if (sahArr(d.s, MAKS_TINGKAT)) d.s.forEach((x, i) => ubah(kode, i, maskDariJumlah(x), 'admin'));
      else return {ok: false, error: 'validation'};
    } else if (d.aksi === 'reset-referral') {
      let n = 0;
      daftar().forEach((x) => { if (ubah(x.kode, IDX_REFERRAL, 0, 'admin reset referral', true)) n++; });
      if (n) o.ubah();
      d.direset = n;
    } else if (d.aksi && d.aksi !== 'daftar') return {ok: false, error: 'validation'};
    const ps = daftar().map((x) => { const sd = sandiDari(x.kode); return {...x, pin: pinDari(x.kode), sandi: !!sd, sandiT: sd ? sd.t : null, log: ((st().p[x.kode] || {}).log || []).slice(0, 10)}; });
    const log = [];
    ps.forEach((x) => ((st().p[x.kode] || {}).log || []).forEach((l) => log.push({t: l[0], kode: x.kode, nama: x.nama, sekolah: x.sekolah, misi: l[1], dari: l[2], ke: l[3], oleh: l[4], dariB: l[5] ?? null, keB: l[6] ?? null})));
    log.sort((a, b) => b.t - a.t);
    const hasil = {ok: true, misi: MISI, kunci: !!st().kunci, peserta: ps, log: log.slice(0, 200)};
    if (d.aksi === 'reset-referral') hasil.direset = d.direset;
    return hasil;
  }

  return {publik, post, admin, pinDari, MISI, SANDI_AWAL: sandiAwal};
}

module.exports = {buatKartuMisi, MISI, POIN_STEMPEL, SANDI_AWAL, IDX_REFERRAL};
