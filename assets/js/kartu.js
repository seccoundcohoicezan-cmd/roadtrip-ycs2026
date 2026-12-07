/* Kartu unduhan Festival 1 Kata (MRKT-118), gaya pixel-art yang sama dengan plaza.
   - YCSKartu.peserta(): kartu peserta setelah daftar (dialog "Kamu resmi jadi warga").
   - YCSKartu.plaza():   kartu "Aku bagian dari Festival 1 Kata" yang diunduh dari dalam plaza.
   Keduanya 1080×1350 (4:5, pas untuk feed/story) dan memakai identitas yang sama: logo YCS versi piksel
   (tools/gen-logo-piksel.py), karakter adat milik peserta (festival.js) yang dipikselkan, palet biru + emas.
   Semua digambar di kanvas (tanpa library), aset kecil di-cache. Butuh window.YCSFestival untuk karakter. */
(() => {
  'use strict';
  const W = 1080, H = 1350;
  const C = {
    navy950: '#061840', navy900: '#0A2463', navy800: '#11307E', blue700: '#1A4FC0', blue600: '#1F5FD6', blue500: '#2F7BFF',
    blue200: '#B9D3FF', blue100: '#DCEBFF', blue50: '#EEF4FF', sun600: '#E89A00', sun500: '#F5B400', sun400: '#FFC93C', sun100: '#FFF3CC',
    white: '#FFFFFF', ink3: '#5F6982',
  };
  const SANS = '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  const SCRIPT = '"Caveat", "Segoe Print", cursive';
  const ASET = {
    latar: '/assets/img/festival/latar-1600.webp',
    logo: '/assets/img/logo/ycs2026-logo-piksel.png',
    ikon: '/assets/img/logo/ycs2026-ikon-piksel.png',
    qr: '/assets/img/festival/qr-festival.png',
  };

  const cacheGambar = new Map();
  const muat = (src) => {
    if (!cacheGambar.has(src)) cacheGambar.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));
    return cacheGambar.get(src);
  };
  const muatAset = async () => {
    const [latar, logo, ikon, qr] = await Promise.all([muat(ASET.latar), muat(ASET.logo), muat(ASET.ikon), muat(ASET.qr)]);
    return { latar, logo, ikon, qr };
  };
  async function siapFont() {
    if (!document.fonts) return;
    await Promise.all(['800 60px "Plus Jakarta Sans"', '700 60px "Plus Jakarta Sans"', '600 60px "Plus Jakarta Sans"', '700 60px "Caveat"']
      .map((f) => document.fonts.load(f).catch(() => {})));
  }

  const kanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const acak = (seed) => { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  function jalur(x, X, Y, w, h, r) { x.beginPath(); if (x.roundRect) x.roundRect(X, Y, w, h, r); else x.rect(X, Y, w, h); }
  // Persegi bersudut "tangga" (khas pixel-art): sudut dipotong 2 anak tangga selebar `s`.
  function jalurPiksel(x, X, Y, w, h, s) {
    x.beginPath();
    x.moveTo(X + 2 * s, Y); x.lineTo(X + w - 2 * s, Y); x.lineTo(X + w - 2 * s, Y + s); x.lineTo(X + w - s, Y + s); x.lineTo(X + w - s, Y + 2 * s); x.lineTo(X + w, Y + 2 * s);
    x.lineTo(X + w, Y + h - 2 * s); x.lineTo(X + w - s, Y + h - 2 * s); x.lineTo(X + w - s, Y + h - s); x.lineTo(X + w - 2 * s, Y + h - s); x.lineTo(X + w - 2 * s, Y + h);
    x.lineTo(X + 2 * s, Y + h); x.lineTo(X + 2 * s, Y + h - s); x.lineTo(X + s, Y + h - s); x.lineTo(X + s, Y + h - 2 * s); x.lineTo(X, Y + h - 2 * s);
    x.lineTo(X, Y + 2 * s); x.lineTo(X + s, Y + 2 * s); x.lineTo(X + s, Y + s); x.lineTo(X + 2 * s, Y + s); x.closePath();
  }
  // Ukuran huruf terbesar (≤ maks) yang muat di lebar `lebar`.
  function pasFont(x, teks, berat, maks, lebar, min = 20, keluarga = SANS) {
    let s = maks;
    for (; s > min; s -= 2) { x.font = `${berat} ${s}px ${keluarga}`; if (x.measureText(teks).width <= lebar) break; }
    x.font = `${berat} ${s}px ${keluarga}`;
    return s;
  }

  // Potong dengan "…" bila masih lebih lebar dari `lebar` pada ukuran font aktif.
  function potong(x, teks, lebar) {
    if (x.measureText(teks).width <= lebar) return teks;
    let t = teks;
    while (t.length > 1 && x.measureText(t + '…').width > lebar) t = t.slice(0, -1);
    return t.trimEnd() + '…';
  }
  // Nama peserta: 1 baris besar bila muat; nama panjang dipecah jadi 2 baris. Mengembalikan baseline baris terakhir.
  function tulisNama(x, nama, X, Y, lebar, maks) {
    x.textAlign = 'left'; x.fillStyle = C.navy900;
    const s = pasFont(x, nama, 800, maks, lebar, 20);
    const kata = nama.split(/\s+/);
    if (s >= maks * 0.72 || kata.length < 2) { x.fillText(potong(x, nama, lebar), X, Y); return Y; }
    let terbaik = 1, selisih = Infinity;
    for (let i = 1; i < kata.length; i++) {
      const d = Math.abs(kata.slice(0, i).join(' ').length - kata.slice(i).join(' ').length);
      if (d < selisih) { selisih = d; terbaik = i; }
    }
    const b1 = kata.slice(0, terbaik).join(' '), b2 = kata.slice(terbaik).join(' ');
    const panjang = x.measureText(b1).width > x.measureText(b2).width ? b1 : b2;
    const s2 = pasFont(x, panjang, 800, Math.round(maks * 0.66), lebar, 24);
    const y1 = Y - Math.round(s2 * 0.62);
    x.fillText(potong(x, b1, lebar), X, y1);
    x.fillText(potong(x, b2, lebar), X, y1 + Math.round(s2 * 1.1));
    return y1 + Math.round(s2 * 1.1);
  }

  /* ---------- Alat piksel ---------- */
  // Alpha dibulatkan ke 0/255 agar tepi tegas (bukan buram) saat diperbesar.
  function tegaskan(c, ambang = 110) {
    const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 3; i < p.length; i += 4) p[i] = p[i] >= ambang ? 255 : 0;
    x.putImageData(d, 0, 0);
    return c;
  }
  // Garis tepi 1 px (8 arah) di sekeliling piksel yang terisi; kanvas dilebarkan 1 px tiap sisi.
  function tepi(c, warna) {
    const w = c.width + 2, h = c.height + 2, o = kanvas(w, h), x = o.getContext('2d');
    x.drawImage(c, 1, 1);
    const d = x.getImageData(0, 0, w, h), p = d.data;
    const isi = (i, j) => i >= 0 && j >= 0 && i < w && j < h && p[(j * w + i) * 4 + 3] > 0;
    const tandai = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (isi(i, j)) continue;
      if (isi(i - 1, j) || isi(i + 1, j) || isi(i, j - 1) || isi(i, j + 1) || isi(i - 1, j - 1) || isi(i + 1, j - 1) || isi(i - 1, j + 1) || isi(i + 1, j + 1)) tandai.push(i, j);
    }
    x.fillStyle = warna;
    for (let k = 0; k < tandai.length; k += 2) x.fillRect(tandai[k], tandai[k + 1], 1, 1);
    return o;
  }
  // Gambar kanvas kecil ke tujuan dengan perbesaran tanpa penghalusan (piksel tajam).
  function tempel(x, kecil, dx, dy, skala) {
    x.save(); x.imageSmoothingEnabled = false;
    x.drawImage(kecil, Math.round(dx), Math.round(dy), Math.round(kecil.width * skala), Math.round(kecil.height * skala));
    x.restore();
  }
  // Pikselkan potongan gambar: perkecil (halus) lalu perbesar kembali per blok.
  function pikselkan(x, src, sx, sy, sw, sh, dx, dy, dw, dh, blok) {
    const k = kanvas(dw / blok, dh / blok), kx = k.getContext('2d');
    kx.imageSmoothingQuality = 'high';
    kx.drawImage(src, sx, sy, sw, sh, 0, 0, k.width, k.height);
    x.save(); x.imageSmoothingEnabled = false; x.drawImage(k, dx, dy, dw, dh); x.restore();
  }
  // Teks piksel: dirender kecil, alpha ditegaskan, diwarnai rata, opsional bertepi & berbayang.
  function teksPiksel(teks, px, warna, { tepiWarna, bayangan, berat = 800 } = {}) {
    const ukur = kanvas(4, 4).getContext('2d');
    ukur.font = `${berat} ${px}px ${SANS}`;
    const w = Math.ceil(ukur.measureText(teks).width) + 4, h = Math.ceil(px * 1.3);
    let c = kanvas(w, h);
    const x = c.getContext('2d');
    x.font = `${berat} ${px}px ${SANS}`; x.textBaseline = 'alphabetic'; x.fillStyle = warna;
    x.fillText(teks, 2, Math.round(px * 1.02));
    tegaskan(c, 120);
    if (tepiWarna) c = tepi(c, tepiWarna);
    if (bayangan) {
      const b = kanvas(c.width + 1, c.height + 1), bx = b.getContext('2d');
      bx.drawImage(c, 1, 1); bx.globalCompositeOperation = 'source-in'; bx.fillStyle = bayangan; bx.fillRect(0, 0, b.width, b.height);
      bx.globalCompositeOperation = 'source-over'; bx.drawImage(c, 0, 0);
      c = b;
    }
    return c;
  }
  // Bitmap kecil dari daftar string ('#' = isi).
  function bitmap(x, baris, X, Y, s, warna) {
    x.fillStyle = warna;
    baris.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') x.fillRect(X + i * s, Y + j * s, s, s); });
  }
  const BINTANG = ['....#....', '....#....', '...###...', '#########', '.#######.', '..#####..', '..##.##..', '.##...##.', '.#.....#.'];
  const PIN = ['..#####..', '.#######.', '###...###', '##.....##', '##.....##', '###...###', '.#######.', '..#####..', '...###...', '....#....'];
  const KILAU = ['..#..', '..#..', '##.##', '..#..', '..#..'];
  function kilau(x, cx, cy, s, warna) { bitmap(x, KILAU, cx - 2.5 * s, cy - 2.5 * s, s, warna); }

  // Karakter adat peserta, digambar kecil lalu dipikselkan + garis tepi navy (gaya sprite).
  function orangPiksel(model, kulit, lambai, tinggi = 44) {
    const F = window.YCSFestival;
    const c = kanvas(tinggi * 1.25, tinggi * 1.7), x = c.getContext('2d');
    if (F && F.gambarOrang) {
      x.translate(c.width / 2, c.height - 2);
      F.gambarOrang(x, tinggi, { model: model || 1, kulit: kulit || '#E0AC7E', lambai: !!lambai }, 0);
    }
    return tepi(tegaskan(c, 120), C.navy950);
  }
  function ciriPeserta(d) {
    const F = window.YCSFestival;
    const ci = F && F.ciri ? F.ciri({ n: d.nama || '', k: d.kata || '', p: d.prov || '', m: d.model }) : { model: d.model || 1, kulit: '#E0AC7E' };
    return { model: Number(d.model) || ci.model, kulit: ci.kulit };
  }

  // Siluet pura/meru/gapura/pohon berpiksel di sepanjang garis dasar (lapisan cakrawala bawah kartu).
  function cakrawala(lebar, tinggi, warna, seed) {
    const c = kanvas(lebar, tinggi), x = c.getContext('2d'), r = acak(seed);
    x.fillStyle = warna;
    const dasar = tinggi;
    let i = 0;
    while (i < lebar) {
      const jenis = r();
      if (jenis < 0.3) { // meru bertingkat
        const t = 4 + Math.floor(r() * 5), lb = 9 + Math.floor(r() * 4) * 2;
        let y = dasar - 4, w = lb;
        x.fillRect(i + (lb - 4) / 2, y, 4, 4);
        for (let k = 0; k < t && w > 2; k++) { y -= 3; x.fillRect(i + (lb - w) / 2, y, w, 2); x.fillRect(i + (lb - w) / 2 + 2, y + 2, w - 4, 1); w -= 2; }
        x.fillRect(i + lb / 2 - 0.5, y - 3, 1, 3);
        i += lb + 2 + Math.floor(r() * 3);
      } else if (jenis < 0.45) { // candi bentar (gerbang terbelah)
        const tg = 14 + Math.floor(r() * 6);
        for (const off of [0, 9]) for (let k = 0; k < tg; k += 3) x.fillRect(i + off + (k > tg - 5 ? 2 : k > tg / 2 ? 1 : 0), dasar - k - 3, 6 - (k > tg - 5 ? 4 : k > tg / 2 ? 2 : 0), 3);
        i += 17;
      } else if (jenis < 0.75) { // pohon bulat
        const rr = 3 + Math.floor(r() * 3);
        x.beginPath(); x.arc(i + rr, dasar - 3 - rr, rr, 0, Math.PI * 2); x.fill(); x.fillRect(i + rr - 0.5, dasar - 4, 1, 4);
        i += rr * 2 + 1;
      } else { // rumah/bale
        const lb = 8 + Math.floor(r() * 4);
        x.fillRect(i + 1, dasar - 5, lb - 2, 5);
        for (let k = 0; k < 3; k++) x.fillRect(i + k, dasar - 6 - k, lb - k * 2, 1);
        i += lb + 1;
      }
    }
    x.fillRect(0, dasar - 2, lebar, 2);
    return tegaskan(c, 100);
  }
  // Awan berpiksel (gabungan lingkaran), dipakai di dasar kartu.
  function awan(lebar, tinggi, warna, seed) {
    const c = kanvas(lebar, tinggi), x = c.getContext('2d'), r = acak(seed);
    x.fillStyle = warna;
    for (let i = -4; i < lebar + 4;) { const rr = tinggi * (0.3 + r() * 0.45); x.beginPath(); x.arc(i, tinggi, rr, Math.PI, 0); x.fill(); i += rr * (0.9 + r() * 0.6); }
    return tegaskan(c, 100);
  }

  /* ---------- Bagian bersama ---------- */
  function latarBiru(x) {
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, C.blue500); g.addColorStop(0.55, C.blue600); g.addColorStop(1, C.navy900);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // sinar diagonal halus
    x.save(); x.globalAlpha = 0.08; x.fillStyle = C.white;
    for (let k = 0; k < 6; k++) { x.beginPath(); const a = -260 + k * 280; x.moveTo(a, 0); x.lineTo(a + 120, 0); x.lineTo(a + 520, H); x.lineTo(a + 400, H); x.closePath(); x.fill(); }
    x.restore();
    // kisi piksel samar
    x.save(); x.globalAlpha = 0.05; x.fillStyle = C.white;
    for (let yy = 0; yy < H; yy += 12) for (let xx = (yy / 12) % 2 ? 6 : 0; xx < W; xx += 12) x.fillRect(xx, yy, 3, 3);
    x.restore();
  }
  // Kepala kartu: logo piksel | YOUTH CHARACTER SUMMIT 2026 | tagline tulisan tangan.
  function kepala(x, a, Y) {
    if (a.logo) tempel(x, a.logo, 44, Y, 2);
    x.fillStyle = 'rgba(255,255,255,.75)'; x.fillRect(306, Y + 22, 6, 118);
    ['YOUTH', 'CHARACTER', 'SUMMIT 2026'].forEach((t, i) => tempel(x, teksPiksel(t, 14, C.white, { bayangan: C.navy950 }), 330, Y + 16 + i * 44, 3));
    x.save();
    x.translate(872, Y + 84); x.rotate(-0.12);
    x.textAlign = 'center'; x.lineJoin = 'round';
    const baris = [['Berkarakter', C.white, -58], ['Berkarya untuk', C.white, -6], ['Indonesia', C.sun400, 48]];
    baris.forEach(([t, w, dy]) => {
      x.font = `700 ${t === 'Indonesia' ? 62 : 54}px ${SCRIPT}`;
      x.strokeStyle = C.navy950; x.lineWidth = 8; x.strokeText(t, t === 'Berkarakter' ? -30 : t === 'Indonesia' ? 24 : 0, dy);
      x.fillStyle = w; x.fillText(t, t === 'Berkarakter' ? -30 : t === 'Indonesia' ? 24 : 0, dy);
    });
    x.strokeStyle = C.sun400; x.lineWidth = 7; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-70, 66); x.quadraticCurveTo(40, 52, 140, 58); x.stroke();
    x.restore();
    kilau(x, 676, Y + 118, 4, C.white); kilau(x, 1046, Y + 40, 3, C.sun400); kilau(x, 1030, Y + 150, 3, C.white);
  }
  function qrKotak(x, a, X, Y, s) {
    x.save(); x.shadowColor = 'rgba(6,24,64,.25)'; x.shadowBlur = 18; x.shadowOffsetY = 6;
    x.fillStyle = C.sun400; jalurPiksel(x, X, Y, s, s, 8); x.fill(); x.restore();
    x.fillStyle = C.white; jalurPiksel(x, X + 8, Y + 8, s - 16, s - 16, 6); x.fill();
    if (a.qr) { x.save(); x.imageSmoothingEnabled = false; x.drawImage(a.qr, X + 18, Y + 18, s - 36, s - 36); x.restore(); }
  }
  // Pil "#YCS2026" emas dengan hiasan kotak-kotak piksel di kedua sisi.
  function pilTagar(x, cx, cy, lebar = 300, tinggi = 62) {
    const X = cx - lebar / 2, Y = cy - tinggi / 2;
    [[-1, X - 14], [1, X + lebar + 14]].forEach(([arah, ax]) => {
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if ((i + j) % 2 === 0) { x.fillStyle = i === 1 && j === 1 ? C.sun400 : C.sun500; x.fillRect(ax + (arah < 0 ? -i * 12 - 12 : i * 12), cy - 18 + j * 12, 12, 12); }
    });
    const g = x.createLinearGradient(0, Y, 0, Y + tinggi);
    g.addColorStop(0, C.sun400); g.addColorStop(1, C.sun500);
    x.fillStyle = g; jalurPiksel(x, X, Y, lebar, tinggi, 8); x.fill();
    x.fillStyle = 'rgba(255,255,255,.45)'; x.fillRect(X + 16, Y + 8, lebar - 32, 4);
    x.fillStyle = C.navy900; x.textAlign = 'center'; x.font = `800 38px ${SANS}`;
    x.fillText('#YCS2026', cx, cy + 13);
  }
  function lokasi(x, prov, X, Y, ukuran, warna) {
    const s = Math.max(3, Math.round(ukuran / 10));
    bitmap(x, PIN, X, Y - s * 9, s, C.sun600);
    x.textAlign = 'left'; x.fillStyle = warna;
    pasFont(x, prov, 600, ukuran, 560, 24);
    x.fillText(prov, X + s * 9 + 14, Y);
  }

  // Panggung Bali berpiksel (potongan latar plaza) + karakter peserta di tengah + bendera YCS.
  function panggung(x, a, X, Y, w, h, ci, denganOrang = true) {
    x.fillStyle = C.blue200; x.fillRect(X, Y, w, h);
    if (a.latar) {
      // potong gerbang candi bentar + gunung (tanpa judul langit) dari latar 1654×588
      const ch = 306, cw = ch * w / h, sx = Math.max(0, 827 - cw / 2), sy = 588 - ch;
      pikselkan(x, a.latar, sx, sy, Math.min(cw, 1654 - sx), ch, X, Y, w, h, 6);
    }
    // cahaya lembut di belakang karakter
    const cx = X + w / 2, kakiY = Y + h - 70;
    const g = x.createRadialGradient(cx, kakiY - 160, 20, cx, kakiY - 160, 300);
    g.addColorStop(0, 'rgba(255,243,204,.75)'); g.addColorStop(1, 'rgba(255,243,204,0)');
    x.fillStyle = g; x.fillRect(X, Y, w, h);
    // bendera YCS kiri-kanan
    [X + 96, X + w - 96].forEach((fx, i) => {
      x.fillStyle = C.navy900; x.fillRect(fx - 6, Y + 120, 12, h - 160);
      x.fillStyle = C.sun400; x.fillRect(fx - 10, Y + 108, 20, 16);
      const bx = i ? fx - 132 : fx + 6, by = Y + 136;
      x.fillStyle = C.navy950; jalurPiksel(x, bx - 6, by - 6, 138, 166, 6); x.fill();
      x.fillStyle = C.white; jalurPiksel(x, bx, by, 126, 154, 6); x.fill();
      x.fillStyle = C.blue600; x.fillRect(bx, by + 122, 126, 12); x.fillStyle = C.sun400; x.fillRect(bx, by + 134, 126, 8);
      if (a.ikon) tempel(x, a.ikon, bx + 13, by + 10, 2);
    });
    if (!denganOrang) return;
    // bayangan kaki
    x.fillStyle = 'rgba(6,24,64,.28)';
    x.fillRect(cx - 84, kakiY - 7, 168, 14); x.fillRect(cx - 105, kakiY - 1, 210, 8);
    const orang = orangPiksel(ci.model, ci.kulit, true, 44), sk = 7;
    tempel(x, orang, cx - (orang.width * sk) / 2, kakiY - orang.height * sk + sk * 2, sk);
    kilau(x, cx - 190, kakiY - 330, 6, C.white); kilau(x, cx + 200, kakiY - 280, 5, C.sun400); kilau(x, cx + 150, kakiY - 400, 4, C.white);
  }

  /* ---------- Kartu 1: Kartu Peserta (setelah daftar) ---------- */
  async function peserta(d) {
    await siapFont();
    const a = await muatAset();
    const c = kanvas(W, H), x = c.getContext('2d');
    latarBiru(x);
    kepala(x, a, 40);
    const KX = 56, KY = 228, KW = W - 112, KH = H - KY - 52, R = 52;
    // bingkai emas + bayangan
    x.save(); x.shadowColor = 'rgba(6,24,64,.45)'; x.shadowBlur = 60; x.shadowOffsetY = 24;
    const emas = x.createLinearGradient(KX, KY, KX + KW, KY + KH);
    emas.addColorStop(0, C.sun100); emas.addColorStop(0.35, C.sun400); emas.addColorStop(0.6, C.sun500); emas.addColorStop(1, C.sun400);
    x.fillStyle = emas; jalur(x, KX - 8, KY - 8, KW + 16, KH + 16, R + 8); x.fill(); x.restore();
    x.save(); jalur(x, KX, KY, KW, KH, R); x.clip();
    x.fillStyle = C.white; x.fillRect(KX, KY, KW, KH);
    const ci = ciriPeserta(d);
    const SH = 520;
    panggung(x, a, KX, KY, KW, SH, ci);
    // panel putih bertakik (batas bawah panggung) + garis biru & strip emas di sudut
    const tepiY = KY + SH;
    x.fillStyle = C.blue600;
    x.beginPath(); x.moveTo(KX, tepiY - 38); x.lineTo(KX + 330, tepiY - 38); x.lineTo(KX + 366, tepiY - 4); x.lineTo(KX + KW - 300, tepiY - 4); x.lineTo(KX + KW - 266, tepiY - 38); x.lineTo(KX + KW, tepiY - 38); x.lineTo(KX + KW, tepiY + 40); x.lineTo(KX, tepiY + 40); x.closePath(); x.fill();
    x.fillStyle = C.white;
    x.beginPath(); x.moveTo(KX, tepiY - 28); x.lineTo(KX + 326, tepiY - 28); x.lineTo(KX + 362, tepiY + 6); x.lineTo(KX + KW - 296, tepiY + 6); x.lineTo(KX + KW - 262, tepiY - 28); x.lineTo(KX + KW, tepiY - 28); x.lineTo(KX + KW, KY + KH); x.lineTo(KX, KY + KH); x.closePath(); x.fill();
    [[KX, 1], [KX + KW, -1]].forEach(([sx, arah]) => {
      x.fillStyle = C.sun400; x.beginPath(); x.moveTo(sx, tepiY - 64); x.lineTo(sx + arah * 46, tepiY - 92); x.lineTo(sx + arah * 72, tepiY - 92); x.lineTo(sx, tepiY - 48); x.closePath(); x.fill();
      x.fillStyle = C.blue600; x.beginPath(); x.moveTo(sx, tepiY - 40); x.lineTo(sx + arah * 84, tepiY - 92); x.lineTo(sx + arah * 104, tepiY - 92); x.lineTo(sx, tepiY - 28); x.closePath(); x.fill();
    });
    // dasar: awan + cakrawala piksel
    tempel(x, awan(KW / 6, 22, C.blue50, 7), KX, KY + KH - 132, 6);
    tempel(x, cakrawala(Math.ceil(KW / 6), 26, C.blue100, 11), KX, KY + KH - 156, 6);
    tempel(x, cakrawala(Math.ceil(KW / 6), 18, C.blue200, 23), KX, KY + KH - 108, 6);
    tempel(x, awan(KW / 6, 10, C.white, 3), KX, KY + KH - 60, 6);
    // nama, provinsi, QR
    const IY = tepiY + 30;
    qrKotak(x, a, KX + KW - 254, IY, 220);
    const ny = tulisNama(x, d.nama || 'Warga Festival', KX + 56, IY + 90, KW - 360, 76);
    lokasi(x, d.prov || 'Indonesia', KX + 58, Math.max(IY + 154, ny + 56), 44, C.blue600);
    x.fillStyle = C.blue200; x.fillRect(KX + 56, IY + 192, KW - 360, 4);
    // Selamat datang di Festival Satu Kata
    const PY = IY + 252;
    x.font = `700 36px ${SANS}`;
    const sw = x.measureText('Selamat datang di').width + 64;
    x.fillStyle = C.navy900; jalurPiksel(x, W / 2 - sw / 2, PY - 30, sw, 60, 8); x.fill();
    x.fillStyle = C.white; x.textAlign = 'center'; x.fillText('Selamat datang di', W / 2, PY + 13);
    bitmap(x, BINTANG, W / 2 - sw / 2 - 60, PY - 22, 5, C.sun400); bitmap(x, BINTANG, W / 2 + sw / 2 + 15, PY - 22, 5, C.sun400);
    const FY2 = PY + 112;
    x.save(); x.translate(W / 2, FY2); x.transform(1, 0, -0.16, 1, 0, 0);
    const fs = pasFont(x, 'Festival Satu Kata', 800, 92, KW - 120, 50);
    x.lineJoin = 'round'; x.strokeStyle = C.white; x.lineWidth = 14; x.strokeText('Festival Satu Kata', 0, 0);
    x.fillStyle = C.navy900; x.fillText('Festival Satu Kata', 0, 0);
    x.restore();
    x.strokeStyle = C.sun500; x.lineWidth = 8; x.lineCap = 'round';
    x.beginPath(); x.moveTo(W / 2 - 330, FY2 + fs * 0.3); x.quadraticCurveTo(W / 2 - 230, FY2 + fs * 0.2, W / 2 - 120, FY2 + fs * 0.24); x.stroke();
    x.beginPath(); x.moveTo(W / 2 + 120, FY2 + fs * 0.24); x.quadraticCurveTo(W / 2 + 230, FY2 + fs * 0.2, W / 2 + 330, FY2 + fs * 0.3); x.stroke();
    pilTagar(x, W / 2, FY2 + 92);
    x.restore();
    // garis dalam tipis
    x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 3; jalur(x, KX + 6, KY + 6, KW - 12, KH - 12, R - 6); x.stroke();
    // pita KARTU PESERTA
    const pita = teksPiksel('KARTU  PESERTA', 13, C.navy900);
    const pw = pita.width * 3 + 104;
    x.save(); x.shadowColor = 'rgba(6,24,64,.35)'; x.shadowBlur = 14; x.shadowOffsetY = 6;
    const gp = x.createLinearGradient(0, KY + 28, 0, KY + 96); gp.addColorStop(0, C.sun400); gp.addColorStop(1, C.sun500);
    x.fillStyle = gp; jalurPiksel(x, KX + 28, KY + 28, pw, 70, 8); x.fill(); x.restore();
    x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(KX + 44, KY + 36, pw - 32, 4);
    bitmap(x, BINTANG, KX + 48, KY + 40, 5, C.navy900);
    tempel(x, pita, KX + 108, KY + 36, 3);
    return c;
  }

  // Rata-rata warna satu baris gambar (untuk menyambung langit buatan dengan langit latar tanpa garis).
  function warnaBaris(img, sx, sy, sw) {
    const k = kanvas(16, 1), kx = k.getContext('2d');
    kx.drawImage(img, sx, sy, sw, 2, 0, 0, 16, 1);
    const p = kx.getImageData(0, 0, 16, 1).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < 64; i += 4) { r += p[i]; g += p[i + 1]; b += p[i + 2]; }
    return `rgb(${Math.round(r / 16)},${Math.round(g / 16)},${Math.round(b / 16)})`;
  }
  // Latar kartu plaza (MRKT-118 revisi): disusun ulang tajam, bukan screenshot plaza yang diperbesar (dulu blur & belang).
  // Langit piksel → potongan pura/gunung dari latar asli dengan skala ±1:1 → lantai plaza berubin → warga festival kecil.
  function latarPlaza(x, a, d, X, Y, w, h) {
    const BLOK = 4, langitH = 250, stripH = 274;
    // potongan latar 1654×588 skala 1:1: puncak gerbang & gunung utuh (sy 248), sampai tepi lantai
    const sx = 827 - w / 2, sy = 248;
    let strip = null, atas = '#8CCBFF';
    if (a.latar) {
      strip = kanvas(w, stripH);
      const sxx = strip.getContext('2d');
      sxx.drawImage(a.latar, sx, sy, w, stripH, 0, 0, w, stripH);
      // hapus sisa garis lengkung kuning judul di baris-baris atas (diganti warna langit baris itu)
      const dat = sxx.getImageData(0, 0, w, 48), p = dat.data;
      const kuning = (i) => p[i] > 180 && p[i + 1] > 130 && p[i + 2] < 150 && p[i] - p[i + 2] > 70;
      for (let j = 0; j < 48; j++) {
        let r = 0, g = 0, bb = 0, n = 0;
        for (let i = 0; i < w; i++) { const k = (j * w + i) * 4; if (!kuning(k)) { r += p[k]; g += p[k + 1]; bb += p[k + 2]; n++; } }
        if (!n) continue;
        r /= n; g /= n; bb /= n;
        for (let i = 0; i < w; i++) {
          const k = (j * w + i) * 4;
          // baris paling atas di luar gerbang: apa pun yang jauh dari warna langit = sisa judul → jadi langit
          const sisa = j < 30 && Math.abs(i - w / 2) > 110 && Math.abs(p[k] - r) + Math.abs(p[k + 1] - g) + Math.abs(p[k + 2] - bb) > 70;
          if (kuning(k) || sisa) { p[k] = r; p[k + 1] = g; p[k + 2] = bb; }
        }
      }
      sxx.putImageData(dat, 0, 0);
      atas = warnaBaris(strip, 0, 0, w);
    }
    const stripY = Y + langitH;
    // langit buatan: gradasi ke warna baris teratas potongan latar → sambungan tidak terlihat
    const g = x.createLinearGradient(0, Y, 0, stripY);
    g.addColorStop(0, C.blue500); g.addColorStop(1, atas);
    x.fillStyle = g; x.fillRect(X, Y, w, langitH + 2);
    const k = kanvas(w / BLOK, langitH / BLOK), kx = k.getContext('2d');
    kx.drawImage(x.canvas, X, Y, w, langitH, 0, 0, k.width, k.height);
    tempel(x, k, X, Y, BLOK);
    if (strip) {
      pikselkan(x, strip, 0, 0, w, stripH, X, stripY, w, stripH, 3);
      // tepi atas potongan dilebur pelan ke langit
      const gf = x.createLinearGradient(0, stripY, 0, stripY + 18);
      gf.addColorStop(0, atas); gf.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gf; x.fillRect(X, stripY, w, 18);
    } else { x.fillStyle = '#7FB77E'; x.fillRect(X, stripY, w, stripH); }
    // awan piksel kecil di langit (tidak menutupi gerbang/gunung)
    const ra = acak(77);
    [[0.12, 0.6], [0.34, 0.8], [0.68, 0.64], [0.9, 0.82]].forEach(([u, v]) => {
      const c2 = kanvas(34, 12), cx2 = c2.getContext('2d');
      cx2.fillStyle = C.white;
      [[7, 9, 5], [15, 6, 6.5], [24, 7, 5.5], [30, 9.5, 3.2]].forEach(([ax, ay, rr]) => { cx2.beginPath(); cx2.arc(ax, ay, rr * (0.85 + ra() * 0.3), 0, Math.PI * 2); cx2.fill(); });
      cx2.fillRect(3, 9, 30, 3);
      tegaskan(c2, 120);
      tempel(x, tepi(c2, 'rgba(185,211,255,.9)'), X + u * w - 85, Y + v * langitH - 30, 5);
    });
    // lantai plaza: ubin pasir berperspektif, warna diambil dari palet latar
    const lantaiY = stripY + stripH, lantaiH = Y + h - lantaiY;
    const gl = x.createLinearGradient(0, lantaiY, 0, Y + h);
    gl.addColorStop(0, '#E9D3A6'); gl.addColorStop(1, '#F3E2BC');
    x.fillStyle = gl; x.fillRect(X, lantaiY, w, lantaiH);
    x.fillStyle = 'rgba(160,120,70,.22)';
    for (let i = 0, yy = lantaiY + 8; yy < Y + h; i++) { x.fillRect(X, Math.round(yy / BLOK) * BLOK, w, BLOK); yy += 14 + i * 9; }
    const cx = X + w / 2;
    for (let j = -12; j <= 12; j++) {
      for (let yy = lantaiY; yy < Y + h; yy += BLOK) {
        const t = (yy - lantaiY) / lantaiH, xx = cx + j * (40 + t * 120);
        x.fillRect(Math.round(xx / BLOK) * BLOK, yy, BLOK, BLOK);
      }
    }
    // warga festival di kejauhan (data plaza asli bila ada), makin dekat makin besar
    const F = window.YCSFestival, r = acak(hash('jauh|' + (d.nama || '')));
    const daftar = (d.warga || []).filter(Boolean).slice(0, 70);
    const N = F && F.MODEL ? F.MODEL.length : 24;
    const jml = Math.max(36, daftar.length);
    const titik = [];
    for (let i = 0; i < jml; i++) titik.push({ t: r(), u: r(), e: daftar[i] });
    titik.sort((p1, p2) => p1.t - p2.t);
    titik.forEach(({ t, u, e }) => {
      const ci = e && F && F.ciri ? F.ciri(e) : { model: 1 + Math.floor(r() * N), kulit: ['#F2C9A0', '#E0AC7E', '#C68A5C', '#A8693F'][Math.floor(r() * 4)] };
      const yy = lantaiY + 10 + t * (lantaiH * 0.42), sk = t < 0.45 ? 1 : 2;
      const o = orangPiksel(ci.model, ci.kulit, r() < 0.3, 22);
      const xx = X + 30 + u * (w - 60);
      tempel(x, o, xx - (o.width * sk) / 2, yy - o.height * sk, sk);
    });
  }
  // Kerumunan warga berbaju adat di depan plaza; peserta di tengah (paling besar) bertanda KAMU.
  function kerumunan(x, d, ci, dasar) {
    const r = acak(hash('kerumunan|' + (d.nama || '') + (d.kata || '')));
    const KULIT = ['#F2C9A0', '#E0AC7E', '#C68A5C', '#A8693F', '#8A5530'];
    const N = (window.YCSFestival && window.YCSFestival.MODEL ? window.YCSFestival.MODEL.length : 24);
    const acakOrang = () => orangPiksel(1 + Math.floor(r() * N), KULIT[Math.floor(r() * KULIT.length)], r() < 0.45, 40);
    const baris = [
      { n: 9, sk: 3, y: dasar - 120, celah: 200 },
      { n: 6, sk: 4, y: dasar - 30, celah: 250 },
    ];
    baris.forEach((b) => {
      for (let i = 0; i < b.n; i++) {
        const o = acakOrang(), lebar = W - 40;
        let cx = 20 + (i + 0.5) * lebar / b.n + (r() - 0.5) * 30;
        if (b.celah && Math.abs(cx - W / 2) < b.celah / 2) cx += cx < W / 2 ? -b.celah / 2 : b.celah / 2;
        x.fillStyle = 'rgba(6,24,64,.22)'; x.fillRect(cx - o.width * b.sk * 0.3, b.y - b.sk * 2, o.width * b.sk * 0.6, b.sk * 3);
        tempel(x, o, cx - (o.width * b.sk) / 2, b.y - o.height * b.sk + b.sk * 2, b.sk);
      }
    });
    // peserta
    const sk = 5, o = orangPiksel(ci.model, ci.kulit, true, 40), cx = W / 2, kaki = dasar + 4;
    const g = x.createRadialGradient(cx, kaki - 170, 10, cx, kaki - 170, 230);
    g.addColorStop(0, 'rgba(255,243,204,.3)'); g.addColorStop(1, 'rgba(255,243,204,0)');
    x.fillStyle = g; x.fillRect(cx - 240, kaki - 400, 480, 420);
    tempel(x, o, cx - (o.width * sk) / 2, kaki - o.height * sk + sk * 2, sk);
    const label = teksPiksel('KAMU', 12, C.navy900), lw = label.width * 3 + 36, ly = kaki - o.height * sk + 30;
    x.fillStyle = C.sun400; jalurPiksel(x, cx - lw / 2, ly, lw, 52, 6); x.fill();
    x.beginPath(); x.moveTo(cx - 12, ly + 52); x.lineTo(cx + 12, ly + 52); x.lineTo(cx, ly + 66); x.closePath(); x.fill();
    tempel(x, label, cx - (label.width * 3) / 2, ly + 6, 3);
  }

  /* ---------- Kartu 2: Aku bagian dari Festival 1 Kata (dari dalam plaza) ---------- */
  async function plaza(d) {
    await siapFont();
    const a = await muatAset();
    const c = kanvas(W, H), x = c.getContext('2d');
    latarBiru(x);
    const FX = 24, FY = 24, FW = W - 48, FH = H - 48, R = 56;
    x.save(); jalur(x, FX, FY, FW, FH, R); x.clip();
    // panggung: potret plaza (latar + warga) dipikselkan; cadangan = latar + karakter peserta
    const SY = FY, SH = 1000;
    const ci = ciriPeserta(d);
    latarPlaza(x, a, d, FX, SY, FW, SH);
    // konfeti piksel
    const r = acak(hash((d.nama || '') + (d.kata || '')));
    for (let k = 0; k < 70; k++) {
      x.fillStyle = [C.sun400, C.white, C.blue200, C.sun500][k % 4];
      x.globalAlpha = 0.9; const s = 6 + Math.floor(r() * 3) * 3; x.fillRect(Math.round((FX + r() * FW) / 3) * 3, Math.round((FY + 200 + r() * 300) / 3) * 3, s, s);
    }
    x.globalAlpha = 1;
    // gelap di atas (kepala) & bawah (pita)
    let g = x.createLinearGradient(0, FY, 0, FY + 320);
    g.addColorStop(0, 'rgba(26,79,192,.85)'); g.addColorStop(0.6, 'rgba(47,123,255,.35)'); g.addColorStop(1, 'rgba(47,123,255,0)');
    x.fillStyle = g; x.fillRect(FX, FY, FW, 300);
    // dasar biru + awan piksel
    g = x.createLinearGradient(0, SY + SH, 0, FY + FH);
    g.addColorStop(0, C.blue600); g.addColorStop(1, C.navy900);
    x.fillStyle = g; x.fillRect(FX, SY + SH, FW, FY + FH - SY - SH);
    tempel(x, awan(FW / 6, 30, 'rgba(185,211,255,.9)', 5), FX, FY + FH - 260, 6);
    tempel(x, awan(FW / 6, 20, C.blue50, 9), FX, FY + FH - 180, 6);
    kepala(x, a, FY + 26);
    // pita emas "AKU BAGIAN DARI FESTIVAL 1 KATA" + kata besar; kerumunan berdiri tepat di atas pita
    const RY = 742, RW = 820, RH = 72;
    kerumunan(x, d, ci, RY + 2);
    [[-1, W / 2 - RW / 2], [1, W / 2 + RW / 2]].forEach(([arah, ex]) => {
      x.fillStyle = C.sun600;
      x.beginPath(); x.moveTo(ex - arah * 30, RY + 24); x.lineTo(ex + arah * 70, RY + 24); x.lineTo(ex + arah * 44, RY + 24 + RH / 2); x.lineTo(ex + arah * 70, RY + 24 + RH); x.lineTo(ex - arah * 30, RY + 24 + RH); x.closePath(); x.fill();
      x.fillStyle = '#9A5B00'; x.beginPath(); x.moveTo(ex - arah * 30, RY + RH); x.lineTo(ex, RY + RH); x.lineTo(ex - arah * 30, RY + RH + 24); x.closePath(); x.fill();
    });
    g = x.createLinearGradient(0, RY, 0, RY + RH);
    g.addColorStop(0, C.sun400); g.addColorStop(1, C.sun500);
    x.save(); x.shadowColor = 'rgba(6,24,64,.4)'; x.shadowBlur = 16; x.shadowOffsetY = 8;
    x.fillStyle = g; jalurPiksel(x, W / 2 - RW / 2, RY, RW, RH, 8); x.fill(); x.restore();
    x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(W / 2 - RW / 2 + 18, RY + 9, RW - 36, 4);
    x.fillStyle = C.navy900; x.textAlign = 'center';
    pasFont(x, 'AKU BAGIAN DARI FESTIVAL 1 KATA', 800, 38, RW - 80, 24);
    x.fillText('AKU BAGIAN DARI FESTIVAL 1 KATA', W / 2, RY + 50);
    const kata = String(d.kata || 'Satu Kata').toUpperCase();
    const fs = pasFont(x, kata, 800, 134, FW - 120, 60);
    const KY = RY + RH + 22 + fs * 0.74;
    x.lineJoin = 'round';
    for (let k = 14; k > 0; k -= 2) { x.fillStyle = k > 8 ? C.navy950 : C.blue700; x.strokeStyle = x.fillStyle; x.lineWidth = 22; x.strokeText(kata, W / 2, KY + k); x.fillText(kata, W / 2, KY + k); }
    x.strokeStyle = C.navy900; x.lineWidth = 22; x.strokeText(kata, W / 2, KY);
    x.strokeStyle = C.white; x.lineWidth = 6; x.strokeText(kata, W / 2, KY);
    g = x.createLinearGradient(0, KY - fs * 0.72, 0, KY);
    g.addColorStop(0, C.white); g.addColorStop(0.55, C.white); g.addColorStop(1, C.blue100);
    x.fillStyle = g; x.fillText(kata, W / 2, KY);
    kilau(x, W / 2 - Math.min(440, x.measureText(kata).width / 2 + 30), KY - fs * 0.65, 6, C.sun400);
    kilau(x, W / 2 + Math.min(440, x.measureText(kata).width / 2 + 30), KY - fs * 0.2, 5, C.white);
    // panel identitas
    const PY = Math.max(KY + 38, 984), PH = FY + FH - 96 - PY;
    x.save(); x.shadowColor = 'rgba(6,24,64,.35)'; x.shadowBlur = 24; x.shadowOffsetY = 10;
    x.fillStyle = C.sun400; jalurPiksel(x, 64, PY, W - 128, PH, 10); x.fill(); x.restore();
    x.fillStyle = C.white; jalurPiksel(x, 70, PY + 6, W - 140, PH - 12, 9); x.fill();
    // QR utuh di dalam panel (tidak keluar bingkai emas)
    const qs = Math.min(PH - 30, 226);
    qrKotak(x, a, W - 64 - 22 - qs, PY + (PH - qs) / 2, qs);
    const tx = 106, tl = W - 64 - 22 - qs - tx - 28;
    const NY = PH > 190 ? PY + 76 : PY + PH * 0.44;
    const ny = tulisNama(x, d.nama || 'Warga Festival', tx, NY, tl, 62);
    const provY = Math.max(NY + 58, ny + 48);
    lokasi(x, d.prov || 'Indonesia', tx + 2, provY, 38, C.blue600);
    if (PH > 190 && provY + 18 < PY + PH - 72) pilTagar(x, tx + 172, PY + PH - 46, 240, 52);
    // kaki: ajakan scan
    const BY = FY + FH - 70;
    x.fillStyle = C.navy950; x.fillRect(FX, BY - 14, FW, 84);
    x.fillStyle = C.sun400; x.textAlign = 'center'; x.font = `700 36px ${SANS}`;
    const ajak = 'Scan QR & kirim katamu juga';
    x.fillText(ajak, W / 2, BY + 38);
    const aw = x.measureText(ajak).width / 2;
    bitmap(x, BINTANG, W / 2 - aw - 66, BY + 3, 4, C.sun400); bitmap(x, BINTANG, W / 2 + aw + 30, BY + 3, 4, C.sun400);
    x.fillStyle = 'rgba(255,201,60,.6)'; x.fillRect(FX + 60, BY + 24, W / 2 - aw - 150 - FX, 4); x.fillRect(W / 2 + aw + 90, BY + 24, W / 2 - aw - 150 - FX, 4);
    x.restore();
    // bingkai
    x.strokeStyle = C.blue200; x.lineWidth = 8; jalur(x, FX, FY, FW, FH, R); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 2; jalur(x, FX + 10, FY + 10, FW - 20, FH - 20, R - 10); x.stroke();
    return c;
  }

  const keBlob = (c) => new Promise((ok) => c.toBlob(ok, 'image/png'));
  window.YCSKartu = { peserta, plaza, keBlob, ukuran: { W, H } };
})();
