// Gambar pop-up di alamat TETAP: GET /api/popup-tampil?w=480|640|800.
// Gambar pop-up adalah LCP beranda di HP. Dengan alamat tetap di domain sendiri, <head> bisa mem-preload-nya
// sejak byte pertama HTML, tanpa menunggu /api/config dan tanpa membuka koneksi baru ke Google.
// Sumber mengikuti pengaturan popup_gambar: unggahan admin (/api/popup-gambar) dilayani langsung, gambar Google Drive
// diambil sekali oleh server (ukuran sesuai w) lalu disimpan di memori, URL https lain dialihkan (302).
const crypto = require('node:crypto');

const LEBAR = [480, 640, 800]; // 480 = HP (MRKT-118: pop-up ±412 px CSS, 640 kebesaran)
const SEGAR_MS = 10 * 60 * 1000; // ambil ulang dari Drive tiap 10 menit (isi file Drive bisa diganti tanpa ganti ID)
const MAKS_BYTE = 2 * 1024 * 1024;
const MIME = /^image\/(jpeg|png|webp|gif|avif)$/;
// Browser & CDN boleh menyimpan sebentar; setelah admin mengganti gambar, paling lama ±1 menit masih gambar lama.
const CACHE = 'public, max-age=60, s-maxage=60, stale-while-revalidate=600';
const CACHE_KOSONG = 'public, max-age=0, s-maxage=30';
const DRIVE = /^(https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]{20,})(?:=[\w-]*)?$/;

function buatPopupTampil({config, gambar, ambil = (u, o) => fetch(u, o), jam = Date.now}) {
  const simpanan = new Map(); // url sumber → {t, buf, mime}
  const berjalan = new Map(); // url sumber → Promise (satu unduhan untuk banyak permintaan bersamaan)

  const kosong = () => ({kode: 404, body: {ok: false, error: 'tidak_ada'}, cache: CACHE_KOSONG});
  const biner = (buf, mime, v) => ({kode: 200, mentah: buf, cache: CACHE, header: {'Content-Type': mime, ETag: '"' + v + '"'}});

  async function unduh(src) {
    const r = await ambil(src, {redirect: 'follow', signal: AbortSignal.timeout(8000)});
    const mime = String(r.headers.get('content-type') || '').split(';')[0].trim();
    if (!r.ok || !MIME.test(mime)) throw new Error('gambar_gagal');
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length || buf.length > MAKS_BYTE) throw new Error('gambar_gagal');
    const isi = {t: jam(), buf, mime};
    simpanan.set(src, isi);
    return isi;
  }
  function dapat(src) {
    const ada = simpanan.get(src);
    if (ada && jam() - ada.t < SEGAR_MS) return Promise.resolve(ada);
    if (!berjalan.has(src)) berjalan.set(src, unduh(src).finally(() => berjalan.delete(src)));
    // Drive lambat/gagal → pakai salinan lama bila ada.
    return ada ? berjalan.get(src).catch(() => ada) : berjalan.get(src);
  }

  return async function (p, ip, url) {
    const w = LEBAR.includes(Number(url.searchParams.get('w'))) ? Number(url.searchParams.get('w')) : 800;
    const c = config();
    const pop = c && c.ok === true ? c.popup : null;
    const g = pop && pop.aktif ? String(pop.gambar || '') : '';
    if (!g) return kosong();
    if (g.startsWith('/api/popup-gambar')) {
      const u = gambar.ambil();
      return u ? biner(u.buf, u.mime, u.v) : kosong();
    }
    const m = DRIVE.exec(g);
    if (!m) return /^https:\/\/\S+$/.test(g) ? {kode: 302, body: {ok: true}, cache: CACHE, header: {Location: g}} : kosong();
    const src = m[1] + '=w' + w + '-rw-l75'; // -l75: kualitas WebP 75 (±20% lebih ringan, tetap tajam)
    // Daftar sumber hanya menyimpan gambar pop-up yang sedang aktif.
    for (const k of simpanan.keys()) if (!k.startsWith(m[1] + '=')) simpanan.delete(k);
    try {
      const isi = await dapat(src);
      return biner(isi.buf, isi.mime, crypto.createHash('sha256').update(src).update(String(isi.t)).digest('base64url').slice(0, 16));
    } catch (e) {
      return {kode: 502, body: {ok: false, error: 'connection'}, cache: 'no-store'};
    }
  };
}

module.exports = {buatPopupTampil};
