// Pantau data masuk (MRKT-135): laporan realtime untuk admin → Pengaturan.
// - Mencatat hasil setiap kiriman formulir publik (berhasil / sudah terdaftar / galat) di memori (ring buffer).
// - Membedah angka "Warga festival" di beranda: warga asli + finalis/duta + warga pembuka (dummy),
//   lalu mendiagnosis apakah angkanya bisa bergerak atau sedang "beku".
// Tidak menyimpan IP/email; contoh warga terbaru memakai nama tampil seperti di publik.
const PROVINSI = ['Aceh', 'Sumatera Utara', 'Sumatera Barat', 'Riau', 'Kepulauan Riau', 'Jambi', 'Sumatera Selatan', 'Kepulauan Bangka Belitung', 'Bengkulu', 'Lampung',
  'DKI Jakarta', 'Jawa Barat', 'Banten', 'Jawa Tengah', 'DI Yogyakarta', 'Jawa Timur', 'Bali', 'Nusa Tenggara Barat', 'Nusa Tenggara Timur',
  'Kalimantan Barat', 'Kalimantan Tengah', 'Kalimantan Selatan', 'Kalimantan Timur', 'Kalimantan Utara',
  'Sulawesi Utara', 'Gorontalo', 'Sulawesi Tengah', 'Sulawesi Barat', 'Sulawesi Selatan', 'Sulawesi Tenggara', 'Maluku', 'Maluku Utara',
  'Papua', 'Papua Barat', 'Papua Barat Daya', 'Papua Selatan', 'Papua Tengah', 'Papua Pegunungan'];
const PROV_SET = new Set(PROVINSI);
const MAKS_PERISTIWA = 500;
const JAM = 3600000;

