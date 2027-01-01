// Mencocokkan nama peserta dari file panitia dengan database sistem (tab Finalis) — MRKT-143.
// Ejaan sering berbeda: disingkat ("Natasya Shakeila" vs "Natasya Shakeila Amalia"), salah ketik ("Thariq"/"Thaariq"),
// tanpa spasi ("Muhammadilham"), atau nama depan disingkat ("M.Khairul Anam"). Sekolah dipakai sebagai penentu.
const huruf = (s) => String(s || '').normalize('NFKD').toLowerCase().replace(/[^a-z]/g, '');
const kata = (s) => String(s || '').normalize('NFKD').toLowerCase().replace(/['’`]/g, '').split(/[^a-z]+/).filter((k) => k.length >= 3);
const SINGKAT = {negeri: 'n', sman: 'sma n', smkn: 'smk n', smpn: 'smp n', man: 'ma n', swasta: 's', smas: 'sma s', smks: 'smk s'};
function kataSekolah(s) {
  const t = String(s || '').toLowerCase().split(',')[0].replace(/[.()]/g, ' ').split(/\s+/).filter(Boolean)
    .flatMap((k) => (SINGKAT[k] || k).split(' ')).map((k) => (/^\d+$/.test(k) ? String(Number(k)) : k))
    .filter((k) => !['kab', 'kota', 'kabupaten'].includes(k));
  return new Set(t);
}
function skorSekolah(a, b) {
  const x = kataSekolah(a), y = kataSekolah(b);
  if (!x.size || !y.size) return 0;
  let sama = 0; x.forEach((k) => { if (y.has(k)) sama++; });
  const angkaX = [...x].filter((k) => /^\d+$/.test(k)), angkaY = [...y].filter((k) => /^\d+$/.test(k));
  if (angkaX.length && angkaY.length && !angkaX.some((k) => angkaY.includes(k))) return 0; // SMA 3 ≠ SMA 7
  return sama / Math.min(x.size, y.size);
}
function jarak(a, b) {
  const m = a.length, n = b.length; let p = Array.from({length: n + 1}, (_, j) => j);
  for (let i = 1; i <= m; i++) { const q = [i]; for (let j = 1; j <= n; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; }
  return p[n];
}
// Skor kemiripan nama 0..1 (1 = identik setelah normalisasi huruf).
function skorNama(a, b) {
  const x = huruf(a), y = huruf(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const [pendek, panjang] = x.length <= y.length ? [x, y] : [y, x];
  if (pendek.length >= 5 && panjang.startsWith(pendek)) return 0.9;
  const rasio = 1 - jarak(x, y) / Math.max(x.length, y.length);
  const ka = kata(a), kb = kata(b);
  const samaKata = ka.filter((k) => kb.some((j) => j === k || (k.length >= 5 && j.length >= 5 && 1 - jarak(k, j) / Math.max(k.length, j.length) >= 0.8))).length;
  const skorKata = samaKata >= 2 ? 0.85 : samaKata === 1 && ka[0] && kb[0] && ka[0] === kb[0] ? 0.6 : 0;
  return Math.max(rasio >= 0.8 ? rasio : 0, skorKata);
}

// list: [{nama, sekolah, ...}], db: [{kode, nama, sekolah}] → [{i, db|null, skor}] (satu baris db hanya dipakai sekali).
function cocokkan(list, db) {
  const kandidat = [];
  list.forEach((x, i) => db.forEach((d, j) => {
    const sn = skorNama(x.nama, d.nama);
    if (!sn) return;
    const ss = skorSekolah(x.sekolah, d.sekolah);
    // Nama identik cukup; nama mirip wajib didukung sekolah yang sama.
    const ok = sn === 1 ? true : sn >= 0.85 ? ss >= 0.5 : ss >= 0.75;
    if (ok) kandidat.push({i, j, skor: sn + ss * 0.5});
  }));
  kandidat.sort((a, b) => b.skor - a.skor);
  const pakaiI = new Map(), pakaiJ = new Set();
  kandidat.forEach((k) => { if (!pakaiI.has(k.i) && !pakaiJ.has(k.j)) { pakaiI.set(k.i, k); pakaiJ.add(k.j); } });
  return list.map((x, i) => { const k = pakaiI.get(i); return {i, db: k ? db[k.j] : null, skor: k ? Math.round(k.skor * 100) / 100 : 0}; });
}

module.exports = {cocokkan, skorNama, skorSekolah};
