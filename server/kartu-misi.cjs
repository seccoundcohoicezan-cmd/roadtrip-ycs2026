// Kartu Misi peserta lolos (MRKT-124): 10 misi × 3 tingkat, 1 tingkat = 1 stempel = 10 poin (maks 30 stempel / 300 poin).
// Peserta = baris tab Finalis (sama dengan Duta, kode `duta-xxxxxx`). Peserta sendiri yang mencatat stempel yang sudah
// diberikan Kakak Pembimbing di /kartu-misi/ memakai PIN pribadi; semua orang bisa melihat progresnya di beranda.
// Masuk pertama kali memakai SANDI AWAL template yang sama untuk semua (MRKT-138: `12345678`, agar tidak menyulitkan);
// peserta langsung wajib membuat sandi pribadi. Admin "Reset sandi" = sandi pribadi dihapus → kembali ke sandi awal.
// State disimpan di state server (primer.json) seperti kata duta: st.kartuMisi = {p: {kode: {s: [10], t, log[]}}, ver: {kode: n}, kunci}.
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
  const stempelDari = (kode) => { const r = st().p[kode]; return r && Array.isArray(r.s) ? MISI.map((_, i) => Math.max(0, Math.min(MAKS_TINGKAT, r.s[i] | 0))) : new Array(N).fill(0); };
  const jumlah = (s) => s.reduce((a, b) => a + b, 0);

  // Semua peserta + stempel + peringkat (seri = peringkat sama). Peserta tanpa stempel tidak diberi peringkat.
  function daftar() {
    const ps = o.duta().semua().map((d) => {
      const s = stempelDari(d.kode), stempel = jumlah(s);
      return {kode: d.kode, nama: d.nama, sekolah: d.sekolah, kota: d.kota, provinsi: d.provinsi, foto: urlFoto(d.foto), s, stempel, poin: stempel * POIN_STEMPEL, selesai: s.filter((x) => x === MAKS_TINGKAT).length, t: (st().p[d.kode] || {}).t || null};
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
  function ubah(kode, misi, nilai, oleh) {
    const k = st(), r = k.p[kode] || {s: new Array(N).fill(0), log: []};
    r.s = stempelDari(kode);
    const dari = r.s[misi];
    if (dari === nilai) return false;
    r.s[misi] = nilai; r.t = now();
    k.p[kode] = r;
    catat(kode, [now(), misi, dari, nilai, oleh]);
    o.ubah();
    return true;
  }
  const sandiValid = (x) => typeof x === 'string' && x.length >= 6 && x.length <= 40 && /\S/.test(x);

  // POST publik: masuk · sandi (buat/ganti sandi pribadi) · simpan (misi 0–9, stempel 0–3). Stempel = jumlah tingkat
  // yang sudah dicapai, jadi otomatis berurutan (Tingkat 1 → 2 → 3) sesuai aturan kartu.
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
    const misi = Number(p.misi), nilai = Number(p.stempel);
    if (!Number.isInteger(misi) || misi < 0 || misi >= N || !Number.isInteger(nilai) || nilai < 0 || nilai > MAKS_TINGKAT) return {ok: false, error: 'validation'};
    ubah(kode, misi, nilai, 'peserta');
    return {ok: true, peserta: daftar().find((x) => x.kode === kode)};
  }

  // Admin (POST /api/admin → admin-primer, perintah 'kartu-misi'): daftar + PIN, ubah stempel, reset sandi/PIN, kunci,
  // dan `log` = 200 perubahan terbaru semua peserta (siapa, misi apa, dari → ke, oleh peserta/admin, kapan).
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
      if (!Array.isArray(d.s) || d.s.length !== N || !d.s.every((x) => Number.isInteger(x) && x >= 0 && x <= MAKS_TINGKAT)) return {ok: false, error: 'validation'};
      d.s.forEach((x, i) => ubah(kode, i, x, 'admin'));
    } else if (d.aksi && d.aksi !== 'daftar') return {ok: false, error: 'validation'};
    const ps = daftar().map((x) => { const sd = sandiDari(x.kode); return {...x, pin: pinDari(x.kode), sandi: !!sd, sandiT: sd ? sd.t : null, log: ((st().p[x.kode] || {}).log || []).slice(0, 10)}; });
    const log = [];
    ps.forEach((x) => ((st().p[x.kode] || {}).log || []).forEach((l) => log.push({t: l[0], kode: x.kode, nama: x.nama, sekolah: x.sekolah, misi: l[1], dari: l[2], ke: l[3], oleh: l[4]})));
    log.sort((a, b) => b.t - a.t);
    return {ok: true, misi: MISI, kunci: !!st().kunci, peserta: ps, log: log.slice(0, 200)};
  }

  return {publik, post, admin, pinDari, MISI, SANDI_AWAL: sandiAwal};
}

module.exports = {buatKartuMisi, MISI, POIN_STEMPEL, SANDI_AWAL};