function buatPantau(o = {}) {
  const now = o.now || Date.now;
  const hidupSejak = now();
  const peristiwa = []; // {t, form, hasil} hasil: 'ok' | 'sudah' | kode galat

  function catat(form, aksi, out) {
    const hasil = out && out.ok ? (out.sudah ? 'sudah' : 'ok') : String((out && out.error) || 'tidak_diketahui');
    peristiwa.push({t: now(), form, aksi: aksi || '', hasil});
    if (peristiwa.length > MAKS_PERISTIWA) peristiwa.splice(0, peristiwa.length - MAKS_PERISTIWA);
  }

  // Ringkasan kiriman per formulir sejak server hidup (maks 500 terakhir) + 1 jam terakhir.
  function ringkasKiriman(t) {
    const per = {};
    for (const e of peristiwa) {
      const f = per[e.form] = per[e.form] || {ok: 0, sudah: 0, galat: 0, jamIni: {ok: 0, sudah: 0, galat: 0}, kode: {}};
      const jenis = e.hasil === 'ok' || e.hasil === 'sudah' ? e.hasil : 'galat';
      f[jenis]++;
      if (t - e.t <= JAM) f.jamIni[jenis]++;
      if (jenis === 'galat') f.kode[e.hasil] = (f.kode[e.hasil] || 0) + 1;
    }
    const galatTerbaru = peristiwa.filter((e) => e.hasil !== 'ok' && e.hasil !== 'sudah').slice(-15).reverse()
      .map((e) => ({waktu: new Date(e.t).toISOString(), form: e.form, aksi: e.aksi, galat: e.hasil}));
    return {per, galatTerbaru, dicatatSejak: new Date(hidupSejak).toISOString(), jumlahDicatat: peristiwa.length};
  }

  // baris: rows tab Satu Kata (baris 0 = kepala). waktuMs: parser kolom Waktu (Code.gs waktu_).
  function bedahSatuKata(baris, waktuMs, t) {
    const isi = (baris || []).slice(1).filter((r) => r && String(r[2] || '').trim());
    const tampil = isi.filter((r) => String(r[5]).toUpperCase() !== 'TIDAK');
    const awalHari = Math.floor((t + 7 * JAM) / 86400000) * 86400000 - 7 * JAM;
    const menit = Array(60).fill(0); // kiriman per menit, 60 menit terakhir (indeks 59 = menit ini)
    let jam = 0, sepuluh = 0, hariIni = 0, terakhir = -Infinity;
    for (const r of isi) {
      const w = waktuMs(r[0]);
      if (!Number.isFinite(w)) continue;
      if (w > terakhir) terakhir = w;
      if (w >= awalHari) hariIni++;
      const umur = t - w;
      if (umur < JAM && umur >= -60000) { jam++; menit[Math.max(0, 59 - Math.floor(Math.max(0, umur) / 60000))]++; }
      if (umur < 600000 && umur >= -60000) sepuluh++;
    }
    const terbaru = isi.slice(-15).reverse().map((r) => ({waktu: String(r[0] instanceof Date ? r[0].toISOString() : r[0] || ''), kata: String(r[2] || ''), provinsi: String(r[3] || ''), sumber: String(r[4] || 'web'), tampil: String(r[5]).toUpperCase() !== 'TIDAK'}));
    return {baris: isi.length, tampil: tampil.length, disembunyikan: isi.length - tampil.length, hariIni, satuJam: jam, sepuluhMenit: sepuluh,
      terakhir: Number.isFinite(terakhir) ? new Date(terakhir).toISOString() : null, perMenit: menit, terbaru};
  }

  // Angka publik: sama persis dengan GET /api/kata (total = asli + dummy) dan kartu "Warga festival" (asli + dummy + duta).
  function bedahAngka({asli, duta, dummyCfg, dummyTampil, tampilPlaza, maksPlaza}) {
    const totalPublik = asli + dummyTampil;
    const warga = totalPublik + duta;
    const beku = !!(dummyCfg.aktif && dummyCfg.kurangi && dummyCfg.jumlah > 0 && asli < dummyCfg.jumlah);
    const catatan = [];
    if (beku) {
      catatan.push({level: 'peringatan', teks: `Angka publik BEKU di ${warga} (= ${dummyCfg.jumlah} target warga pembuka + ${duta} finalis). Mode "kurangi otomatis" aktif: tiap 1 warga asli baru, 1 warga pembuka disembunyikan, jadi totalnya tidak berubah.`});
      catatan.push({level: 'info', teks: `Angka baru bergerak setelah warga asli melewati ${dummyCfg.jumlah} (kurang ${dummyCfg.jumlah - asli} lagi), atau ubah di tab Warga Festival (matikan warga pembuka / matikan "kurangi otomatis" / turunkan jumlahnya).`});
    } else if (dummyCfg.aktif && dummyTampil > 0) {
      catatan.push({level: 'info', teks: `Warga pembuka aktif (${dummyTampil} tampil) tanpa pengurangan: angka publik naik 1 untuk setiap warga asli baru.`});
    } else {
      catatan.push({level: 'ok', teks: 'Angka publik = warga asli + finalis, naik 1 untuk setiap Satu Kata baru yang tampil.'});
    }
    if (tampilPlaza >= maksPlaza) catatan.push({level: 'info', teks: `Plaza hanya menggambar ${maksPlaza} warga sekaligus (bergilir); hitungan total tetap memakai seluruh warga.`});
    return {asli, duta, dummyTampil, totalPublik, warga, beku, tampilPlaza, maksPlaza, dummy: dummyCfg, catatan};
  }

  // Nilai provinsi di luar 38 provinsi resmi (mis. "D.I. Yogyakarta", "Kot. Semarang") → "pelajar dari N provinsi" bisa > 38.
  function bedahProvinsi(orang) {
    const semua = new Map();
    for (const o of orang) { const p = String(o[2] || '').trim(); if (p) semua.set(p, (semua.get(p) || 0) + 1); }
    const tidakBaku = [...semua.entries()].filter(([p]) => !PROV_SET.has(p)).sort((a, b) => b[1] - a[1]).map(([nama, jumlah]) => ({nama, jumlah}));
    return {terhitung: semua.size, baku: [...semua.keys()].filter((p) => PROV_SET.has(p)).length, tidakBaku};
  }

  return {catat, ringkasKiriman, bedahSatuKata, bedahAngka, bedahProvinsi, hidupSejak};
}

module.exports = {buatPantau, PROVINSI};
