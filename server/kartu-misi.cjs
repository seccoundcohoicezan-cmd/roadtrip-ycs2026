// Kartu Misi peserta lolos (MRKT-124): 10 misi × 3 tingkat, 1 tingkat = 1 stempel = 10 poin (maks 30 stempel / 300 poin).
// Peserta = baris tab Finalis (sama dengan Duta, kode `duta-xxxxxx`). Peserta sendiri yang mencatat stempel yang sudah
// diberikan Kakak Pembimbing di /kartu-misi/ memakai PIN pribadi; semua orang bisa melihat progresnya di beranda.
// PIN = HMAC(PRIMARY_SECRET, kode + versi) → tidak perlu disimpan; admin bisa "ganti PIN" (versi naik) bila PIN bocor.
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
const PIN_HURUF = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // tanpa 0/O/1/I/L agar tidak tertukar saat dibacakan

function buatKartuMisi(o) {
  const now = o.now || Date.now;
  const rahasia = o.rahasia || crypto.randomBytes(32).toString('hex'); // tanpa rahasia (uji): PIN berubah tiap restart
  const st = () => { const s = o.state(); s.kartuMisi = s.kartuMisi || {}; const k = s.kartuMisi; k.p = k.p || {}; k.ver = k.ver || {}; return k; };
  const gagal = new Map(); // 'k:'+kode | 'i:'+ip → {n, sampai}

  const pinDari = (kode) => {
    const h = crypto.createHmac('sha256', rahasia).update('kartu-misi|' + kode + '|' + (st().ver[kode] || 0)).digest();
    let s = ''; for (let i = 0; i < 6; i++) s += PIN_HURUF[h[i] % PIN_HURUF.length];
    return s;
  };
  const samaPin = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
  const stempelDari = (kode) => { const r = st().p[kode]; return r && Array.isArray(r.s) ? MISI.map((_, i) => Math.max(0, Math.min(MAKS_TINGKAT, r.s[i] | 0))) : new Array(N).fill(0); };
  const jumlah = (s) => s.reduce((a, b) => a + b, 0);

  // Semua peserta + stempel + peringkat (seri = peringkat sama). Peserta tanpa stempel tidak diberi peringkat.
  function daftar() {
    const dl = o.duta().lihat();
    const ps = (dl.ok ? dl.duta : []).map((d) => {
      const s = stempelDari(d.kode), stempel = jumlah(s);
      return {kode: d.kode, nama: d.nama, sekolah: d.sekolah, kota: d.kota, provinsi: d.provinsi, s, stempel, poin: stempel * POIN_STEMPEL, selesai: s.filter((x) => x === MAKS_TINGKAT).length, t: (st().p[d.kode] || {}).t || null};
    });
    const urut = ps.slice().sort((a, b) => b.stempel - a.stempel || (a.t || 0) - (b.t || 0) || a.nama.localeCompare(b.nama, 'id'));
    let rank = 0, lalu = -1;
    urut.forEach((p, i) => { if (p.stempel !== lalu) { rank = i + 1; lalu = p.stempel; } p.peringkat = p.stempel ? rank : null; });
    return urut;
  }
  const publik = () => ({ok: true, misi: MISI, poinStempel: POIN_STEMPEL, maksTingkat: MAKS_TINGKAT, kunci: !!st().kunci, peserta: daftar(), diperbarui: new Date(now()).toISOString()});

  function batas(kunci) { const g = gagal.get(kunci); return g && g.sampai > now() ? g.n : 0; }
  function catatGagal(kunci) { const g = gagal.get(kunci); const baru = g && g.sampai > now() ? g : {n: 0, sampai: now() + 15 * 60e3}; baru.n++; gagal.set(kunci, baru); }
  // Verifikasi kode + PIN: maks 8 salah per peserta & 30 salah per IP dalam 15 menit.
  function sahkan(p, ip) {
    const kode = String((p && p.kode) || '').trim().toLowerCase();
    if (!/^duta-[a-z0-9]{6}$/.test(kode)) return {error: 'validation'};
    if (batas('k:' + kode) >= 8 || batas('i:' + ip) >= 30) return {error: 'terlalu_banyak'};
    const peserta = daftar().find((x) => x.kode === kode);
    if (!peserta) return {error: 'tidak_ditemukan'};
    const pin = String(p.pin || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!samaPin(pin, pinDari(kode))) { catatGagal('k:' + kode); catatGagal('i:' + ip); return {error: 'pin_salah'}; }
    return {peserta};
  }
  function ubah(kode, misi, nilai, oleh) {
    const k = st(), r = k.p[kode] || {s: new Array(N).fill(0), log: []};
    r.s = stempelDari(kode);
    const dari = r.s[misi];
    if (dari === nilai) return false;
    r.s[misi] = nilai; r.t = now();
    r.log = [[now(), misi, dari, nilai, oleh], ...(r.log || [])].slice(0, 40);
    k.p[kode] = r;
    o.ubah();
    return true;
  }

  // POST publik: masuk (cek PIN) · simpan (misi 0–9, stempel 0–3). Stempel = jumlah tingkat yang sudah dicapai,
  // jadi otomatis berurutan (Tingkat 1 → 2 → 3) sesuai aturan kartu.
  function post(p, ip) {
    if (!p || !['masuk', 'simpan'].includes(p.aksi)) return {ok: false, error: 'validation'};
    const v = sahkan(p, ip || 'x');
    if (v.error) return {ok: false, error: v.error};
    if (p.aksi === 'masuk') return {ok: true, peserta: v.peserta, kunci: !!st().kunci};
    if (st().kunci) return {ok: false, error: 'terkunci'};
    const misi = Number(p.misi), nilai = Number(p.stempel);
    if (!Number.isInteger(misi) || misi < 0 || misi >= N || !Number.isInteger(nilai) || nilai < 0 || nilai > MAKS_TINGKAT) return {ok: false, error: 'validation'};
    ubah(v.peserta.kode, misi, nilai, 'peserta');
    return {ok: true, peserta: daftar().find((x) => x.kode === v.peserta.kode)};
  }

  // Admin (POST /api/admin → admin-primer, perintah 'kartu-misi'): daftar + PIN, ubah stempel, ganti PIN, kunci.
  function admin(d) {
    d = d || {};
    const kode = String(d.kode || '').toLowerCase();
    if (d.aksi === 'kunci') { st().kunci = !!d.kunci; o.ubah(); }
    else if (d.aksi === 'pin-baru') {
      if (!daftar().some((x) => x.kode === kode)) return {ok: false, error: 'tidak_ditemukan'};
      const k = st(); k.ver[kode] = (k.ver[kode] || 0) + 1; o.ubah();
    } else if (d.aksi === 'atur') {
      if (!daftar().some((x) => x.kode === kode)) return {ok: false, error: 'tidak_ditemukan'};
      if (!Array.isArray(d.s) || d.s.length !== N || !d.s.every((x) => Number.isInteger(x) && x >= 0 && x <= MAKS_TINGKAT)) return {ok: false, error: 'validation'};
      d.s.forEach((x, i) => ubah(kode, i, x, 'admin'));
    } else if (d.aksi && d.aksi !== 'daftar') return {ok: false, error: 'validation'};
    const ps = daftar().map((x) => ({...x, pin: pinDari(x.kode), log: ((st().p[x.kode] || {}).log || []).slice(0, 10)}));
    return {ok: true, misi: MISI, kunci: !!st().kunci, peserta: ps};
  }

  return {publik, post, admin, pinDari, MISI};
}

module.exports = {buatKartuMisi, MISI, POIN_STEMPEL};
