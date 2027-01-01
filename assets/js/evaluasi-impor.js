// Impor data Predikat Karakter untuk Evaluasi YCS (MRKT-143) — dipakai panel admin.
// Sumber 1 (disarankan): workbook panitia "DATA KEGIATAN YCS" → sheet "Penilaian Karakter" (Nama, 1 Love, 2 Love, Kategori,
//   sekolah di kolom setelah Hadiah) + sheet "Data Peserta" (Nama Lengkap, No HP, Sekolah) untuk 4 digit HP verifikasi.
// Sumber 2: satu sheet sederhana dengan kolom Nama, Sekolah, Kategori, Love, No HP.
(function (root) {
  'use strict';
  const norm = (v) => String(v && typeof v === 'object' && 'seri' in v ? v.seri : v ?? '').trim().replace(/\s+/g, ' ');
  const kunci = (v) => norm(v).toLowerCase();
  const sel = (v) => (v && typeof v === 'object' && 'seri' in v ? v : norm(v));

  // Cari baris judul yang memuat semua kata wajib (tidak peka huruf besar/kecil).
  function judul(rows, wajib) {
    for (let y = 0; y < Math.min(rows.length, 30); y++) {
      const h = (rows[y] || []).map(kunci);
      if (wajib.every((w) => h.some((x) => x === w))) return {y, h};
    }
    return null;
  }
  const kol = (h, ...nama) => { for (const n of nama) { const i = h.indexOf(n); if (i >= 0) return i; } return -1; };

  // rowsPK: baris sheet Penilaian Karakter (atau sheet sederhana); rowsDP: baris sheet Data Peserta (opsional).
  function pesertaDari(rowsPK, rowsDP) {
    const j = judul(rowsPK || [], ['nama', 'kategori']);
    if (!j) throw new Error('kolom_tidak_ada');
    const iNama = kol(j.h, 'nama'), iKat = kol(j.h, 'kategori'), iL1 = kol(j.h, '1 love'), iL2 = kol(j.h, '2 love'), iLove = kol(j.h, 'love', 'jumlah love');
    const iHadiah = kol(j.h, 'hadiah');
    let iSek = kol(j.h, 'sekolah', 'asal sekolah');
    if (iSek < 0 && iHadiah >= 0) iSek = iHadiah + 1; // sheet panitia: sekolah tanpa judul, tepat setelah Hadiah
    const iHp = kol(j.h, 'no hp', 'hp', 'nomor hp', 'no wa');
    const dp = new Map();
    const jd = rowsDP && judul(rowsDP, ['nama lengkap', 'no hp']);
    if (jd) {
      const a = kol(jd.h, 'nama lengkap'), b = kol(jd.h, 'no hp'), c = kol(jd.h, 'sekolah'), s = kol(jd.h, 'status keikutsertaan');
      rowsDP.slice(jd.y + 1).forEach((r) => {
        const k = kunci(r[a]);
        if (!k) return;
        const lama = dp.get(k), aktif = s < 0 || !/mundur|tidak/i.test(norm(r[s]));
        if (!lama || (aktif && !lama.aktif)) dp.set(k, {hp: sel(r[b]), sekolah: norm(r[c]), aktif});
      });
    }
    const peserta = [], lewat = [];
    let cocokHp = 0;
    rowsPK.slice(j.y + 1).forEach((r, i) => {
      const nama = norm(r[iNama]);
      if (!nama) return;
      const d = dp.get(kunci(nama));
      const kategori = norm(r[iKat]);
      if (!/^(gold|silver|bronze)/i.test(kategori)) { lewat.push({baris: j.y + i + 2, nama, alasan: 'kategori kosong/tidak dikenal'}); return; }
      const love = iLove >= 0 ? Number(norm(r[iLove])) || 0 : [iL1, iL2].filter((x) => x >= 0 && /love/i.test(norm(r[x]))).length;
      const hp = iHp >= 0 && norm(r[iHp]) ? sel(r[iHp]) : d ? d.hp : '';
      if (norm(hp).replace(/\D/g, '').length >= 4) cocokHp++;
      peserta.push({nama, sekolah: (iSek >= 0 ? norm(r[iSek]) : '') || (d ? d.sekolah : ''), kategori, love, hp});
    });
    const per = {Gold: 0, Silver: 0, Bronze: 0};
    peserta.forEach((p) => { const k = Object.keys(per).find((x) => p.kategori.toLowerCase().startsWith(x.toLowerCase())); if (k) per[k]++; });
    return {peserta, lewat, cocokHp, perKategori: per};
  }

  const api = {pesertaDari};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.YCS_EVALUASI_IMPOR = api;
})(typeof window !== 'undefined' ? window : globalThis);
