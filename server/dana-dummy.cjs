// Pemenang Dana Kaget dummy (MRKT-139): meramaikan papan & notifikasi "baru saja dapat" di beranda.
// Hanya tampilan: TIDAK masuk Sheet, daftar Penerima admin, pembayaran, maupun sisa dana kode.
// Format publik sama dengan pemenang asli ({n, p, rp, t}) dan diselipkan di antara mereka.
// Pemenang muncul bertahap (tersebar selama `sebar` menit sejak disimpan) agar notifikasi terasa hidup.
const {buatOtomatis} = require('./dummy.cjs');

const MAKS_JUMLAH = 200;
const BAWAAN = {aktif: false, jumlah: 20, min: 30000, maks: 150000, sebar: 180, seed: 1, sejak: 0};

function acak(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const iso = (ms) => new Date(ms + 7 * 3600e3).toISOString().slice(0, 19) + '+07:00';

function buatDanaDummy({state: ambilState, ubah = () => {}, now = Date.now}) {
  let cadangan = {};
  const state = () => (ambilState && ambilState()) || cadangan;
  const konfig = () => ({...BAWAAN, ...(state().danaDummy || {})});

  // Semua pemenang dummy (deterministik dari seed): [{n, p, rp, t(ms)}], urut waktu muncul. Dimemo per konfigurasi.
  let memo = {kunci: '', v: []};
  function daftar(c = konfig()) {
    if (!c.jumlah) return [];
    const kunci = [c.jumlah, c.min, c.maks, c.sebar, c.seed, c.sejak].join('|');
    if (memo.kunci === kunci) return memo.v;
    memo = {kunci, v: hitung(c)};
    return memo.v;
  }
  function hitung(c) {
    const r = acak(c.seed * 7919 + 17), langkah = 1000;
    const nama = buatOtomatis(c.jumlah, c.seed * 104729 + 3);
    const sebarMs = c.sebar * 60e3;
    return nama.map(([n, , p], i) => {
      // Nominal bulat ribuan, condong ke tengah rentang (rata-rata dua angka acak).
      const u = (r() + r()) / 2;
      const rp = Math.min(c.maks, Math.max(c.min, Math.round((c.min + u * (c.maks - c.min)) / langkah) * langkah));
      // ±25% sudah "terjadi" sebelum disimpan, sisanya muncul bertahap sampai `sebar` menit.
      const posisi = c.jumlah > 1 ? i / (c.jumlah - 1) : 0;
      const t = c.sejak + Math.round((posisi * 1.25 - 0.25) * sebarMs + (r() - 0.5) * Math.min(sebarMs / c.jumlah, 10 * 60e3));
      return {n, p, rp, t};
    }).sort((a, b) => a.t - b.t);
  }
  const tampil = (c = konfig(), t = now()) => (c.aktif ? daftar(c).filter((x) => x.t <= t) : []);

  // Gabungkan ke respons publik GET /api/dana (objek baru; respons asli dari Code.gs tidak diubah).
  function gabung(d) {
    const dm = tampil();
    if (!d || d.ok !== true || !dm.length) return d;
    const out = {...d};
    out.terbaru = (d.terbaru || []).concat(dm.map((x) => ({n: x.n, p: x.p, rp: x.rp, t: iso(x.t)})))
      .sort((a, b) => (Date.parse(b.t) || 0) - (Date.parse(a.t) || 0)).slice(0, 8);
    const put = (d.putaran || []).slice();
    const p0 = put[0] ? {...put[0]} : {label: 'Dana Kaget', terbagi: 0, penerima: 0, habis: false, pemenang: []};
    p0.pemenang = (p0.pemenang || []).concat(dm.map((x) => ({n: x.n, p: x.p, rp: x.rp}))).sort((a, b) => b.rp - a.rp).slice(0, 10);
    p0.terbagi = (Number(p0.terbagi) || 0) + dm.reduce((a, x) => a + x.rp, 0);
    p0.penerima = (Number(p0.penerima) || 0) + dm.length;
    put[0] = p0;
    out.putaran = put;
    return out;
  }

  const bulat = (v, a, b) => Math.min(b, Math.max(a, Math.round(Number(v) || 0)));
  function ringkas() {
    const c = konfig(), semua = daftar(c), t = now();
    return {ok: true, ...c, maksJumlah: MAKS_JUMLAH, tampil: c.aktif ? semua.filter((x) => x.t <= t).length : 0,
      daftar: semua.map((x) => ({n: x.n, p: x.p, rp: x.rp, t: iso(x.t), muncul: c.aktif && x.t <= t}))};
  }
  // Admin: {aksi: 'dana-dummy-lihat'} | {aksi: 'dana-dummy-simpan', aktif, jumlah, min, maks, sebar, acakUlang}
  function admin(p) {
    if (!p || p.aksi === 'dana-dummy-lihat') return ringkas();
    if (p.aksi !== 'dana-dummy-simpan') return {ok: false, error: 'validation'};
    const lama = konfig();
    const min = bulat(p.min, 1000, 1e7), maks = bulat(p.maks, 1000, 1e7);
    if (maks < min) return {ok: false, error: 'nominal_tidak_valid'};
    const baru = {aktif: !!p.aktif, jumlah: bulat(p.jumlah, 0, MAKS_JUMLAH), min, maks, sebar: bulat(p.sebar, 0, 1440), seed: lama.seed, sejak: lama.sejak};
    // Jadwal kemunculan dihitung ulang dari sekarang saat dinyalakan, saat diacak ulang, atau saat jumlah/sebaran berubah.
    const ulang = p.acakUlang || (baru.aktif && !lama.aktif) || baru.jumlah !== lama.jumlah || baru.sebar !== lama.sebar || baru.min !== lama.min || baru.maks !== lama.maks;
    if (p.acakUlang) baru.seed = (lama.seed % 1e6) + 1;
    if (ulang || !baru.sejak) baru.sejak = now();
    const s = state();
    s.danaDummy = baru;
    ubah();
    return ringkas();
  }
  return {konfig, daftar, tampil, gabung, admin};
}

module.exports = {buatDanaDummy, MAKS_JUMLAH};
