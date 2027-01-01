// Evaluasi kegiatan + predikat karakter YCS 2026 (MRKT-143).
// Peserta memilih nama, memverifikasi dengan 4 digit terakhir No HP, mengisi 8 pertanyaan evaluasi,
// lalu predikat (Gold/Silver/Bronze) baru dikirim server. Predikat tidak pernah dikirim sebelum evaluasi tersimpan.
//
// Data disimpan sebagai tab biasa di Spreadsheet memori, jadi ikut primer.json + cadangan Google Sheet:
//   "Predikat Karakter" : diimpor admin dari sheet Penilaian Karakter (+ No HP dari Data Peserta)
//   "Evaluasi YCS"      : satu baris per peserta yang sudah mengisi
// Repo ini publik: nama/predikat/No HP peserta TIDAK boleh ada di kode; selalu lewat impor admin.
const crypto = require('node:crypto');
const {cocokkan} = require('./cocok-nama.cjs');

const TAB_PESERTA = 'Predikat Karakter';
const TAB_JAWABAN = 'Evaluasi YCS';
const KOLOM_PESERTA = ['ID', 'Nama', 'Sekolah', 'Kategori', 'Jumlah Love', 'HP 4 digit akhir'];
const KATEGORI = ['Gold', 'Silver', 'Bronze'];
const NILAI = ['Disiplin', 'Tanggung Jawab', 'Kerja Sama', 'Kepemimpinan', 'Empati', 'Percaya Diri', 'Kejujuran', 'Mandiri', 'Religius'];
const ASPEK = [['materi', 'Materi'], ['pemateri', 'Pemateri'], ['aktivitas', 'Aktivitas'], ['panitia', 'Pelayanan panitia'], ['penyelenggaraan', 'Penyelenggaraan']];
const KOLOM_JAWABAN = ['Waktu', 'ID', 'Nama', 'Sekolah', 'Kategori',
  '1. Kesan mengikuti YCS (1-5)', '2. Kegiatan paling bermakna & alasannya', '3. Nilai karakter yang dipelajari',
  '4. Perubahan positif (1-5)', '5. Pelajaran yang akan diterapkan',
  ...ASPEK.map(([, l]) => '6. ' + l + ' (1-5)'), '7. Saran & harapan', '8. Kesan satu kalimat', 'Perangkat'];
const BATAS = {gagalId: 5, kunciMs: 15 * 60e3, gagalIp: 40, ipMs: 60 * 60e3, tokenMs: 24 * 3600e3};

const norm = (v) => String(v ?? '').replace(/^'/, '').trim().replace(/\s+/g, ' ');
const kunciNama = (v) => norm(v).toLowerCase();
const idDari = (nama, sekolah) => 'ev-' + crypto.createHash('sha1').update(kunciNama(nama) + '|' + kunciNama(sekolah)).digest('hex').slice(0, 10);
const hp4Dari = (v) => {
  if (v && typeof v === 'object' && 'seri' in v) v = Math.round(Number(v.seri));
  const d = String(v ?? '').replace(/^'/, '').replace(/\.0+$/, '').replace(/\D/g, '');
  return d.length >= 4 ? d.slice(-4) : '';
};
const kategoriDari = (v) => { const s = norm(v).toLowerCase(); return KATEGORI.find((k) => s.startsWith(k.toLowerCase())) || ''; };
const teks = (v, min, max) => typeof v === 'string' && v.trim().length >= min && v.length <= max;
const skala = (v) => Number.isInteger(v) && v >= 1 && v <= 5;
// Cegah rumus spreadsheet dieksekusi saat data dibuka di Sheet/Excel.
const aman = (s) => (/^[=+\-@]/.test(s) ? "'" + s : s);

function buatEvaluasi(o) {
  const app = o.app;
  const now = o.now || Date.now;
  const rahasia = o.rahasia || crypto.randomBytes(32).toString('hex');
  const gagal = new Map(); // 'i:'+id | 'p:'+ip → {n, sampai}

  function tab(nama, kolom) {
    const a = app();
    let sh = a.sheets[nama];
    if (!sh) { sh = a.ss.insertSheet(nama); sh.rows.push(kolom.slice()); }
    if (!sh.rows.length) sh.rows.push(kolom.slice());
    return sh;
  }
  function peserta() {
    const sh = app().sheets[TAB_PESERTA];
    return (sh ? sh.rows.slice(1) : []).filter((r) => norm(r[0])).map((r) => ({
      id: norm(r[0]), nama: norm(r[1]), sekolah: norm(r[2]), kategori: kategoriDari(r[3]), love: Math.max(0, Math.min(2, Number(norm(r[4])) || 0)), hp4: norm(r[5]) ? hp4Dari(norm(r[5]).padStart(4, '0')) : '',
    }));
  }
  function jawaban() {
    const sh = app().sheets[TAB_JAWABAN];
    const map = new Map();
    (sh ? sh.rows.slice(1) : []).forEach((r) => { const id = norm(r[1]); if (id && !map.has(id)) map.set(id, r); });
    return map;
  }
  const cari = (id) => peserta().find((p) => p.id === String(id || ''));
  const tokenDari = (id, t) => t.toString(36) + '.' + crypto.createHmac('sha256', rahasia).update('evaluasi|' + id + '|' + t).digest('base64url').slice(0, 32);
  function tokenSah(id, tok) {
    const [t36, sig] = String(tok || '').split('.');
    const t = parseInt(t36, 36);
    if (!sig || !Number.isFinite(t) || now() - t > BATAS.tokenMs || t - now() > 60e3) return false;
    const a = Buffer.from(tokenDari(id, t)), b = Buffer.from(String(tok));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const hasil = (p) => ({nama: p.nama, sekolah: p.sekolah, kategori: p.kategori, love: p.love});

  // Buka/tutup pengisian (admin). Disimpan di state server (primer.json). Belum pernah diatur = terbuka.
  const st = () => { const s = o.state ? o.state() : (o._st = o._st || {}); s.evaluasi = s.evaluasi || {}; return s.evaluasi; };
  const terbuka = () => st().buka !== false;
  // Mode uji coba (admin): token 12 jam dari panel admin; 3 peserta tiruan, jawaban tidak disimpan, berlaku walau ditutup.
  const UJI = KATEGORI.map((k, i) => ({id: 'uji-' + k.toLowerCase(), nama: 'Peserta Uji Coba (' + k + ')', sekolah: 'Mode uji coba · jawaban tidak disimpan', kategori: k, love: 2 - i, hp4: ''}));
  const ujiDari = (t) => t.toString(36) + '.' + crypto.createHmac('sha256', rahasia).update('evaluasi-uji|' + t).digest('base64url').slice(0, 24);
  function ujiSah(tok) {
    const [t36, sig] = String(tok || '').split('.');
    const t = parseInt(t36, 36);
    if (!sig || !Number.isFinite(t) || now() - t > 12 * 3600e3 || t - now() > 60e3) return false;
    const a = Buffer.from(ujiDari(t)), b = Buffer.from(String(tok));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  function terkunci(k, maks) { const g = gagal.get(k); if (g && g.sampai < now()) { gagal.delete(k); return false; } return !!g && g.n >= maks; }
  function catatGagal(k, ms) { const g = gagal.get(k) && gagal.get(k).sampai >= now() ? gagal.get(k) : {n: 0, sampai: now() + ms}; g.n++; gagal.set(k, g); return g; }

  /* ---------- publik ---------- */
  // Daftar nama untuk dropdown (tanpa predikat & tanpa No HP).
  function daftar(uji) {
    const modeUji = ujiSah(uji);
    const ps = (modeUji ? UJI : peserta()).map((p) => ({id: p.id, nama: p.nama, sekolah: p.sekolah})).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    return {ok: true, buka: modeUji || terbuka(), uji: modeUji, peserta: ps, nilai: NILAI, aspek: ASPEK.map(([k, l]) => ({k, l}))};
  }
  const ujiCari = (p) => (ujiSah(p.uji) ? UJI.find((x) => x.id === String(p.id || '')) : null);
  function masuk(p, ip) {
    const u = ujiCari(p);
    if (u) return {ok: true, uji: true, buka: true, id: u.id, nama: u.nama, sekolah: u.sekolah, token: tokenDari(u.id, now()), sudah: false};
    const ps = cari(p.id);
    if (!ps) return {ok: false, error: 'tidak_ditemukan'};
    if (terkunci('p:' + ip, BATAS.gagalIp) || terkunci('i:' + ps.id, BATAS.gagalId)) return {ok: false, error: 'terlalu_banyak'};
    if (ps.hp4) {
      const hp = String(p.hp4 || '').replace(/\D/g, '');
      if (hp.length !== 4 || hp !== ps.hp4) {
        const g = catatGagal('i:' + ps.id, BATAS.kunciMs); catatGagal('p:' + ip, BATAS.ipMs);
        return {ok: false, error: 'hp_salah', sisa: Math.max(0, BATAS.gagalId - g.n)};
      }
    }
    gagal.delete('i:' + ps.id);
    const sudah = jawaban().has(ps.id);
    return {ok: true, buka: terbuka(), id: ps.id, nama: ps.nama, sekolah: ps.sekolah, token: tokenDari(ps.id, now()), sudah, ...(sudah ? {hasil: hasil(ps)} : {})};
  }
  // Periksa isian; kembalikan baris tab Evaluasi atau null.
  function barisDari(ps, j, perangkat) {
    if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
    const nilai = Array.isArray(j.q3) ? [...new Set(j.q3)].filter((x) => NILAI.includes(x)) : [];
    const lain = typeof j.q3lain === 'string' ? norm(j.q3lain).slice(0, 60) : '';
    const q6 = j.q6 && typeof j.q6 === 'object' ? j.q6 : {};
    const ok = skala(j.q1) && teks(j.q2, 3, 300) && (nilai.length || lain) && (Array.isArray(j.q3) ? j.q3.length <= 20 : true) && skala(j.q4) && teks(j.q5, 10, 2000)
      && ASPEK.every(([k]) => skala(q6[k])) && teks(j.q7, 10, 2000) && teks(j.q8, 3, 200);
    if (!ok) return null;
    const waktu = new Date(now());
    return [waktu, ps.id, "'" + ps.nama, "'" + ps.sekolah, ps.kategori, j.q1, aman(norm(j.q2)), aman(nilai.concat(lain ? ['Lainnya: ' + lain] : []).join(', ')), j.q4, aman(String(j.q5).trim()),
      ...ASPEK.map(([k]) => q6[k]), aman(String(j.q7).trim()), aman(norm(j.q8)), norm(perangkat).slice(0, 80)];
  }
  function kirim(p) {
    const u = ujiCari(p);
    if (u) return barisDari(u, p.jawaban, p.perangkat) ? {ok: true, uji: true, sudah: true, baru: true, hasil: hasil(u)} : {ok: false, error: 'validation'};
    const ps = cari(p.id);
    if (!ps) return {ok: false, error: 'tidak_ditemukan'};
    if (!tokenSah(ps.id, p.token)) return {ok: false, error: 'sesi_habis'};
    if (jawaban().has(ps.id)) return {ok: true, sudah: true, hasil: hasil(ps)}; // idempoten: kirim ulang tidak menggandakan baris
    if (!terbuka()) return {ok: false, error: 'ditutup'};
    const baris = barisDari(ps, p.jawaban, p.perangkat);
    if (!baris) return {ok: false, error: 'validation'};
    tab(TAB_JAWABAN, KOLOM_JAWABAN).rows.push(baris);
    if (o.ubah) o.ubah();
    return {ok: true, sudah: true, baru: true, hasil: hasil(ps)};
  }
  // Buka ulang hasil di perangkat yang sama (token tersimpan di perangkat) tanpa verifikasi ulang.
  function lihat(p) {
    const u = ujiCari(p);
    if (u) return {ok: true, uji: true, buka: true, id: u.id, nama: u.nama, sekolah: u.sekolah, sudah: false, token: tokenDari(u.id, now())};
    const ps = cari(p.id);
    if (!ps) return {ok: false, error: 'tidak_ditemukan'};
    if (!tokenSah(ps.id, p.token)) return {ok: false, error: 'sesi_habis'};
    const sudah = jawaban().has(ps.id);
    return {ok: true, buka: terbuka(), id: ps.id, nama: ps.nama, sekolah: ps.sekolah, sudah, token: tokenDari(ps.id, now()), ...(sudah ? {hasil: hasil(ps)} : {})};
  }
  function post(p, ip) {
    if (p.aksi === 'masuk') return masuk(p, ip);
    if (p.aksi === 'kirim') return kirim(p);
    if (p.aksi === 'lihat') return lihat(p);
    return {ok: false, error: 'validation'};
  }

  /* ---------- admin ---------- */
  function ringkas() {
    const ps = peserta(), jw = jawaban();
    const rata = (i) => { const v = [...jw.values()].map((r) => Number(r[i])).filter((x) => x >= 1 && x <= 5); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 100) / 100 : null; };
    const per = {}; KATEGORI.forEach((k) => { per[k] = {total: 0, terisi: 0}; });
    ps.forEach((x) => { if (per[x.kategori]) { per[x.kategori].total++; if (jw.has(x.id)) per[x.kategori].terisi++; } });
    return {ok: true, buka: terbuka(), peserta: ps.length, terisi: ps.filter((x) => jw.has(x.id)).length, tanpaHp: ps.filter((x) => !x.hp4).length, perKategori: per,
      rata: {kesan: rata(5), perubahan: rata(8), ...Object.fromEntries(ASPEK.map(([k], i) => [k, rata(10 + i)]))},
      daftar: ps.map((x) => { const r = jw.get(x.id); return {id: x.id, nama: x.nama, sekolah: x.sekolah, kategori: x.kategori, love: x.love, adaHp: !!x.hp4, terisi: !!r, waktu: r && r[0] instanceof Date ? r[0].toISOString() : r ? String(r[0]) : ''}; }).sort((a, b) => a.nama.localeCompare(b.nama, 'id'))};
  }
  // peserta: [{nama, sekolah, kategori, love, hp}] → ganti isi tab Predikat Karakter. Jawaban yang sudah masuk tetap.
  // Tiap baris dicocokkan ke database sistem (tab Finalis / Duta): bila cocok, ID = kode duta dan nama/sekolah mengikuti
  // database (sama dengan Kartu Misi & beranda). Yang tidak cocok tetap diimpor dengan nama dari file, dan dilaporkan.
  // uji: true → hanya laporan pencocokan, tidak menyimpan.
  function impor(list, uji) {
    if (!Array.isArray(list) || !list.length || list.length > 5000) return {ok: false, error: 'validation'};
    const db = o.duta ? o.duta().semua().map((d) => ({kode: d.kode, nama: norm(d.nama), sekolah: norm(d.sekolah)})) : [];
    const valid = [], salah = [];
    list.forEach((x, i) => {
      const nama = norm(x && x.nama), sekolah = norm(x && x.sekolah), kategori = kategoriDari(x && x.kategori);
      if (!nama || nama.length > 120 || sekolah.length > 160 || !kategori) salah.push(i + 1);
      else valid.push({baris: i + 1, nama, sekolah, kategori, love: Math.max(0, Math.min(2, Number(x.love) || 0)), hp4: hp4Dari(x.hp)});
    });
    const hasilCocok = db.length ? cocokkan(valid, db) : valid.map((x, i) => ({i, db: null}));
    const rows = [], lihatId = new Set(), beda = [], tidakCocok = [];
    valid.forEach((x, i) => {
      const d = hasilCocok[i].db;
      const nama = d ? d.nama : x.nama, sekolah = d ? d.sekolah : x.sekolah, id = d ? d.kode : idDari(x.nama, x.sekolah);
      if (lihatId.has(id)) { salah.push(x.baris); return; }
      lihatId.add(id);
      if (!d && db.length) tidakCocok.push({nama: x.nama, sekolah: x.sekolah});
      if (d && nama.toLowerCase() !== x.nama.toLowerCase()) beda.push({file: x.nama, database: nama, sekolah});
      rows.push([id, "'" + nama, "'" + sekolah, x.kategori, x.love, x.hp4 ? "'" + x.hp4 : '']);
    });
    const laporan = {cocok: rows.length - tidakCocok.length, tidakCocok, beda, salah, adaDatabase: db.length > 0, jumlahDatabase: db.length};
    if (uji) return {ok: true, uji: true, ...laporan, jumlah: rows.length};
    if (!rows.length) return {ok: false, error: 'validation', salah};
    const sh = tab(TAB_PESERTA, KOLOM_PESERTA);
    sh.rows.splice(0, sh.rows.length, KOLOM_PESERTA.slice(), ...rows);
    if (o.ubah) o.ubah();
    return {...ringkas(), diimpor: rows.length, ...laporan};
  }
  function ekspor() {
    const sh = app().sheets[TAB_JAWABAN];
    const jw = jawaban();
    const sel = (v) => (v instanceof Date ? v.toISOString() : norm(v));
    return {ok: true, header: KOLOM_JAWABAN, rows: (sh ? sh.rows.slice(1) : []).map((r) => r.map(sel)),
      belum: peserta().filter((x) => !jw.has(x.id)).map((x) => [x.nama, x.sekolah, x.kategori])};
  }
  function hapus(id) {
    const sh = app().sheets[TAB_JAWABAN];
    if (!sh) return {ok: false, error: 'tidak_ditemukan'};
    const i = sh.rows.findIndex((r, k) => k > 0 && norm(r[1]) === String(id || ''));
    if (i < 1) return {ok: false, error: 'tidak_ditemukan'};
    sh.rows.splice(i, 1);
    if (o.ubah) o.ubah();
    return ringkas();
  }
  // Isi template Excel: semua peserta database (tab Finalis) + predikat yang sudah diimpor (bila ada).
  function template() {
    const ada = new Map(peserta().map((p) => [p.id, p]));
    const db = o.duta ? o.duta().semua() : [];
    const rows = db.map((d) => { const p = ada.get(d.kode); return [norm(d.nama), norm(d.sekolah), p ? p.kategori : '', p ? String(p.love) : '', p && p.hp4 ? p.hp4 : '']; });
    const lain = peserta().filter((p) => !db.some((d) => d.kode === p.id)).map((p) => [p.nama, p.sekolah, p.kategori, String(p.love), p.hp4]);
    return {ok: true, kolom: ['Nama', 'Sekolah', 'Kategori', 'Love', 'No HP'], rows: rows.concat(lain).sort((a, b) => a[0].localeCompare(b[0], 'id'))};
  }
  function admin(d) {
    d = d || {};
    if (d.aksi === 'ringkas') return ringkas();
    if (d.aksi === 'impor') return impor(d.peserta, d.uji === true);
    if (d.aksi === 'ekspor') return ekspor();
    if (d.aksi === 'hapus') return hapus(d.id);
    if (d.aksi === 'buka') { if (typeof d.buka !== 'boolean') return {ok: false, error: 'validation'}; st().buka = d.buka; if (o.ubah) o.ubah(); return ringkas(); }
    if (d.aksi === 'uji') return {ok: true, uji: ujiDari(now()), berlakuJam: 12};
    if (d.aksi === 'template') return template();
    return {ok: false, error: 'validation'};
  }

  return {daftar, post, admin, idDari, TAB_PESERTA, TAB_JAWABAN};
}

module.exports = {buatEvaluasi, idDari, hp4Dari, NILAI, ASPEK, KOLOM_JAWABAN};
