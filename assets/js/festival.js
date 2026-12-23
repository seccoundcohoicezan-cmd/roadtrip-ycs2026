/* Festival YCS: setiap kiriman Satu Kata digambar sebagai satu warga kecil di plaza Bali.
   Dipakai beranda (#satu-kata) dan layar acara (/harapan/?display=1). Mengekspos window.YCSFestival. */
(() => {
  'use strict';
  // Resolusi kanvas adaptif (dipakai bersama festival & Lawan Monster). Biaya terbesar animasi adalah jumlah piksel
  // yang digambar ulang tiap frame; HP yang tidak kuat 60 fps diturunkan bertahap 2 → 1,75 → 1,5 → 1,25 → 1, dan
  // dinaikkan lagi bila sudah lama lancar. Diukur dari jeda antar-frame selama animasi berat (pertempuran) berjalan.
  const RESOLUSI = window.YCSResolusi || (() => {
    const asli = Math.min(2, window.devicePixelRatio || 1);
    const TANGGA = [2, 1.75, 1.5, 1.25, 1].filter((x) => x < asli);
    TANGGA.unshift(asli);
    let i = 0, plafon = 0, jml = 0, total = 0, tJendela = 0, tUbah = 0, tNaik = 0, lancarSejak = 0;
    const dengar = new Set();
    const ganti = (baru, kini) => { i = baru; tUbah = kini; jml = total = 0; tJendela = kini; dengar.forEach((fn) => { try { fn(); } catch (e) {} }); };
    return {
      get dpr() { return TANGGA[i]; },
      dengar(fn) { dengar.add(fn); },
      catat(dtMs, kini = performance.now()) {
        if (!(dtMs > 0) || dtMs > 1000) { jml = total = 0; tJendela = kini; lancarSejak = 0; return; } // jeda/tab tersembunyi: abaikan
        jml++; total += Math.min(dtMs, 250);
        if (kini - tJendela < 1200 || kini - tUbah < 1500) return;
        const rata = total / jml;
        jml = total = 0; tJendela = kini;
        if (rata > 24 && i < TANGGA.length - 1) {
          if (kini - tNaik < 6000) plafon = i + 1; // baru naik lalu berat lagi → jangan naik ke tingkat itu lagi
          lancarSejak = 0; ganti(i + 1, kini); return;
        }
        if (rata < 18.5) { if (!lancarSejak) lancarSejak = kini; } else lancarSejak = 0;
        if (lancarSejak && kini - lancarSejak > 8000 && i > plafon) { lancarSejak = 0; tNaik = kini; ganti(i - 1, kini); }
      },
    };
  })();
  window.YCSResolusi = RESOLUSI;
  const LATAR = { kecil: '/assets/img/festival/latar-900.webp', besar: '/assets/img/festival/latar-1600.webp' };
  // Lapisan teks "Youth Character Summit 2026" (dipotong dari latar, latar transparan) agar cahaya bisa datang dari belakangnya.
  // 6 gelembung nilai karakter (dipotong dari latar; posisi relatif terhadap gambar latar 1654×588).
  const GELEMBUNG = [
    { k: 'Pendidikan', t: 'Belajar tanpa batas', x: 0.2201, y: 0.2194, r: 0.0387 },
    { k: 'Lingkungan', t: 'Jaga alam Indonesia', x: 0.1391, y: 0.3827, r: 0.0387 },
    { k: 'Kolaborasi', t: 'Bersama lebih kuat', x: 0.2703, y: 0.4575, r: 0.0387 },
    { k: 'Wawasan Global', t: 'Berpikir mendunia', x: 0.7557, y: 0.2211, r: 0.0393 },
    { k: 'Kepedulian', t: 'Peduli sesama', x: 0.8585, y: 0.3367, r: 0.0333 },
    { k: 'Inovasi', t: 'Ide untuk negeri', x: 0.7920, y: 0.4864, r: 0.0363 },
  ];
  const JUDUL = { kecil: '/assets/img/festival/judul-900.webp', besar: '/assets/img/festival/judul-1600.webp', x: 440 / 1654, y: 20 / 588, w: 780 / 1654, h: 272 / 588 };
  const KULIT = ['#F2C9A0', '#E0AC7E', '#C68A5C', '#A8693F', '#8A5530'];
  // 10 karakter baju adat Nusantara (digambar dengan kode: ringan, tanpa unduhan gambar).
  const MODEL = [
    { id: 1, nama: 'Bali (Putra)', kepala: 'udeng', wk: '#FFFFFF', wk2: '#E8B923', rambut: 'pendek', atas: { warna: '#FFFFFF', model: 'kemeja' }, bawah: { tipe: 'kain', warna: '#111111', warna2: '#F5F5F5', pola: 'kotak' }, sabuk: '#F2C230' },
    { id: 2, nama: 'Bali (Putri)', kepala: 'sanggul-bunga', wk: '#FFFFFF', wk2: '#F59E0B', rambut: 'sanggul', atas: { warna: '#F9A8D4', model: 'kebaya' }, bawah: { tipe: 'kain', warna: '#C9A227', warna2: '#8A6D12', pola: 'songket' }, sabuk: '#F2C230' },
    { id: 3, nama: 'Jawa (Beskap)', kepala: 'blangkon', wk: '#6B4423', wk2: '#3B2412', rambut: 'pendek', atas: { warna: '#1C1C1C', model: 'beskap', aksen: '#E8B923' }, bawah: { tipe: 'kain', warna: '#7A4E2D', warna2: '#2B1A0E', pola: 'batik' } },
    { id: 4, nama: 'Jawa (Kebaya)', kepala: 'konde', wk: '#1A1A1A', wk2: '#E8B923', rambut: 'sanggul', atas: { warna: '#8B1E2D', model: 'kebaya' }, bawah: { tipe: 'kain', warna: '#6B4423', warna2: '#E9D8B4', pola: 'batik' } },
    { id: 5, nama: 'Minang (Bundo Kanduang)', kepala: 'tanduk', wk: '#B91C1C', wk2: '#E8B923', rambut: 'tutup', atas: { warna: '#B91C1C', model: 'kurung', aksen: '#E8B923' }, bawah: { tipe: 'kain', warna: '#7F1D1D', warna2: '#E8B923', pola: 'songket' } },
    { id: 6, nama: 'Batak (Ulos)', kepala: 'sortali', wk: '#B91C1C', wk2: '#E8B923', rambut: 'pendek', atas: { warna: '#1F1F1F', model: 'kemeja' }, bawah: { tipe: 'kain', warna: '#7F1D1D', warna2: '#111111', pola: 'garis' }, selempang: ['#B91C1C', '#111111', '#F5F5F5'] },
    { id: 7, nama: 'Dayak (Kalimantan)', kepala: 'bulu', wk: '#111111', wk2: '#F5F5F5', rambut: 'pendek', atas: { warna: '#1F1F1F', model: 'rompi', aksen: '#F5F5F5', aksen2: '#DC2626', dalam: '#E9D8B4' }, bawah: { tipe: 'kain', warna: '#B91C1C', warna2: '#111111', pola: 'garis' } },
    { id: 8, nama: 'Bugis (Baju Bodo)', kepala: 'sanggul-emas', wk: '#1A1A1A', wk2: '#E8B923', rambut: 'sanggul', atas: { warna: '#EC4899', model: 'bodo' }, bawah: { tipe: 'kain', warna: '#6D28D9', warna2: '#22C55E', pola: 'kotak' } },
    { id: 9, nama: 'Melayu (Teluk Belanga)', kepala: 'songkok', wk: '#111111', wk2: '#111111', rambut: 'pendek', atas: { warna: '#0F766E', model: 'kurung' }, bawah: { tipe: 'celana', warna: '#0F766E' }, samping: { warna: '#C9A227', warna2: '#8A6D12' } },
    { id: 10, nama: 'Papua (Bulu Cenderawasih)', kepala: 'mahkota', wk: '#F59E0B', wk2: '#DC2626', rambut: 'pendek', atas: { warna: '#B45309', model: 'rompi', aksen: '#FDE047', aksen2: '#DC2626', dalam: null }, bawah: { tipe: 'rumbai', warna: '#B08A4A', warna2: '#7C5A2A' }, noken: '#8B5E34' },
    { id: 11, nama: 'Aceh (Ulee Balang)', kepala: 'meukeutop', wk: '#B91C1C', wk2: '#E8B923', rambut: 'pendek', atas: { warna: '#111111', model: 'beskap', aksen: '#E8B923' }, bawah: { tipe: 'celana', warna: '#111111' }, samping: { warna: '#C9A227', warna2: '#7F1D1D' } },
    { id: 12, nama: 'Betawi (Sadariah)', kepala: 'peci', wk: '#111111', wk2: '#111111', rambut: 'pendek', atas: { warna: '#FFFFFF', model: 'kemeja' }, bawah: { tipe: 'celana', warna: '#1F2937' }, selempang: ['#15803D', '#B91C1C', '#FDE047'] },
    { id: 13, nama: 'Sunda (Pangsi)', kepala: 'iket', wk: '#6B4423', wk2: '#E9D8B4', rambut: 'pendek', atas: { warna: '#111111', model: 'kurung' }, bawah: { tipe: 'celana', warna: '#111111' }, sabuk: '#B45309' },
    { id: 14, nama: 'Madura (Sakera)', kepala: 'odheng', wk: '#B91C1C', wk2: '#111111', rambut: 'pendek', atas: { warna: '#FFFFFF', model: 'kemeja', pola: 'garis', warna2: '#DC2626' }, bawah: { tipe: 'celana', warna: '#111111' }, sabuk: '#7C2D12' },
    { id: 15, nama: 'Lampung (Tulang Bawang)', kepala: 'siger', wk: '#E8B923', wk2: '#B45309', rambut: 'sanggul', atas: { warna: '#FFFFFF', model: 'kurung', aksen: '#E8B923' }, bawah: { tipe: 'kain', warna: '#B91C1C', warna2: '#E8B923', pola: 'songket' } },
    { id: 16, nama: 'Palembang (Aesan Gede)', kepala: 'siger', wk: '#E8B923', wk2: '#B91C1C', rambut: 'sanggul', atas: { warna: '#991B1B', model: 'kurung', aksen: '#E8B923' }, bawah: { tipe: 'kain', warna: '#C9A227', warna2: '#7F1D1D', pola: 'songket' } },
    { id: 17, nama: 'Sasak (Pegon)', kepala: 'iket', wk: '#111111', wk2: '#E8B923', rambut: 'pendek', atas: { warna: '#111111', model: 'beskap', aksen: '#E8B923' }, bawah: { tipe: 'kain', warna: '#111111', warna2: '#C9A227', pola: 'songket' } },
    { id: 18, nama: 'NTT (Tenun Ikat)', kepala: 'langga', wk: '#D6B370', wk2: '#7C5A2A', rambut: 'pendek', atas: { warna: '#FFFFFF', model: 'kemeja' }, bawah: { tipe: 'kain', warna: '#7F1D1D', warna2: '#111111', pola: 'garis' }, selempang: ['#7F1D1D', '#111111', '#FDE047'] },
    { id: 19, nama: 'Banjar (Bagajah Gamuling)', kepala: 'sanggul-emas', wk: '#1A1A1A', wk2: '#E8B923', rambut: 'sanggul', atas: { warna: '#EAB308', model: 'kurung', aksen: '#B45309' }, bawah: { tipe: 'kain', warna: '#CA8A04', warna2: '#7C2D12', pola: 'songket' } },
    { id: 20, nama: 'Minahasa (Laku Tepu)', kepala: 'peci', wk: '#CA8A04', wk2: '#CA8A04', rambut: 'pendek', atas: { warna: '#EAB308', model: 'kurung' }, bawah: { tipe: 'celana', warna: '#CA8A04' }, sabuk: '#7C2D12' },
    { id: 21, nama: 'Gorontalo (Biliu)', kepala: 'sanggul-emas', wk: '#1A1A1A', wk2: '#E8B923', rambut: 'sanggul', atas: { warna: '#7C3AED', model: 'kurung', aksen: '#E8B923' }, bawah: { tipe: 'kain', warna: '#6D28D9', warna2: '#E8B923', pola: 'songket' } },
    { id: 22, nama: 'Maluku (Baju Cele)', kepala: 'peci', wk: '#111111', wk2: '#111111', rambut: 'pendek', atas: { warna: '#DC2626', model: 'kemeja', pola: 'kotak', warna2: '#FFFFFF' }, bawah: { tipe: 'celana', warna: '#111111' } },
    { id: 23, nama: 'Buton (Babu Nggawi)', kepala: 'sanggul-emas', wk: '#1A1A1A', wk2: '#E8B923', rambut: 'sanggul', atas: { warna: '#111111', model: 'kurung', aksen: '#E8B923' }, bawah: { tipe: 'kain', warna: '#111111', warna2: '#C9A227', pola: 'songket' } },
    { id: 24, nama: 'Jambi (Kurung Tanggung)', kepala: 'tengkuluk', wk: '#B91C1C', wk2: '#E8B923', rambut: 'sanggul', atas: { warna: '#B91C1C', model: 'kurung', aksen: '#E8B923' }, bawah: { tipe: 'kain', warna: '#7F1D1D', warna2: '#E8B923', pola: 'songket' } },
  ];
  // Karakter bawaan per provinsi (otomatis terpilih saat provinsi diisi; tetap bisa diganti).
  const MODEL_PROVINSI = {
    'Aceh': 11, 'Sumatera Utara': 6, 'Sumatera Barat': 5, 'Riau': 9, 'Kepulauan Riau': 9, 'Jambi': 24, 'Sumatera Selatan': 16,
    'Kepulauan Bangka Belitung': 9, 'Bengkulu': 16, 'Lampung': 15, 'DKI Jakarta': 12, 'Jawa Barat': 13, 'Banten': 13,
    'Jawa Tengah': 3, 'DI Yogyakarta': 4, 'Jawa Timur': 14, 'Bali': 1, 'Nusa Tenggara Barat': 17, 'Nusa Tenggara Timur': 18,
    'Kalimantan Barat': 7, 'Kalimantan Tengah': 7, 'Kalimantan Selatan': 19, 'Kalimantan Timur': 7, 'Kalimantan Utara': 7,
    'Sulawesi Utara': 20, 'Gorontalo': 21, 'Sulawesi Tengah': 21, 'Sulawesi Barat': 8, 'Sulawesi Selatan': 8, 'Sulawesi Tenggara': 23,
    'Maluku': 22, 'Maluku Utara': 22, 'Papua': 10, 'Papua Barat': 10, 'Papua Barat Daya': 10, 'Papua Selatan': 10, 'Papua Tengah': 10, 'Papua Pegunungan': 10,
  };

  function hash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  const pilih = (arr, h, geser) => arr[(h >>> geser) % arr.length];

  // Ciri warga: karakter adat pilihan (e.m, 1..10) + warna kulit/gerak dari nama + kata (selalu sama untuk orang yang sama).
  function ciri(e) {
    const h = hash((e.n || '') + '|' + (e.k || ''));
    const m = Number(e.m) >= 1 && Number(e.m) <= MODEL.length ? Number(e.m) : (MODEL_PROVINSI[e.p] || (h % MODEL.length) + 1);
    return { model: m, kulit: pilih(KULIT, h, 3), lambai: ((h >>> 23) % 5) === 0, fase: ((h >>> 9) % 628) / 100, lompat: ((h >>> 26) % 3) === 0 };
  }
  const kunciCiri = (c) => [c.model, c.kulit, c.lambai].join();

  function rrect(x, ctx, a, b, w, h, r) {
    x.beginPath();
    if (x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h);
    ctx();
  }
  // Isi motif kain di dalam path yang sedang aktif (clip).
  function motif(x, pola, w1, w2, bx, by, bw, bh, H) {
    x.save(); x.clip();
    x.fillStyle = w1; x.fillRect(bx, by, bw, bh);
    x.fillStyle = w2;
    const s = Math.max(1.5, H * 0.045);
    if (pola === 'kotak') { for (let yy = by; yy < by + bh; yy += s) for (let xx = bx; xx < bx + bw; xx += s) if (((Math.round((xx - bx) / s) + Math.round((yy - by) / s)) % 2) === 0) x.fillRect(xx, yy, s, s); }
    else if (pola === 'garis') { for (let yy = by + s * 0.5; yy < by + bh; yy += s * 1.4) x.fillRect(bx, yy, bw, s * 0.45); }
    else if (pola === 'batik') { for (let yy = by + s * 0.6; yy < by + bh; yy += s * 1.3) for (let xx = bx + ((yy - by) / s % 2 ? s * 0.6 : 0); xx < bx + bw; xx += s * 1.3) { x.beginPath(); x.arc(xx, yy, s * 0.32, 0, Math.PI * 2); x.fill(); } }
    else if (pola === 'songket') { for (let yy = by + s; yy < by + bh; yy += s * 1.6) { x.fillRect(bx, yy, bw, s * 0.2); for (let xx = bx + s * 0.5; xx < bx + bw; xx += s * 1.2) { x.beginPath(); x.moveTo(xx, yy - s * 0.4); x.lineTo(xx + s * 0.3, yy + s * 0.1); x.lineTo(xx, yy + s * 0.6); x.lineTo(xx - s * 0.3, yy + s * 0.1); x.fill(); } } }
    x.restore();
  }

  // Gambar satu warga berbaju adat menghadap depan; (0,0) = titik kaki tengah, tinggi H.
  function gambarOrang(x, H, c, langkah = 0) {
    const M = MODEL[c.model - 1];
    const ayun = langkah === 1 ? H * 0.04 : langkah === 2 ? -H * 0.04 : 0;
    const kepalaR = H * 0.13, kepalaY = -H * 0.83;
    x.fillStyle = 'rgba(0,0,0,.18)';
    x.beginPath(); x.ellipse(0, 0, H * 0.2, H * 0.045, 0, 0, Math.PI * 2); x.fill();
    // kaki + alas
    x.fillStyle = c.kulit;
    x.fillRect(-H * 0.12 - ayun, -H * 0.12, H * 0.08, H * 0.1); x.fillRect(H * 0.04 + ayun, -H * 0.12, H * 0.08, H * 0.1);
    x.fillStyle = '#2B2B2B';
    x.fillRect(-H * 0.14 - ayun, -H * 0.035 - Math.abs(ayun) * 0.3, H * 0.12, H * 0.035); x.fillRect(H * 0.02 + ayun, -H * 0.035 - Math.abs(ayun) * 0.3, H * 0.12, H * 0.035);
    // bawahan
    const B = M.bawah;
    if (B.tipe === 'celana') {
      x.fillStyle = B.warna;
      x.fillRect(-H * 0.15 - ayun, -H * 0.4, H * 0.13, H * 0.36); x.fillRect(H * 0.02 + ayun, -H * 0.4, H * 0.13, H * 0.36);
    } else if (B.tipe === 'rumbai') {
      x.strokeStyle = B.warna; x.lineWidth = Math.max(1, H * 0.018);
      for (let i = -8; i <= 8; i++) { x.strokeStyle = i % 2 ? B.warna : B.warna2; x.beginPath(); x.moveTo(i * H * 0.02, -H * 0.42); x.lineTo(i * H * 0.022 + ayun * 0.4, -H * 0.1); x.stroke(); }
    } else {
      x.beginPath(); x.moveTo(-H * 0.18, -H * 0.42); x.lineTo(H * 0.18, -H * 0.42); x.lineTo(H * 0.16 + ayun * 0.3, -H * 0.08); x.lineTo(-H * 0.16 + ayun * 0.3, -H * 0.08); x.closePath();
      motif(x, B.pola, B.warna, B.warna2, -H * 0.2, -H * 0.43, H * 0.4, H * 0.36, H);
    }
    // lengan
    const A = M.atas;
    const lengan = A.model === 'rompi' ? (A.dalam || c.kulit) : A.warna;
    x.fillStyle = lengan;
    const pendek = A.model === 'bodo';
    x.fillRect(-H * 0.27, -H * 0.66, H * 0.09, pendek ? H * 0.14 : H * 0.28);
    if (c.lambai) { x.save(); x.translate(H * 0.22, -H * 0.64); x.rotate(-2.5); x.fillRect(-H * 0.045, 0, H * 0.09, pendek ? H * 0.14 : H * 0.28); x.fillStyle = c.kulit; if (pendek) x.fillRect(-H * 0.035, H * 0.14, H * 0.07, H * 0.14); x.beginPath(); x.arc(0, H * 0.31, H * 0.05, 0, Math.PI * 2); x.fill(); x.restore(); }
    else x.fillRect(H * 0.18, -H * 0.66, H * 0.09, pendek ? H * 0.14 : H * 0.28);
    x.fillStyle = c.kulit;
    if (pendek) { x.fillRect(-H * 0.26, -H * 0.52, H * 0.07, H * 0.15); if (!c.lambai) x.fillRect(H * 0.19, -H * 0.52, H * 0.07, H * 0.15); }
    x.beginPath(); x.arc(-H * 0.225, -H * 0.36, H * 0.05, 0, Math.PI * 2); x.fill();
    if (!c.lambai) { x.beginPath(); x.arc(H * 0.225, -H * 0.36, H * 0.05, 0, Math.PI * 2); x.fill(); }
    // atasan
    if (A.model === 'rompi') { x.fillStyle = A.dalam || c.kulit; rrect(x, () => x.fill(), -H * 0.19, -H * 0.7, H * 0.38, H * 0.3, H * 0.07); }
    if (A.model === 'bodo') {
      x.fillStyle = A.warna; x.globalAlpha = 0.92;
      x.beginPath(); x.moveTo(-H * 0.28, -H * 0.68); x.lineTo(H * 0.28, -H * 0.68); x.lineTo(H * 0.22, -H * 0.38); x.lineTo(-H * 0.22, -H * 0.38); x.closePath(); x.fill();
      x.globalAlpha = 1;
    } else if (A.model === 'rompi') {
      x.fillStyle = A.warna;
      x.fillRect(-H * 0.19, -H * 0.7, H * 0.12, H * 0.3); x.fillRect(H * 0.07, -H * 0.7, H * 0.12, H * 0.3);
      x.fillStyle = A.aksen; for (let i = 0; i < 4; i++) { x.fillRect(-H * 0.17, -H * 0.66 + i * H * 0.07, H * 0.08, H * 0.02); x.fillRect(H * 0.09, -H * 0.66 + i * H * 0.07, H * 0.08, H * 0.02); }
      x.fillStyle = A.aksen2; x.fillRect(-H * 0.15, -H * 0.62, H * 0.04, H * 0.04); x.fillRect(H * 0.11, -H * 0.55, H * 0.04, H * 0.04);
    } else {
      x.fillStyle = A.warna;
      rrect(x, () => x.fill(), -H * 0.19, -H * 0.7, H * 0.38, A.model === 'kebaya' || A.model === 'kurung' ? H * 0.34 : H * 0.3, H * 0.07);
      if (A.pola) { x.beginPath(); if (x.roundRect) x.roundRect(-H * 0.19, -H * 0.7, H * 0.38, H * 0.3, H * 0.07); else x.rect(-H * 0.19, -H * 0.7, H * 0.38, H * 0.3); motif(x, A.pola, A.warna, A.warna2, -H * 0.2, -H * 0.71, H * 0.4, H * 0.32, H); }
      if (A.warna === '#FFFFFF') { x.strokeStyle = 'rgba(0,0,0,.16)'; x.lineWidth = H * 0.018; rrect(x, () => x.stroke(), -H * 0.19, -H * 0.7, H * 0.38, H * 0.3, H * 0.07); }
      if (A.model === 'kebaya') { x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.moveTo(-H * 0.06, -H * 0.7); x.lineTo(0, -H * 0.52); x.lineTo(H * 0.06, -H * 0.7); x.fill(); }
      if (A.model === 'beskap') { x.fillStyle = A.aksen; for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(H * 0.05, -H * 0.64 + i * H * 0.08, H * 0.016, 0, Math.PI * 2); x.fill(); } }
      if (A.model === 'kurung' && A.aksen) { x.fillStyle = A.aksen; x.fillRect(-H * 0.19, -H * 0.48, H * 0.38, H * 0.025); }
    }
    if (M.sabuk) { x.fillStyle = M.sabuk; x.fillRect(-H * 0.19, -H * 0.43, H * 0.38, H * 0.05); }
    if (M.samping) { x.beginPath(); x.rect(-H * 0.2, -H * 0.44, H * 0.4, H * 0.14); motif(x, 'songket', M.samping.warna, M.samping.warna2, -H * 0.2, -H * 0.44, H * 0.4, H * 0.14, H); }
    if (M.selempang) { const [s1, s2, s3] = M.selempang; x.save(); x.beginPath(); x.moveTo(-H * 0.19, -H * 0.7); x.lineTo(-H * 0.07, -H * 0.7); x.lineTo(H * 0.19, -H * 0.42); x.lineTo(H * 0.07, -H * 0.42); x.closePath(); x.clip(); x.fillStyle = s1; x.fillRect(-H * 0.2, -H * 0.72, H * 0.4, H * 0.32); x.fillStyle = s2; for (let i = 0; i < 6; i++) x.fillRect(-H * 0.2, -H * 0.69 + i * H * 0.05, H * 0.4, H * 0.015); x.fillStyle = s3; for (let i = 0; i < 6; i++) x.fillRect(-H * 0.2, -H * 0.675 + i * H * 0.05, H * 0.4, H * 0.006); x.restore(); }
    if (M.noken) { x.fillStyle = M.noken; x.beginPath(); x.ellipse(H * 0.2, -H * 0.45, H * 0.08, H * 0.1, 0, 0, Math.PI * 2); x.fill(); x.strokeStyle = M.noken; x.lineWidth = H * 0.015; x.beginPath(); x.moveTo(H * 0.16, -H * 0.53); x.lineTo(-H * 0.08, -H * 0.7); x.stroke(); }
    // kepala + rambut
    x.fillStyle = c.kulit; x.beginPath(); x.arc(0, kepalaY, kepalaR, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#1F1A17';
    if (M.rambut === 'pendek') { x.beginPath(); x.arc(0, kepalaY - kepalaR * 0.15, kepalaR * 1.02, Math.PI * 1.05, Math.PI * 1.95); x.fill(); x.fillRect(-kepalaR, kepalaY - kepalaR * 0.55, kepalaR * 2, kepalaR * 0.4); }
    if (M.rambut === 'sanggul') { x.beginPath(); x.arc(0, kepalaY - kepalaR * 0.1, kepalaR * 1.06, Math.PI, 0); x.fill(); x.beginPath(); x.arc(0, kepalaY - kepalaR * 1.05, kepalaR * 0.5, 0, Math.PI * 2); x.fill(); }
    const wk = M.wk, wk2 = M.wk2;
    switch (M.kepala) {
      case 'udeng': x.fillStyle = wk; x.fillRect(-kepalaR * 1.08, kepalaY - kepalaR * 0.95, kepalaR * 2.16, kepalaR * 0.55); x.beginPath(); x.moveTo(-kepalaR * 0.2, kepalaY - kepalaR * 0.9); x.lineTo(kepalaR * 0.25, kepalaY - kepalaR * 1.6); x.lineTo(kepalaR * 0.55, kepalaY - kepalaR * 0.85); x.fill(); x.fillStyle = wk2; x.fillRect(-kepalaR * 1.08, kepalaY - kepalaR * 0.5, kepalaR * 2.16, kepalaR * 0.1); break;
      case 'sanggul-bunga': x.fillStyle = wk; for (let i = 0; i < 5; i++) { const a = i * 1.2566; x.beginPath(); x.arc(kepalaR * 0.55 + Math.cos(a) * kepalaR * 0.22, kepalaY - kepalaR * 0.95 + Math.sin(a) * kepalaR * 0.22, kepalaR * 0.17, 0, Math.PI * 2); x.fill(); } x.fillStyle = wk2; x.beginPath(); x.arc(kepalaR * 0.55, kepalaY - kepalaR * 0.95, kepalaR * 0.1, 0, Math.PI * 2); x.fill(); break;
      case 'blangkon': x.fillStyle = wk; x.beginPath(); x.arc(0, kepalaY - kepalaR * 0.25, kepalaR * 1.08, Math.PI, 0); x.fill(); x.fillRect(-kepalaR * 1.08, kepalaY - kepalaR * 0.3, kepalaR * 2.16, kepalaR * 0.3); x.fillStyle = wk2; x.fillRect(-kepalaR * 1.08, kepalaY - kepalaR * 0.45, kepalaR * 2.16, kepalaR * 0.12); break;
      case 'konde': x.fillStyle = wk2; x.beginPath(); x.arc(kepalaR * 0.4, kepalaY - kepalaR * 1.1, kepalaR * 0.12, 0, Math.PI * 2); x.fill(); break;
      case 'tanduk': x.fillStyle = wk; x.beginPath(); x.moveTo(-kepalaR * 1.9, kepalaY - kepalaR * 1.5); x.quadraticCurveTo(-kepalaR * 0.6, kepalaY - kepalaR * 0.5, 0, kepalaY - kepalaR * 0.9); x.quadraticCurveTo(kepalaR * 0.6, kepalaY - kepalaR * 0.5, kepalaR * 1.9, kepalaY - kepalaR * 1.5); x.lineTo(kepalaR * 1.2, kepalaY - kepalaR * 0.4); x.lineTo(-kepalaR * 1.2, kepalaY - kepalaR * 0.4); x.closePath(); x.fill(); x.fillStyle = wk2; x.fillRect(-kepalaR * 1.1, kepalaY - kepalaR * 0.55, kepalaR * 2.2, kepalaR * 0.12); break;
      case 'sortali': x.fillStyle = wk; x.fillRect(-kepalaR * 1.06, kepalaY - kepalaR * 0.7, kepalaR * 2.12, kepalaR * 0.32); x.fillStyle = wk2; x.beginPath(); x.moveTo(0, kepalaY - kepalaR * 1.25); x.lineTo(kepalaR * 0.22, kepalaY - kepalaR * 0.7); x.lineTo(-kepalaR * 0.22, kepalaY - kepalaR * 0.7); x.fill(); break;
      case 'bulu': x.fillStyle = wk; x.fillRect(-kepalaR * 1.05, kepalaY - kepalaR * 0.7, kepalaR * 2.1, kepalaR * 0.25); for (let i = -1; i <= 1; i++) { x.fillStyle = i ? wk2 : wk; x.beginPath(); x.ellipse(i * kepalaR * 0.45, kepalaY - kepalaR * 1.45, kepalaR * 0.16, kepalaR * 0.75, i * 0.35, 0, Math.PI * 2); x.fill(); } break;
      case 'sanggul-emas': x.fillStyle = wk2; x.fillRect(-kepalaR * 0.6, kepalaY - kepalaR * 1.2, kepalaR * 1.2, kepalaR * 0.14); x.beginPath(); x.arc(kepalaR * 0.5, kepalaY - kepalaR * 1.0, kepalaR * 0.14, 0, Math.PI * 2); x.fill(); break;
      case 'songkok': case 'peci': x.fillStyle = wk; x.fillRect(-kepalaR * 0.95, kepalaY - kepalaR * 1.25, kepalaR * 1.9, kepalaR * 0.75); break;
      case 'meukeutop': for (let i = 0; i < 4; i++) { x.fillStyle = [wk, wk2, '#15803D', '#111111'][i]; x.fillRect(-kepalaR * (0.95 - i * 0.12), kepalaY - kepalaR * (1.1 + i * 0.32), kepalaR * (1.9 - i * 0.24), kepalaR * 0.34); } x.fillStyle = wk2; x.beginPath(); x.arc(0, kepalaY - kepalaR * 2.35, kepalaR * 0.18, 0, Math.PI * 2); x.fill(); break;
      case 'iket': x.fillStyle = wk; x.beginPath(); x.moveTo(-kepalaR * 1.1, kepalaY - kepalaR * 0.35); x.lineTo(-kepalaR * 0.9, kepalaY - kepalaR * 1.15); x.lineTo(kepalaR * 0.9, kepalaY - kepalaR * 1.15); x.lineTo(kepalaR * 1.1, kepalaY - kepalaR * 0.35); x.closePath(); x.fill(); x.fillStyle = wk2; x.fillRect(-kepalaR * 1.05, kepalaY - kepalaR * 0.55, kepalaR * 2.1, kepalaR * 0.1); x.beginPath(); x.moveTo(kepalaR * 0.6, kepalaY - kepalaR * 1.1); x.lineTo(kepalaR * 1.25, kepalaY - kepalaR * 1.55); x.lineTo(kepalaR * 0.95, kepalaY - kepalaR * 0.95); x.fill(); break;
      case 'odheng': x.fillStyle = wk; x.fillRect(-kepalaR * 1.08, kepalaY - kepalaR * 0.95, kepalaR * 2.16, kepalaR * 0.5); x.fillStyle = wk2; x.beginPath(); x.moveTo(kepalaR * 0.3, kepalaY - kepalaR * 0.95); x.lineTo(kepalaR * 0.55, kepalaY - kepalaR * 1.55); x.lineTo(kepalaR * 0.8, kepalaY - kepalaR * 0.95); x.fill(); break;
      case 'siger': x.fillStyle = wk; x.beginPath(); x.moveTo(-kepalaR * 1.3, kepalaY - kepalaR * 0.6); for (let i = 0; i <= 8; i++) { const xx = -kepalaR * 1.3 + i * kepalaR * 0.325; x.lineTo(xx, kepalaY - kepalaR * (i % 2 ? 1.25 : 1.85 - Math.abs(i - 4) * 0.12)); } x.lineTo(kepalaR * 1.3, kepalaY - kepalaR * 0.6); x.closePath(); x.fill(); x.fillStyle = wk2; x.fillRect(-kepalaR * 1.2, kepalaY - kepalaR * 0.75, kepalaR * 2.4, kepalaR * 0.12); break;
      case 'langga': x.fillStyle = wk; x.beginPath(); x.ellipse(0, kepalaY - kepalaR * 0.75, kepalaR * 1.6, kepalaR * 0.3, 0, 0, Math.PI * 2); x.fill(); x.fillStyle = wk2; x.beginPath(); x.moveTo(-kepalaR * 0.55, kepalaY - kepalaR * 0.8); x.lineTo(0, kepalaY - kepalaR * 2.4); x.lineTo(kepalaR * 0.55, kepalaY - kepalaR * 0.8); x.fill(); break;
      case 'tengkuluk': x.fillStyle = wk; x.beginPath(); x.arc(0, kepalaY - kepalaR * 0.3, kepalaR * 1.12, Math.PI * 0.95, Math.PI * 2.05); x.fill(); x.beginPath(); x.moveTo(-kepalaR * 0.4, kepalaY - kepalaR * 1.2); x.lineTo(kepalaR * 1.5, kepalaY - kepalaR * 1.7); x.lineTo(kepalaR * 1.0, kepalaY - kepalaR * 0.9); x.fill(); x.fillStyle = wk2; x.fillRect(-kepalaR * 1.05, kepalaY - kepalaR * 0.45, kepalaR * 2.1, kepalaR * 0.1); break;
      case 'mahkota': for (let i = -3; i <= 3; i++) { x.fillStyle = [wk, wk2, '#22C55E', '#FDE047'][(i + 4) % 4]; x.beginPath(); x.ellipse(i * kepalaR * 0.32, kepalaY - kepalaR * 1.55, kepalaR * 0.13, kepalaR * 0.8, i * 0.22, 0, Math.PI * 2); x.fill(); } x.fillStyle = '#7C2D12'; x.fillRect(-kepalaR * 1.05, kepalaY - kepalaR * 0.8, kepalaR * 2.1, kepalaR * 0.28); break;
    }
    x.fillStyle = '#1F1A17';
    x.beginPath(); x.arc(-kepalaR * 0.35, kepalaY + kepalaR * 0.15, kepalaR * 0.11, 0, Math.PI * 2); x.arc(kepalaR * 0.35, kepalaY + kepalaR * 0.15, kepalaR * 0.11, 0, Math.PI * 2); x.fill();
  }

  // Sprite per kombinasi ciri + fase langkah, digambar sekali lalu dipakai ulang (ringan untuk ribuan warga).
  // MRKT-116: sprite disimpan di beberapa kanvas "atlas" besar dengan 4 tingkat ukuran (penuh, 1/2, 1/4, 1/8),
  // bukan ribuan kanvas kecil per ukuran piksel. Dulu warga yang berjalan maju-mundur terus membuat kanvas baru
  // (±80/dtk), memicu GC & tekanan memori GPU (patah-patah, bahkan tab crash di HP). Kini jumlah kanvas kecil & tetap.
  const SPR_H = 96, SPR_W = 80, SPR_ATAS = 34, SPR_BAWAH = 6; // ruang atas untuk hiasan kepala tinggi (mahkota, tanduk)
  const SPR_T = SPR_H + SPR_ATAS + SPR_BAWAH;
  const TINGKAT = 4; // tinggi badan per tingkat: 96, 48, 24, 12 px
  function buatAtlas(cw, ch) {
    const sw = cw + 2, sh = ch + 2; // 1 px tepi transparan agar sampling tidak mengambil sel tetangga
    const kolom = Math.max(1, Math.floor(1024 / sw)), baris = Math.max(1, Math.floor(1024 / sh)), per = kolom * baris;
    const halaman = [];
    let n = 0;
    return () => {
      const i = n++, hal = Math.floor(i / per), j = i % per;
      if (!halaman[hal]) { const c = document.createElement('canvas'); c.width = kolom * sw; c.height = baris * sh; halaman[hal] = c; }
      return { cv: halaman[hal], x: (j % kolom) * sw + 1, y: Math.floor(j / kolom) * sh + 1, w: cw, h: ch };
    };
  }
  const atlas = Array.from({ length: TINGKAT }, (_, i) => buatAtlas(SPR_W >> i, Math.round(SPR_T / (1 << i))));
  const cacheSprite = new Map();
  // MRKT-120: membuat sprite baru (gambar vektor + rasterisasi ke atlas) mahal. Saat plaza baru dimuat, ratusan
  // kombinasi ciri dibutuhkan sekaligus sehingga satu frame bisa membeku ±1 dtk di HP. Kini tiap frame hanya boleh
  // membuat beberapa sel sprite; warga yang spritenya belum siap muncul di frame berikutnya (perlahan, tanpa lag).
  const jatah = { sisa: Infinity, batas: Infinity };
  const spriteSiap = (c, langkah) => cacheSprite.get(kunciCiri(c) + '|' + langkah) || null;
  // Entri sprite = [sel tingkat 0..3]; tingkat kecil dibuat saat pertama dibutuhkan dari tingkat di atasnya (halus).
  function sprite(c, langkah) {
    const k = kunciCiri(c) + '|' + langkah;
    let s = cacheSprite.get(k);
    if (s) return s;
    jatah.sisa -= 2;
    const sel = atlas[0]();
    const x = sel.cv.getContext('2d');
    x.save(); x.beginPath(); x.rect(sel.x, sel.y, sel.w, sel.h); x.clip();
    x.translate(sel.x + SPR_W / 2, sel.y + SPR_H + SPR_ATAS);
    gambarOrang(x, SPR_H, c, langkah);
    x.restore();
    s = [sel];
    cacheSprite.set(k, s);
    return s;
  }
  function selTingkat(s, i) {
    if (s[i]) return s[i];
    const atas = selTingkat(s, i - 1), sel = atlas[i]();
    jatah.sisa -= 1;
    const x = sel.cv.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(atas.cv, atas.x, atas.y, atas.w, atas.h, sel.x, sel.y, sel.w, sel.h);
    return (s[i] = sel);
  }
  // Gambar sprite ke kotak (dx, dy, dw, dh) dari tingkat terkecil yang masih ≥ tinggi badan di layar (pxH, px perangkat).
  const tingkatUntuk = (pxH) => { let i = 0; while (i < TINGKAT - 1 && (SPR_H >> (i + 1)) >= pxH) i++; return i; };
  // Sprite + tingkat ukurannya sudah ada (tidak perlu membuat apa pun) atau jatah frame ini masih cukup.
  const bisaGambar = (c, langkah, pxH) => { const s = spriteSiap(c, langkah); return (s && s[tingkatUntuk(pxH)]) || (jatah.sisa > 0 && performance.now() < jatah.batas); };
  function gambarSprite(ctx, s, pxH, dx, dy, dw, dh) {
    const sel = selTingkat(s, tingkatUntuk(pxH));
    ctx.drawImage(sel.cv, sel.x, sel.y, sel.w, sel.h, dx, dy, dw, dh);
  }
  const cacheAvatar = new Map();
  const acak = (seed) => { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
  const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function YCSFestival(canvas, opsi = {}) {
    const ctx = canvas.getContext('2d');
    const gerakMinim = opsi.gerakMinim ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Kapasitas gambar sekaligus: HP ringan 1.200, lainnya 2.000 (total warga bisa puluhan ribu; tampil bergilir).
    const MAKS_GAMBAR = opsi.maksGambar || ((navigator.deviceMemory && navigator.deviceMemory <= 3) || (navigator.hardwareConcurrency || 8) <= 4 ? 1200 : 2000);
    const wadah = opsi.wadahBalon || canvas.parentElement;
    const latar = new Image();
    let siapLatar = false, W = 0, H = 0, dpr = 1, warga = [], raf = 0, terlihat = true, tAkhir = 0, tLalu = 0;
    // Anggaran gambar (MRKT-110): mulai sesuai kelas perangkat, lalu disetel otomatis tiap ±1 dtk dari lama menggambar
    // kerumunan (target ≤ 10 ms/frame). Warga di luar anggaran tetap dihitung & bergerak, hanya tidak digambar.
    const hematPerangkat = document.documentElement.classList.contains('hemat');
    let anggaran = hematPerangkat ? 350 : 700, ukurMs = 0, ukurN = 0, ukurT = 0, urutPrio = null, urutKunci = '';
    const ANGGARAN_MIN = 150, ANGGARAN_MAKS = 2500;
    const SPRITE_PER_FRAME = hematPerangkat ? 6 : 10; // satuan: sel atlas baru (sprite penuh = 2, tingkat kecil = 1)
    const pentingW = (w) => w === wargaSaya || w.tetap || w.sasaran || w.kenaT || w.hp != null || w.mati || balon.some((b) => b.w === w);
    function pilihTampil() {
      if (warga.length <= anggaran) { warga.forEach((w) => { w.tampil = true; }); return warga; }
      const kunci = warga.length + '|' + (warga[0] && warga[0].n) + '|' + (warga[warga.length - 1] && warga[warga.length - 1].n);
      if (kunci !== urutKunci) { // urutan acak stabil: warga yang tampil tidak berganti-ganti tiap frame
        urutKunci = kunci;
        urutPrio = warga.slice().sort((a, b) => (a.prio ??= hash((a.n || '') + '|' + a.k)) - (b.prio ??= hash((b.n || '') + '|' + b.k)));
      }
      const out = [];
      for (const w of warga) if (pentingW(w)) out.push(w);
      for (const w of urutPrio) { if (out.length >= anggaran) break; if (!pentingW(w)) out.push(w); }
      warga.forEach((w) => { w.tampil = false; });
      out.forEach((w) => { w.tampil = true; });
      return out;
    }
    // MRKT-120: lapisan warga diam (ratusan–ribuan warga di luar anggaran) dulu digambar sekaligus dalam satu frame.
    // Kini dibangun bertahap (±120 warga per frame) di kanvas kerja; setelah lengkap ditukar dan dipudarkan masuk.
    const lapis = { cv: null, kerja: null, antri: null, i: 0, kunci: '', t: 0, tTukar: 0 };
    const LAPIS_PER_FRAME = 120;
    function gambarLapisDiam(b) {
      const kunci = urutKunci + '|' + anggaran + '|' + W + '|' + H + '|' + dpr;
      const kini = performance.now();
      if (!lapis.antri && lapis.kunci !== kunci && kini - lapis.t > 1500) {
        lapis.kunci = kunci; lapis.t = kini;
        if (!lapis.kerja) lapis.kerja = document.createElement('canvas');
        lapis.kerja.width = Math.round(W * dpr); lapis.kerja.height = Math.round(H * dpr);
        lapis.antri = warga.filter((w) => w.tampil === false && !w.mati).sort((p, q) => p.y - q.y);
        lapis.i = 0; lapis.b = b;
      }
      if (lapis.antri) {
        const x = lapis.kerja.getContext('2d'), bb = lapis.b;
        let n = 0;
        const batasLapis = performance.now() + 5; // maks ±5 ms per frame untuk lapisan ini
        while (lapis.i < lapis.antri.length && n < LAPIS_PER_FRAME && (n % 8 || performance.now() < batasLapis)) {
          const w = lapis.antri[lapis.i];
          const py = area.y0 + w.y * (area.y1 - area.y0), h = bb * skalaY(py), k = h / SPR_H;
          if (!bisaGambar(w.c, 0, h * dpr)) break; // jatah sprite frame ini habis: lanjut di frame berikutnya
          gambarSprite(x, sprite(w.c, 0), h * dpr, (w.x * W - SPR_W * k / 2) * dpr, (py - (SPR_H + SPR_ATAS) * k) * dpr, SPR_W * k * dpr, SPR_T * k * dpr);
          lapis.i++; n++;
        }
        lapis.baru = true;
        if (lapis.i >= lapis.antri.length) { // lengkap: tukar kanvas kerja ↔ tampil
          const lama = lapis.cv; lapis.cv = lapis.kerja; lapis.kerja = lama; lapis.antri = null; lapis.tTukar = kini;
        }
      }
      if (lapis.cv) {
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = gerakMinim ? 1 : Math.min(1, (kini - lapis.tTukar) / 600);
        ctx.drawImage(lapis.cv, 0, 0); ctx.restore();
      }
    }
    function setelAnggaran(ms) {
      ukurMs += ms; ukurN++;
      const kini = performance.now();
      if (kini - ukurT < 1000 || ukurN < 8) return;
      const rata = ukurMs / ukurN;
      ukurMs = 0; ukurN = 0; ukurT = kini;
      if (rata > 10 && anggaran > ANGGARAN_MIN) anggaran = Math.max(ANGGARAN_MIN, Math.round(anggaran * (rata > 20 ? 0.6 : 0.8)));
      else if (rata < 5 && anggaran < Math.min(ANGGARAN_MAKS, warga.length)) anggaran = Math.min(ANGGARAN_MAKS, Math.round(anggaran * 1.15) + 20);
    }
    let balonAktif = opsi.balonAktif ?? true;
    let area = { y0: 0, y1: 0, imgH: 0, imgW: 0, imgX: 0 };
    const balon = []; // {w, el, sampai, pin}
    const efek = []; // cahaya dari judul ke warga: {w, t0}
    const kilau = Array.from({ length: 22 }, (_, i) => { const r = acak(i * 7919 + 13); return { x: r(), y: r(), f: r() * 6.28, k: 0.8 + r() * 1.6, s: 0.6 + r() * 0.9 }; });
    const burung = Array.from({ length: 3 }, (_, i) => ({ y: 0.1 + i * 0.07, v: 0.018 + i * 0.006, off: i * 0.37 }));
    latar.onload = () => { siapLatar = true; ukur(); };
    latar.src = (canvas.clientWidth > 700 ? LATAR.besar : LATAR.kecil);
    const gelImg = new Image();
    let siapGel = false;
    gelImg.onload = () => { siapGel = true; };
    gelImg.src = '/assets/img/festival/gelembung.webp';
    const gelState = GELEMBUNG.map((g, i) => ({ ...g, i, fase: i * 1.7, pop: -9, hover: 0 }));
    let gelLabel = null;
    const judulImg = new Image();
    let siapJudul = false;
    judulImg.onload = () => { siapJudul = true; };
    judulImg.src = (canvas.clientWidth > 700 ? JUDUL.besar : JUDUL.kecil);
    const kilap = document.createElement('canvas');

    function ukur() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      dpr = RESOLUSI.dpr;
      W = w; H = h;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      latarKunci = '';
      // Layar lebar: gambar latar utuh selebar panggung. Layar tegak (HP): latar diperbesar sampai ±42% tinggi panggung
      // (sisi kiri-kanan terpotong) agar gerbang tidak tampak jauh dan plaza buatan di bawahnya tidak terlalu panjang.
      const rasio = siapLatar ? latar.height / latar.width : 588 / 1654;
      area.imgH = Math.max(W * rasio, H * 0.42);
      area.imgW = area.imgH / rasio;
      area.imgX = (W - area.imgW) / 2;
      area.y0 = Math.min(H * 0.8, area.imgH * 0.86);
      area.y1 = H * 0.975;
      gambar(performance.now());
    }

    // Ukuran warga mengikuti jumlah: sedikit = besar, ramai = mengecil.
    const tinggiDasar = () => {
      const n = Math.max(1, warga.length);
      const luas = (area.y1 - area.y0) * W;
      return Math.max(H * 0.03, Math.min(H * 0.17, Math.sqrt(luas / n) * 0.9));
    };
    const skalaY = (y) => 0.5 + 0.62 * Math.max(0, Math.min(1, (y - area.y0) / Math.max(1, area.y1 - area.y0)));

    function tujuanBaru(w, r) {
      // Tujuan acak, tapi tidak di dalam zona monster (bila ada).
      for (let i = 0; i < 12; i++) {
        w.tx = 0.03 + r() * 0.94;
        w.ty = r();
        if (!diZona(w.tx, w.ty)) break;
      }
      w.jeda = r() < 0.35 ? 0.8 + r() * 2.5 : 0;
    }
    // Zona monster (Lawan Monster): {x, atas, kaki, lebar} dalam px layar. Warga tidak boleh menimpa monster:
    // yang berada di dalam zona menyingkir ke sisi terdekat, dan tidak ada yang berjalan menembusnya.
    let lantaiHook = null, cemas = 0; // lantaiHook: gambar di lantai SEBELUM warga (mis. retakan tanah); cemas 0..1: warga khawatir
    let zona = null, panik = false, wargaSaya = null; // wargaSaya: karakter milik pengunjung (ditandai "KAMU" saat event)
    function diZona(x, y) {
      if (!zona || !W) return false;
      const py = area.y0 + y * (area.y1 - area.y0), px = x * W;
      const hh = tinggiDasar() * skalaY(py);
      return px > zona.x - zona.lebar / 2 - hh * 0.3 && px < zona.x + zona.lebar / 2 + hh * 0.3 && py > zona.atas && py - hh < zona.kaki + 4;
    }
    function keluarZona(w) {
      const kiri = (zona.x - zona.lebar / 2) / W - 0.07, kanan = (zona.x + zona.lebar / 2) / W + 0.07;
      let keKiri = w.x * W < zona.x;
      if (keKiri && kiri < 0.03) keKiri = false;
      if (!keKiri && kanan > 0.97) keKiri = kiri >= 0.03;
      // Sebar ke seluruh sisi plaza (bukan berbaris di tepi zona) agar kerumunan tetap natural.
      w.tx = keKiri ? 0.02 + w.r() * Math.max(0.01, kiri - 0.02) : kanan + w.r() * Math.max(0.01, 0.98 - kanan);
      w.ty = Math.min(1, Math.max(0, w.y + (w.r() - 0.5) * 0.6));
      w.jeda = 0; w.diam = false; w.kabur = true;
    }
    function siapkanWarga(e, i, dariGerbang) {
      const w = { ...e, c: ciri(e) };
      w.r = acak(hash((e.n || '') + (e.k || '') + i));
      w.x = dariGerbang ? 0.5 : 0.03 + w.r() * 0.94;
      w.y = dariGerbang ? 0 : w.r();
      w.v = 0.045 + w.r() * 0.05;
      tujuanBaru(w, w.r);
      if (dariGerbang) { w.tx = 0.42 + w.r() * 0.16; w.ty = 0.72 + w.r() * 0.2; w.jeda = 0; }
      w.langkahT = w.r() * 10;
      return w;
    }

    // Latar (foto + plaza) dan sinar langit digambar ke kanvas cadangan, bukan tiap frame: belasan gradien
    // selebar panggung per frame adalah biaya terbesar di HP. Foto & plaza hanya digambar ulang saat ukuran berubah;
    // sinar (berputar sangat pelan) diperbarui tiap ±250 ms, atau tiap frame saat cahaya judul sedang dipicu.
    // MRKT-116: hasilnya ditaruh di kanvas TERSENDIRI di belakang kanvas warga (lapisan DOM), bukan disalin ke kanvas
    // warga tiap frame. Menyalin gambar selebar panggung + judul 1600 px tiap frame adalah biaya terbesar yang tersisa;
    // kini browser cukup menyusun dua lapisan, dan latar hanya digambar ulang tiap ±250 ms.
    const latarStatis = document.createElement('canvas'), latarCache = document.createElement('canvas');
    latarCache.className = 'fest-latar'; latarCache.setAttribute('aria-hidden', 'true'); latarCache.style.pointerEvents = 'none';
    canvas.before(latarCache);
    let latarKunci = '', sinarT = -1e9;
    function siapkanKanvas(c) {
      const cw = Math.max(1, Math.round(W * dpr)), ch = Math.max(1, Math.round(H * dpr));
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
      const x = c.getContext('2d');
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.clearRect(0, 0, W, H);
      return x;
    }
    function gambarLatarCache(t) {
      const kunci = W + 'x' + H + '@' + dpr + (siapLatar ? 'L' : '');
      const baru = kunci !== latarKunci;
      if (baru) { latarKunci = kunci; gambarLatar(siapkanKanvas(latarStatis)); }
      if (gerakMinim) {
        if (baru) { const x = siapkanKanvas(latarCache); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(latarStatis, 0, 0); }
        return;
      }
      if (baru || t - sinarT > 250 || t < sinarT || pemicu(t) > 0) {
        sinarT = t;
        const x = siapkanKanvas(latarCache);
        x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(latarStatis, 0, 0); x.setTransform(dpr, 0, 0, dpr, 0, 0);
        gambarSinar(x, t);
        // Teks judul digambar ulang DI ATAS sinar (ikut lapisan latar; kilapnya di kanvas warga).
        if (siapJudul) { const k = kotakJudul(); x.drawImage(judulImg, k.x, k.y, k.w, k.h); }
      }
    }
    function gambarLatar(ctx) {
      const ih = area.imgH;
      // lanjutan plaza di bawah gambar (warna diambil dari tepi bawah gambar)
      const g = ctx.createLinearGradient(0, ih - 2, 0, H);
      g.addColorStop(0, '#ECCEA4'); g.addColorStop(1, '#DCBE93');
      ctx.fillStyle = g; ctx.fillRect(0, ih - 2, W, H - ih + 2);
      ctx.strokeStyle = 'rgba(150,115,70,.16)'; ctx.lineWidth = 1;
      const vx = W / 2, vy = ih * 0.72;
      for (let i = -14; i <= 14; i++) { const xb = vx + i * W * 0.085; const t = (ih - vy) / (H - vy); ctx.beginPath(); ctx.moveTo(vx + (xb - vx) * t, ih); ctx.lineTo(xb, H); ctx.stroke(); }
      for (let k = 1; k < 10; k++) { const yy = ih + (H - ih) * Math.pow(k / 10, 1.5); ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); }
      if (siapLatar) ctx.drawImage(latar, area.imgX, 0, area.imgW, ih);
      else { const s = ctx.createLinearGradient(0, 0, 0, ih); s.addColorStop(0, '#5BB8F0'); s.addColorStop(1, '#ECCEA4'); ctx.fillStyle = s; ctx.fillRect(0, 0, W, ih); }
      // sambungan halus antara gambar dan lanjutan plaza
      const f = ctx.createLinearGradient(0, ih - 24, 0, ih + 6);
      f.addColorStop(0, 'rgba(236,206,164,0)'); f.addColorStop(1, 'rgba(236,206,164,.9)');
      ctx.fillStyle = f; ctx.fillRect(0, ih - 24, W, 30);
    }

    function gerak(dt) {
      if (gerakMinim) return;
      // warga yang pulang: hapus setelah sampai gerbang (atau maks 20 dtk)
      if (warga.some((w) => w.pergi)) { const t = performance.now(); warga = warga.filter((w) => !w.pergi || (t - w.pergi < 20000 && !(w.y < 0.02 && Math.abs(w.x - w.tx) < 0.03))); }
      for (const w of warga) {
        if (w.mati) { w.jalan = false; continue; }
        if (w.tampil === false && !w.pergi) { w.jalan = false; continue; }
        if (zona && !w.kabur && diZona(w.x, w.y)) keluarZona(w);
        // Panik: warga dekat monster lari menjauh (bukan sekadar keluar zona).
        if (panik && zona && !w.kabur && w.layar && Math.abs(w.layar.x - zona.x) < zona.lebar * 1.6 && w.layar.kaki > zona.atas - zona.lebar * 0.3) keluarZona(w);
        if (w.diam) continue;
        if (w.jeda > 0) { w.jeda -= dt; w.jalan = false; continue; }
        const dx = w.tx - w.x, dy = (w.ty - w.y) * 0.6;
        const jarak = Math.hypot(dx, dy);
        if (jarak < 0.004) { if (w.pergi) { w.y = 0; continue; } w.kabur = false; tujuanBaru(w, w.r); continue; }
        const s = (0.6 + 0.6 * w.y) * w.v * dt * (w.kabur ? 2.6 : panik ? 1.5 : 1);
        const nx = w.x + (dx / jarak) * Math.min(s, jarak), ny = w.y + (dy / jarak) * Math.min(s, jarak) / 0.6;
        // Langkah berikutnya masuk zona monster → pilih tujuan lain (jangan menembus monster).
        if (zona && !w.kabur && diZona(nx, ny)) { tujuanBaru(w, w.r); w.jeda = 0; continue; }
        w.x = nx; w.y = ny;
        w.jalan = true;
        w.langkahT += dt * 7;
      }
    }

    function gambar(t) {
      if (!W) return;
      const dt = Math.min(0.1, tLalu ? (t - tLalu) / 1000 : 0);
      tLalu = t;
      gerak(dt);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      gambarLatarCache(t);
      gambarSuasana(t);
      gambarGelembung(t);
      gambarJudul(t);
      if (lantaiHook) { ctx.save(); try { lantaiHook(ctx, t); } catch (e) { lantaiHook = null; } ctx.restore(); }
      const b = tinggiDasar();
      const t0Kerumunan = performance.now();
      jatah.sisa = SPRITE_PER_FRAME; jatah.batas = t0Kerumunan + 8;
      const tampil = pilihTampil();
      if (tampil !== warga) { for (const w of warga) if (!w.tampil) w.layar = null; gambarLapisDiam(b); }
      const urut = tampil.slice().sort((p, q) => p.y - q.y);
      for (const w of urut) {
        const py = area.y0 + w.y * (area.y1 - area.y0);
        const h = b * skalaY(py);
        const px = w.x * W;
        const langkah = w.jalan ? (Math.floor(w.langkahT) % 2) + 1 : 0;
        const naik = w.jalan ? Math.abs(Math.sin(w.langkahT * Math.PI)) * h * 0.03 : 0;
        if (!bisaGambar(w.c, langkah, h * dpr)) { w.layar = null; continue; } // muncul di frame berikutnya
        const sp = sprite(w.c, langkah);
        const k = h / SPR_H, sw = SPR_W * k, sh = SPR_T * k;
        if (w.mati) { gambarTumbang(w, sp, px, py, h, sw, sh, k, t); continue; }
        if (!w.muncul) w.muncul = t;
        const pudar = gerakMinim ? 1 : Math.min(1, (t - w.muncul) / 450);
        const dekat = panik && zona && Math.abs(px - zona.x) < zona.lebar * 1.4;
        const getar = dekat ? Math.sin(t / 26 + px) * Math.max(1, h * 0.03) : cemas > 0.6 && !gerakMinim ? Math.sin(t / 40 + px) * h * 0.012 * (cemas - 0.6) / 0.4 : 0;
        if (pudar < 1) ctx.globalAlpha = pudar;
        gambarSprite(ctx, sp, h * dpr, px - sw / 2 + getar, py - (SPR_H + SPR_ATAS) * k - naik, sw, sh);
        if (pudar < 1) ctx.globalAlpha = 1;
        w.layar = { x: px, y: py - h - naik, kaki: py, h };
        if (cemas > 0 && !panik && h > 12) gambarKhawatir(px + getar, py - h * 0.83 - naik, h * 0.13, t, w);
        if (w.sasaran || w.kenaT || w.hp != null) gambarStatusTempur(w, px, py, h, t);
        if (w === wargaSaya) { gambarKamu(px, py - h - naik, h, t, w); continue; }
        if (panik && (dekat ? hash((w.n || '') + w.k) % 3 === 0 : hash((w.n || '') + w.k) % 11 === 0)) gambarPanik(px + getar, py - h - naik, h, t, w);
        else if (!panik && cemas > 0.35 && hash((w.n || '') + w.k) % 100 < cemas * 22) gambarPanik(px + getar, py - h - naik, h, t, w);
      }
      for (const bl of balon) {
        if (!bl.pin) continue;
        const l = bl.w.layar;
        if (!l) continue;
        const k = 1 + Math.sin(t / 160) * 0.12;
        ctx.strokeStyle = '#FFC93C'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(l.x, l.kaki + l.h * 0.02, l.h * 0.32 * k, l.h * 0.09 * k, 0, 0, Math.PI * 2); ctx.stroke();
      }
      if (lapis.baru || jatah.sisa < SPRITE_PER_FRAME) lapis.baru = false; // frame pembuatan lapisan/sprite tidak dihitung (agar anggaran tidak turun-naik)
      else setelAnggaran(performance.now() - t0Kerumunan);
      gambarCahaya(t);
      aturBalon(t);
      jatah.sisa = Infinity; jatah.batas = Infinity;
      if (opsi.onFrame) opsi.onFrame();
    }

    // Status tempur Lawan Monster: tanda bidik (sasaran jurus berikutnya), kilatan merah saat kena, hati nyawa.
    function gambarStatusTempur(w, px, py, h, t) {
      const kini = performance.now();
      ctx.save();
      if (w.sasaran) {
        const r = h * 0.42, a = t / 400;
        ctx.strokeStyle = 'rgba(255,60,60,.95)'; ctx.lineWidth = Math.max(2, h * 0.045);
        ctx.beginPath(); ctx.ellipse(px, py - h * 0.45, r, r * 1.15, 0, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const s2 = a + i * Math.PI / 2, x1 = px + Math.cos(s2) * r * 0.75, y1 = py - h * 0.45 + Math.sin(s2) * r * 0.86;
          const x2 = px + Math.cos(s2) * r * 1.3, y2 = py - h * 0.45 + Math.sin(s2) * r * 1.5;
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        }
      }
      const sejakKena = w.kenaT ? kini - w.kenaT : Infinity;
      if (sejakKena < 260) { // kilatan merah
        ctx.globalAlpha = 0.55 * (1 - sejakKena / 260); ctx.fillStyle = '#FF2E2E';
        ctx.beginPath(); ctx.ellipse(px, py - h * 0.5, h * 0.32, h * 0.55, 0, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (sejakKena < 900) { // angka -1 melayang
        const u = sejakKena / 900, uk = Math.max(10, Math.round(h * 0.3));
        ctx.globalAlpha = 1 - u; ctx.font = '900 ' + uk + 'px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.lineWidth = 3; ctx.strokeStyle = '#5B0A16'; ctx.fillStyle = '#FF5D5D';
        ctx.strokeText('-1', px + h * 0.25, py - h * 1.15 - u * h * 0.5); ctx.fillText('-1', px + h * 0.25, py - h * 1.15 - u * h * 0.5);
        ctx.globalAlpha = 1;
      }
      // hati nyawa: tampil 2,5 dtk setelah kena, selalu untuk karaktermu
      if (w.hp != null && w.hpMaks && (sejakKena < 2500 || w === wargaSaya)) {
        const uk = Math.max(5, h * 0.11), lebar = w.hpMaks * uk * 1.25, x0 = px - lebar / 2 + uk * 0.6, y0 = py - h * (w === wargaSaya ? 1.62 : 1.18);
        for (let i = 0; i < w.hpMaks; i++) hati(x0 + i * uk * 1.25, y0, uk, i < w.hp);
      }
      ctx.restore();
    }
    function hati(x, y, r, penuh) {
      ctx.beginPath();
      ctx.moveTo(x, y + r * 0.35);
      ctx.bezierCurveTo(x, y - r * 0.2, x - r * 0.9, y - r * 0.2, x - r * 0.9, y + r * 0.25);
      ctx.bezierCurveTo(x - r * 0.9, y + r * 0.7, x, y + r * 0.95, x, y + r * 1.2);
      ctx.bezierCurveTo(x, y + r * 0.95, x + r * 0.9, y + r * 0.7, x + r * 0.9, y + r * 0.25);
      ctx.bezierCurveTo(x + r * 0.9, y - r * 0.2, x, y - r * 0.2, x, y + r * 0.35);
      ctx.fillStyle = penuh ? '#FF3D5A' : 'rgba(60,40,40,.45)'; ctx.fill();
      ctx.lineWidth = Math.max(1, r * 0.18); ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
    }
    // Karakter milik pengunjung: cincin kuning di kaki + label "KAMU" memantul; saat menghindar muncul jejak gerak.
    function gambarKamu(x, y, h, t, w) {
      const lompat = Math.abs(Math.sin(t / 220)) * h * 0.08;
      ctx.save();
      ctx.strokeStyle = '#FFD84D'; ctx.lineWidth = Math.max(2, h * 0.05);
      ctx.beginPath(); ctx.ellipse(x, y + h * 1.0, h * 0.34, h * 0.1, 0, 0, Math.PI * 2); ctx.stroke();
      const ly = y - h * 0.35 - lompat, uk = Math.max(9, Math.round(h * 0.26));
      ctx.font = '900 ' + uk + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      const lb = ctx.measureText('KAMU').width + uk * 0.8;
      ctx.fillStyle = '#5B0A16'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - lb / 2, ly - uk * 1.25, lb, uk * 1.3, uk * 0.4) : ctx.rect(x - lb / 2, ly - uk * 1.25, lb, uk * 1.3); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - uk * 0.3, ly + uk * 0.05); ctx.lineTo(x + uk * 0.3, ly + uk * 0.05); ctx.lineTo(x, ly + uk * 0.4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#FFD84D'; ctx.fillText('KAMU', x, ly - uk * 0.05);
      if (w.hindarT && performance.now() - w.hindarT < 700) {
        const a = 1 - (performance.now() - w.hindarT) / 700;
        ctx.globalAlpha = a; ctx.fillStyle = '#7CFFB2'; ctx.font = '900 ' + uk + 'px system-ui, sans-serif';
        ctx.fillText('MENGHINDAR!', x, ly - uk * 1.5 - (1 - a) * h * 0.4);
      }
      ctx.restore();
    }
    // Wajah khawatir (pertanda retakan tanah): alis naik di tengah + mulut ternganga kecil. (x,y) = pusat kepala, R = jari-jari.
    function gambarKhawatir(x, y, R, t, w) {
      ctx.save();
      ctx.strokeStyle = '#1F1A17'; ctx.lineWidth = Math.max(0.8, R * 0.09); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - R * 0.6, y - R * 0.18); ctx.lineTo(x - R * 0.18, y - R * 0.42);
      ctx.moveTo(x + R * 0.6, y - R * 0.18); ctx.lineTo(x + R * 0.18, y - R * 0.42); ctx.stroke();
      const buka = 0.13 + 0.05 * Math.sin(t / 180 + x);
      ctx.fillStyle = '#5A1E14'; ctx.beginPath(); ctx.ellipse(x, y + R * 0.62, R * 0.2, R * buka * (0.9 + cemas), 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // Warga panik: tanda seru berkedip + tetes keringat di atas kepala.
    // Lencana "!" digambar sekali per ukuran lalu dipakai ulang (mengatur font & teks untuk puluhan warga tiap frame mahal).
    const lencanaCache = new Map();
    function lencanaPanik(s) {
      const k = Math.round(s) + '@' + dpr;
      let c = lencanaCache.get(k);
      if (c) return c;
      const r = s * 0.62, lw = Math.max(1.5, s * 0.16), sisi = Math.ceil((r + lw) * 2 + 2);
      c = document.createElement('canvas'); c.width = c.height = Math.ceil(sisi * dpr);
      const x = c.getContext('2d');
      x.scale(dpr, dpr); x.translate(sisi / 2, sisi / 2);
      x.fillStyle = '#FFE066'; x.strokeStyle = '#D7263D'; x.lineWidth = lw;
      x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fill(); x.stroke();
      x.fillStyle = '#D7263D'; x.font = '900 ' + Math.round(s) + 'px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('!', 0, s * 0.03);
      c.sisi = sisi;
      if (lencanaCache.size > 60) lencanaCache.clear();
      lencanaCache.set(k, c);
      return c;
    }
    function gambarPanik(x, y, h, t, w) {
      const s = Math.max(6, h * 0.22), kedip = Math.sin(t / 90 + x) > -0.3;
      ctx.save();
      if (kedip) { const c = lencanaPanik(s); ctx.drawImage(c, x + h * 0.18 - c.sisi / 2, y - s * 0.75 - c.sisi / 2, c.sisi, c.sisi); }
      const jatuh = ((t / 500 + x * 0.01) % 1);
      ctx.fillStyle = 'rgba(90,180,255,' + (0.9 - jatuh * 0.7) + ')';
      ctx.beginPath(); ctx.ellipse(x - h * 0.2, y + h * 0.05 + jatuh * h * 0.2, s * 0.16, s * 0.24, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // Warga tumbang kena jurus monster: terpental menjauhi monster sambil melambung, mendarat rebah (debu),
    // lalu tergeletak dengan warna pudar + bintang "pusing" berputar di atas kepala (ramah anak, tanpa darah).
    const abuCache = new WeakMap();
    function spriteAbu(sp) {
      let c = abuCache.get(sp);
      if (c) return c;
      const s0 = sp[0];
      c = document.createElement('canvas'); c.width = s0.w; c.height = s0.h;
      const x = c.getContext('2d'); x.drawImage(s0.cv, s0.x, s0.y, s0.w, s0.h, 0, 0, s0.w, s0.h);
      try {
        const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
        for (let i = 0; i < p.length; i += 4) { const l = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11; p[i] = l * 0.55 + p[i] * 0.45; p[i + 1] = l * 0.55 + p[i + 1] * 0.45; p[i + 2] = l * 0.6 + p[i + 2] * 0.4 + 8; }
        x.putImageData(d, 0, 0);
      } catch (e) { /* kanvas tercemar: pakai warna asli */ }
      abuCache.set(sp, c);
      return c;
    }
    function bintang(x, y, r) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
    }
    function gambarTumbang(w, sp, px, py, h, sw, sh, k, t) {
      const u = (performance.now() - w.mati) / 1000;   // detik sejak kena
      const arah = w.matiArah || (w.x < 0.5 ? -1 : 1);
      const terbang = Math.min(1, u / 0.5), e = 1 - Math.pow(1 - terbang, 2);
      const dx = arah * h * 0.55 * e;
      const lompat = Math.sin(Math.PI * terbang) * h * 0.45;
      const putar = arah * Math.PI / 2 * e;
      const cx = px + dx, cy = py - h * 0.5 * (1 - e) - h * 0.14 * e - lompat;
      // bayangan
      ctx.fillStyle = 'rgba(70,45,20,' + (0.12 + 0.12 * e) + ')';
      ctx.beginPath(); ctx.ellipse(cx, py, h * (0.18 + 0.32 * e), h * 0.06, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(putar);
      ctx.globalAlpha = 1 - 0.15 * e;
      if (e >= 1) ctx.drawImage(spriteAbu(sp), -sw / 2, -(SPR_H + SPR_ATAS) * k + h * 0.5, sw, sh);
      else gambarSprite(ctx, sp, h * dpr, -sw / 2, -(SPR_H + SPR_ATAS) * k + h * 0.5, sw, sh);
      ctx.restore();
      // debu saat mendarat
      if (u > 0.45 && u < 1.1) {
        const d = (u - 0.45) / 0.65;
        ctx.fillStyle = 'rgba(230,205,170,' + (0.6 * (1 - d)) + ')';
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(cx + (i - 1.5) * h * 0.22 * (0.6 + d), py - h * 0.05 - d * h * 0.12, h * (0.06 + 0.1 * d), 0, Math.PI * 2); ctx.fill(); }
      }
      // bintang pusing di atas kepala (kepala ada di sisi arah jatuh)
      if (e >= 1) {
        const kx = cx + arah * h * 0.42, ky = py - h * 0.2;
        ctx.fillStyle = '#FFD84D';
        for (let i = 0; i < 3; i++) {
          const a = t / 260 + i * 2.094;
          bintang(kx + Math.cos(a) * h * 0.2, ky + Math.sin(a) * h * 0.07 - h * 0.08, Math.max(2.5, h * 0.075));
        }
      }
      w.layar = null; // tidak bisa diketuk
    }

    // Titik pusat teks "Youth Character Summit 2026" pada gambar latar.
    const kotakJudul = () => ({ x: area.imgX + area.imgW * JUDUL.x, y: area.imgH * JUDUL.y, w: area.imgW * JUDUL.w, h: area.imgH * JUDUL.h });
    const judul = () => { const k = kotakJudul(); return { x: k.x + k.w / 2, y: k.y + k.h * 0.5, r: area.imgH * 0.24, bawah: k.y + k.h * 0.86 }; };
    // Kekuatan pemicu saat ini (0..1): naik cepat lalu meredup halus.
    const pemicu = (t) => { const e = efek[0]; if (!e) return 0; const u = (t - e.t0) / 1800; return u < 0 || u > 1 ? 0 : (u < 0.15 ? u / 0.15 : Math.pow(1 - (u - 0.15) / 0.85, 2)); };

    // Kilap tipis menyapu dari dalam huruf judul (judulnya sendiri ada di lapisan latar).
    function gambarJudul(t) {
      if (gerakMinim || !siapJudul) return;
      const k = kotakJudul();
      const e = efek[0];
      const uE = e ? (t - e.t0) / 1800 : 9;
      const siklus = (t / 1000) % 7;
      let pos = -1;
      if (uE >= 0 && uE < 0.45) pos = uE / 0.45;
      else if (siklus < 1.6) pos = siklus / 1.6;
      if (pos < 0) return;
      const cw = Math.max(1, Math.round(k.w * dpr)), ch = Math.max(1, Math.round(k.h * dpr));
      if (kilap.width !== cw || kilap.height !== ch) { kilap.width = cw; kilap.height = ch; }
      const x = kilap.getContext('2d');
      x.globalCompositeOperation = 'source-over';
      x.clearRect(0, 0, cw, ch);
      x.drawImage(judulImg, 0, 0, cw, ch);
      x.globalCompositeOperation = 'source-in';
      const bx = -cw * 0.4 + pos * cw * 1.8;
      const g = x.createLinearGradient(bx - cw * 0.18, 0, bx + cw * 0.18, ch * 0.4);
      const kuat = uE >= 0 && uE < 0.45 ? 0.75 : 0.38;
      g.addColorStop(0, 'rgba(255,248,220,0)'); g.addColorStop(0.5, `rgba(255,248,220,${kuat})`); g.addColorStop(1, 'rgba(255,248,220,0)');
      x.fillStyle = g; x.fillRect(0, 0, cw, ch);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(kilap, k.x, k.y, k.w, k.h);
      ctx.restore();
    }

    /* ---------- Suasana langit: sinar berputar, judul berpendar, kilau, burung (ringan) ---------- */
    function gambarSinar(ctx, t) {
      const j = judul(), d = t / 1000, p = pemicu(t);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, area.imgH * 0.8); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      // Sinar halus dari BELAKANG judul (judul digambar ulang di atasnya), makin terang saat dipicu.
      const panjang = area.imgH * 1.05;
      for (let i = 0; i < 10; i++) {
        const a = d * 0.035 + i * Math.PI / 5;
        for (const [lebar, alfa] of [[0.13, 0.045], [0.06, 0.07]]) {
          const g = ctx.createRadialGradient(j.x, j.y, j.r * 0.2, j.x, j.y, panjang);
          g.addColorStop(0, `rgba(255,244,205,${alfa * (1 + p * 2.2)})`); g.addColorStop(0.55, `rgba(255,244,205,${alfa * 0.35 * (1 + p * 2)})`); g.addColorStop(1, 'rgba(255,244,205,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.moveTo(j.x, j.y); ctx.arc(j.x, j.y, panjang, a - lebar, a + lebar); ctx.closePath(); ctx.fill();
        }
      }
      const denyut = 0.14 + 0.05 * Math.sin(d * 1.3) + p * 0.45;
      const gl = ctx.createRadialGradient(j.x, j.y, 0, j.x, j.y, j.r * (1.5 + p * 0.6));
      gl.addColorStop(0, `rgba(255,238,180,${denyut})`); gl.addColorStop(0.6, `rgba(255,238,180,${denyut * 0.3})`); gl.addColorStop(1, 'rgba(255,238,180,0)');
      ctx.fillStyle = gl; ctx.fillRect(j.x - j.r * 2.2, j.y - j.r * 2.2, j.r * 4.4, j.r * 4.4);
      ctx.restore();
    }
    // Kilau & burung tetap digambar tiap frame (kecil, murah) agar geraknya halus.
    function gambarSuasana(t) {
      if (gerakMinim) return;
      const d = t / 1000;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, area.imgH * 0.8); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      for (const k of kilau) {
        const a = Math.max(0, Math.sin(d * k.k + k.f));
        if (a < 0.05) continue;
        const x = k.x * W, y = k.y * area.imgH * 0.62, r = (2 + 4 * a) * k.s * (W / 1200 + 0.4);
        ctx.fillStyle = `rgba(255,250,220,${0.5 * a})`;
        ctx.beginPath(); ctx.moveTo(x, y - r * 2); ctx.lineTo(x + r * 0.4, y - r * 0.4); ctx.lineTo(x + r * 2, y); ctx.lineTo(x + r * 0.4, y + r * 0.4);
        ctx.lineTo(x, y + r * 2); ctx.lineTo(x - r * 0.4, y + r * 0.4); ctx.lineTo(x - r * 2, y); ctx.lineTo(x - r * 0.4, y - r * 0.4); ctx.closePath(); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = Math.max(1.5, W / 700); ctx.lineCap = 'round';
      for (const bd of burung) {
        const x = ((d * bd.v + bd.off) % 1.2 - 0.1) * W, y = bd.y * area.imgH + Math.sin(d + bd.off * 9) * 6;
        const s = W / 110, kepak = Math.sin(d * 9 + bd.off * 20) * 0.5;
        ctx.beginPath(); ctx.moveTo(x - s, y - s * (0.3 + kepak)); ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.1, x, y); ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.1, x + s, y - s * (0.3 + kepak)); ctx.stroke();
      }
      ctx.restore();
    }

    /* ---------- Pemicu: cahaya meluncur dari teks judul ke warga yang dicari / diklik ---------- */
    function gambarCahaya(t) {
      for (let i = efek.length - 1; i >= 0; i--) {
        const e = efek[i], u = (t - e.t0) / 1800;
        if (u > 1) { efek.splice(i, 1); continue; }
        const l = e.w.layar;
        if (!l) continue;
        const j0 = judul(), j = { x: j0.x, y: j0.bawah }, tx = l.x, ty = l.y + l.h * 0.15;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        // 1) judul menyala dari dalam: lihat pemicu() di gambarSuasana & kilap di gambarJudul
        // 2) berkas cahaya melengkung dari judul ke kepala warga
        const p = Math.min(1, Math.max(0, (u - 0.18) / 0.5));
        const halus = (q) => q * q * (3 - 2 * q);
        if (p > 0 && u < 0.95) {
          const cx = (j.x + tx) / 2 + (tx > j.x ? -1 : 1) * W * 0.06, cy = Math.min(j.y, ty) + (ty - j.y) * 0.25;
          const titik = (q) => ({ x: (1 - q) * (1 - q) * j.x + 2 * (1 - q) * q * cx + q * q * tx, y: (1 - q) * (1 - q) * j.y + 2 * (1 - q) * q * cy + q * q * ty });
          const pudar = (u > 0.7 ? 1 - (u - 0.7) / 0.25 : 1) * Math.min(1, (u - 0.18) / 0.1);
          ctx.lineCap = 'round';
          for (const [lebar, warna] of [[16, `rgba(255,214,120,${0.1 * pudar})`], [7, `rgba(255,236,170,${0.28 * pudar})`], [2, `rgba(255,252,235,${0.7 * pudar})`]]) {
            ctx.strokeStyle = warna; ctx.lineWidth = lebar * (W / 1200 + 0.5);
            ctx.beginPath();
            const ph = halus(p), awal = Math.max(0, ph - 0.4);
            for (let q = awal; q <= ph + 0.001; q += 0.015) { const pt = titik(q); if (q === awal) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); }
            ctx.stroke();
          }
          const ujung = titik(halus(p));
          const gu = ctx.createRadialGradient(ujung.x, ujung.y, 0, ujung.x, ujung.y, 18);
          gu.addColorStop(0, `rgba(255,252,235,${0.8 * pudar})`); gu.addColorStop(1, 'rgba(255,220,120,0)');
          ctx.fillStyle = gu; ctx.beginPath(); ctx.arc(ujung.x, ujung.y, 18, 0, Math.PI * 2); ctx.fill();
        }
        // 3) ledakan cahaya kecil di sekitar warga
        if (u > 0.6) {
          const v = (u - 0.6) / 0.4;
          ctx.strokeStyle = `rgba(255,214,107,${0.55 * (1 - v)})`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(tx, ty, l.h * (0.3 + v * 1.1), 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = `rgba(255,250,215,${0.7 * (1 - v)})`;
          for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 + e.t0; const rr = l.h * (0.35 + v * 1.3); ctx.beginPath(); ctx.arc(tx + Math.cos(a) * rr, ty + Math.sin(a) * rr * 0.8, 2.5 * (1 - v) + 1, 0, Math.PI * 2); ctx.fill(); }
        }
        ctx.restore();
      }
    }
    // Gelembung mengambang pelan; diketuk = memantul, bercahaya, dan menampilkan nilainya.
    const posGel = (g, t) => {
      const d = t / 1000, ih = area.imgH;
      const bob = gerakMinim ? 0 : Math.sin(d * 0.9 + g.fase) * ih * 0.012;
      const geser = gerakMinim ? 0 : Math.cos(d * 0.6 + g.fase) * W * 0.004;
      const u = (t - g.pop) / 700;
      const pantul = u >= 0 && u < 1 ? Math.sin(u * Math.PI) * 0.22 * (1 - u) + Math.sin(u * Math.PI * 3) * 0.05 * (1 - u) : 0;
      const k = 1 + pantul + g.hover * 0.06 + (gerakMinim ? 0 : Math.sin(d * 1.3 + g.fase) * 0.015);
      return { x: area.imgX + g.x * area.imgW + geser, y: g.y * ih + bob, r: g.r * area.imgW * k };
    };
    function gambarGelembung(t) {
      if (!siapGel) return;
      const sel = gelImg.width / GELEMBUNG.length;
      for (const g of gelState) {
        const p = posGel(g, t);
        const u = (t - g.pop) / 900;
        if (u >= 0 && u < 1) {
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          const gl = ctx.createRadialGradient(p.x, p.y, p.r * 0.6, p.x, p.y, p.r * (1.4 + u));
          gl.addColorStop(0, `rgba(255,245,200,${0.55 * (1 - u)})`); gl.addColorStop(1, 'rgba(255,245,200,0)');
          ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.4 + u), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - u)})`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + u * 0.9), 0, Math.PI * 2); ctx.stroke();
          for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4 + g.i; const rr = p.r * (1.05 + u * 1.1); ctx.fillStyle = `rgba(255,250,220,${1 - u})`; ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr, 2.2 * (1 - u) + 0.8, 0, Math.PI * 2); ctx.fill(); }
          ctx.restore();
        }
        ctx.drawImage(gelImg, g.i * sel, 0, sel, gelImg.height, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      }
      if (gelLabel && t < gelLabel.sampai) {
        const g = gelLabel.g, p = posGel(g, t), a = Math.min(1, (gelLabel.sampai - t) / 300, (t - g.pop) / 200);
        const fs = Math.max(12, Math.min(18, W / 70));
        ctx.save(); ctx.globalAlpha = Math.max(0, a);
        ctx.font = `800 ${fs}px "Plus Jakarta Sans", sans-serif`;
        const w1 = ctx.measureText(g.k).width; ctx.font = `600 ${fs * 0.8}px "Plus Jakarta Sans", sans-serif`;
        const w2 = ctx.measureText(g.t).width, bw = Math.max(w1, w2) + fs * 1.4, bh = fs * 2.7;
        let bx = p.x - bw / 2; bx = Math.max(6, Math.min(W - bw - 6, bx));
        const by = p.y + p.r + 8;
        ctx.fillStyle = 'rgba(8,44,51,.88)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, fs * 0.6); else ctx.rect(bx, by, bw, bh); ctx.fill();
        ctx.textAlign = 'center'; ctx.fillStyle = '#FFC93C'; ctx.font = `800 ${fs}px "Plus Jakarta Sans", sans-serif`; ctx.fillText(g.k, bx + bw / 2, by + fs * 1.15);
        ctx.fillStyle = '#fff'; ctx.font = `600 ${fs * 0.8}px "Plus Jakarta Sans", sans-serif`; ctx.fillText(g.t, bx + bw / 2, by + fs * 2.15);
        ctx.restore();
      }
    }
    function gelembungDi(x, y) {
      const t = performance.now();
      return gelState.find((g) => { const p = posGel(g, t); return Math.hypot(x - p.x, y - p.y) <= p.r * 1.1; });
    }
    function sentuhGelembung(g) {
      const t = performance.now();
      g.pop = t;
      gelLabel = { g, sampai: t + 2600 };
      mulai();
      if (opsi.onGelembung) opsi.onGelembung(g.k);
    }

    function cahaya(w) { efek.length = 0; efek.push({ w, t0: performance.now() }); mulai(); }

    /* ---------- Balon kata: banyak sekaligus, tidak pernah saling menutupi ---------- */
    const maksBalon = () => (W >= 1000 ? 6 : W >= 700 ? 4 : 2);
    function buatBalon(w, pin, label) {
      const el = document.createElement('div');
      el.className = 'fest-b' + (pin ? ' is-pin' : '');
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML = `<span class="fest-b__ava"></span><span class="fest-b__isi"><strong>${esc(w.n)}</strong><em>${esc(w.k)}</em>${w.p ? `<small>${esc(w.p)}</small>` : ''}</span>${label ? `<span class="fest-b__tag">${esc(label)}</span>` : ''}`;
      api.gambarAvatar(el.querySelector('.fest-b__ava'), w);
      // Klik balon harapan = memicu cahaya dari judul ke orangnya.
      el.addEventListener('click', () => { if (!pin) api.sorot(w, 8000, ''); });
      wadah.append(el);
      const bl = { w, el, pin, sampai: performance.now() + (pin ? 9000 : 4200 + Math.random() * 1500), lebar: el.offsetWidth, tinggi: el.offsetHeight };
      requestAnimationFrame(() => el.classList.add('is-on'));
      return bl;
    }
    function hapusBalon(bl) {
      bl.el.classList.remove('is-on');
      setTimeout(() => bl.el.remove(), 300);
      if (bl.w.diam && bl.pin) bl.w.diam = false;
    }
    function kotak(bl) {
      const l = bl.w.layar;
      if (!l) return null;
      const x = Math.max(bl.lebar / 2 + 6, Math.min(W - bl.lebar / 2 - 6, l.x));
      const yb = Math.max(bl.tinggi + 8, l.y - 10);
      return { x, yb, kiri: x - bl.lebar / 2 - 4, kanan: x + bl.lebar / 2 + 4, atas: yb - bl.tinggi - 14, bawah: yb + 2, ekor: l.x - x };
    }
    const tabrak = (a, c) => a && c && a.kiri < c.kanan && a.kanan > c.kiri && a.atas < c.bawah && a.bawah > c.atas;
    let tCoba = 0;
    function aturBalon(t) {
      // posisikan; bila dua balon bertabrakan, yang bukan "pin" & paling lama tampil disembunyikan
      for (let i = balon.length - 1; i >= 0; i--) {
        const bl = balon[i];
        if (t > bl.sampai) { hapusBalon(bl); balon.splice(i, 1); continue; }
        bl.k = kotak(bl);
      }
      for (let i = 0; i < balon.length; i++) for (let j = i + 1; j < balon.length; j++) {
        if (!tabrak(balon[i].k, balon[j].k)) continue;
        const korban = balon[i].pin ? balon[j] : balon[j].pin ? balon[i] : (balon[i].sampai < balon[j].sampai ? balon[i] : balon[j]);
        if (korban.pin) continue;
        korban.sampai = 0;
      }
      for (const bl of balon) {
        if (!bl.k || bl.sampai === 0) { if (bl.sampai === 0) bl.el.classList.remove('is-on'); continue; }
        // Tulis gaya hanya bila berubah (dibulatkan ke 0,5 px): menulis tiap frame memaksa hitung ulang gaya balon.
        const tr = `translate(${Math.round((bl.k.x - bl.lebar / 2) * 2) / 2}px, ${Math.round((bl.k.yb - bl.tinggi) * 2) / 2}px)`;
        if (bl.tr !== tr) { bl.tr = tr; bl.el.style.transform = tr; }
        const ekor = Math.round(bl.lebar / 2 + bl.k.ekor) + 'px';
        if (bl.ekor !== ekor) { bl.ekor = ekor; bl.el.style.setProperty('--ekor', ekor); }
      }
      if (!balonAktif || t - tCoba < 700 || balon.length >= maksBalon() || !warga.length) return;
      tCoba = t;
      // pilih warga baru yang balonnya muat tanpa menutupi balon lain
      for (let coba = 0; coba < 6; coba++) {
        const w = warga[Math.floor(Math.random() * warga.length)];
        if (!w.layar || balon.some((b) => b.w === w)) continue;
        const bl = buatBalon(w, false);
        const k = kotak(bl);
        if (!k || balon.some((b) => tabrak(k, b.k))) { bl.el.remove(); continue; }
        bl.k = k;
        balon.push(bl);
        break;
      }
    }

    /* ---------- Retakan tanah plaza 1 jam sebelum Raja Batu muncul (dipakai /game/ via monster.js & beranda via setRetak) ---------- */
    let retakCache = null;
    function polaRetak(seed) {
      let a = 0; for (const c of String(seed)) a = (a * 31 + c.charCodeAt(0)) >>> 0; a = a || 7;
      const r = () => ((a = (a * 1103515245 + 12345) >>> 0) / 4294967296);
      const cabang = [];
      const tumbuh = (x, y, sud, pjg, tebal, lapis) => {
        const titik = [[x, y]]; let s = sud;
        const n = 6 + Math.floor(r() * 5);
        for (let i = 0; i < n; i++) { s += (r() - 0.5) * 0.9; x += Math.cos(s) * pjg / n; y += Math.sin(s) * pjg / n; titik.push([x, y]); if (lapis < 2 && r() < 0.28) tumbuh(x, y, s + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), pjg * (0.35 + r() * 0.3), tebal * 0.6, lapis + 1); }
        cabang.push({titik, tebal, lapis, mulai: lapis * 0.18 + r() * 0.1});
      };
      const N = 9;
      for (let i = 0; i < N; i++) tumbuh(0, 0, (i / N) * Math.PI * 2 + r() * 0.5, 0.75 + r() * 0.55, 1, 0);
      return cabang;
    }
    // k 0..1 = seberapa jauh retakan menjalar (0 = baru mulai, 1 = sesaat sebelum muncul). Koordinat retakan: satuan relatif → px lantai.
    function gambarRetak(c, t, k, kuat = 1, seed = 'ycs') {
      if (k <= 0 || !W || !H) return;
      if (!retakCache || retakCache.id !== seed) retakCache = {id: seed, cabang: polaRetak(seed)};
      const l = {y0: area.y0, y1: area.y1};
      const cx = W * 0.5, cy = l.y0 + (l.y1 - l.y0) * 0.6, R = Math.min(W * 0.62, (l.y1 - l.y0) * 1.35);
      const denyut = 0.65 + 0.35 * Math.sin(t / (380 - 220 * k));
      c.save();
      c.translate(cx, cy); c.scale(1, 0.42);
      // tanah menghitam di pusat
      const gd = c.createRadialGradient(0, 0, 0, 0, 0, R * (0.25 + 0.5 * k));
      gd.addColorStop(0, `rgba(25,10,6,${0.55 * k * kuat})`); gd.addColorStop(1, 'rgba(25,10,6,0)');
      c.fillStyle = gd; c.beginPath(); c.arc(0, 0, R * (0.25 + 0.5 * k), 0, 6.283); c.fill();
      const jalur = (cb, u) => {
        const n = cb.titik.length - 1, m = Math.max(0, Math.min(1, u)) * n, j = Math.floor(m);
        c.beginPath(); c.moveTo(cb.titik[0][0] * R, cb.titik[0][1] * R);
        for (let i = 1; i <= j; i++) c.lineTo(cb.titik[i][0] * R, cb.titik[i][1] * R);
        if (j < n) { const f = m - j, a = cb.titik[j], b = cb.titik[j + 1]; c.lineTo((a[0] + (b[0] - a[0]) * f) * R, (a[1] + (b[1] - a[1]) * f) * R); }
      };
      c.lineCap = 'round'; c.lineJoin = 'round';
      for (const cb of retakCache.cabang) {
        const u = (k - cb.mulai) / (1 - cb.mulai); if (u <= 0) continue;
        jalur(cb, u); c.strokeStyle = `rgba(20,8,4,${0.9 * kuat})`; c.lineWidth = (3 + 10 * cb.tebal) * (0.55 + 0.45 * k); c.stroke();
      }
      c.globalCompositeOperation = 'lighter';
      for (const cb of retakCache.cabang) {
        const u = (k - cb.mulai) / (1 - cb.mulai); if (u <= 0) continue;
        jalur(cb, u);
        c.strokeStyle = `rgba(255,${90 + 70 * denyut},30,${(0.25 + 0.65 * k) * denyut * kuat})`; c.lineWidth = (1.5 + 4.5 * cb.tebal) * (0.55 + 0.45 * k); c.stroke();
      }
      // pusat bercahaya magma
      const gm = c.createRadialGradient(0, 0, 0, 0, 0, R * 0.22 * (0.4 + k));
      gm.addColorStop(0, `rgba(255,170,60,${0.7 * k * denyut * kuat})`); gm.addColorStop(1, 'rgba(255,60,20,0)');
      c.fillStyle = gm; c.beginPath(); c.arc(0, 0, R * 0.22 * (0.4 + k), 0, 6.283); c.fill();
      c.restore();
      // asap & bara naik dari retakan saat sudah dekat
      if (k > 0.55 && !gerakMinim) {
        c.save(); c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 10; i++) {
          const f = ((t / (1800 + i * 90)) + i * 0.37) % 1, x = cx + Math.sin(i * 7.3) * R * 0.5 * (0.3 + 0.7 * ((i * 0.13) % 1)), y = cy - f * H * 0.25;
          c.globalAlpha = (1 - f) * (k - 0.55) * 1.6 * kuat; c.fillStyle = 'rgb(255,140,50)'; c.beginPath(); c.arc(x, y, 1.5 + 2 * (1 - f), 0, 6.283); c.fill();
        }
        c.restore();
      }
    }
    // Beranda (MRKT-138): jadwal {id, mulai (ms), selisih (jam server - jam HP)} → retakan menjalar sendiri dalam 1 jam terakhir.
    let retakJadwal = null;
    function hookRetak(c, t) {
      const j = retakJadwal; if (!j) return;
      const sisa = j.mulai - (Date.now() + (j.selisih || 0));
      const k = sisa > 0 && sisa < 3600000 ? 1 - sisa / 3600000 : 0;
      cemas = k > 0 ? 0.25 + 0.75 * k : 0;
      if (k > 0) gambarRetak(c, t, k, 1, j.id || 'ycs');
    }

    let tPopAuto = performance.now() + 4000;
    // Redup (MRKT-116): plaza terkunci tampil buram (CSS blur) — tiap frame baru memaksa browser mengaburkan ulang
    // seluruh panggung. Selama terkunci cukup ±8 fps; gerakannya tetap terasa di balik buram.
    let redup = !!opsi.redup;
    function putar(t) {
      if (!gerakMinim && t > tPopAuto) { tPopAuto = t + 9000 + Math.random() * 5000; const g = gelState[Math.floor(Math.random() * gelState.length)]; g.pop = t; }
      raf = 0;
      if (!terlihat || document.hidden) { tLalu = 0; return; }
      if (t - tAkhir > (redup ? 120 : 30)) { tAkhir = t; gambar(t); }
      if (!raf) raf = requestAnimationFrame(putar); // mulai() di tengah frame sudah menjadwalkan: jangan buat rantai kedua
    }
    const mulai = () => { if (!raf) raf = requestAnimationFrame(putar); };

    canvas.addEventListener('pointermove', (ev) => {
      const r = canvas.getBoundingClientRect();
      const g = gelembungDi(ev.clientX - r.left, ev.clientY - r.top);
      gelState.forEach((x) => { x.hover = x === g ? 1 : 0; });
      canvas.style.cursor = g ? 'pointer' : '';
    });
    canvas.addEventListener('click', (ev) => {
      const r = canvas.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
      const g = gelembungDi(x, y);
      if (g) { sentuhGelembung(g); return; }
      if (!balonAktif) return;
      const pilih = wargaDi(x, y);
      if (pilih) api.sorot(pilih, 8000, '');
    });
    // Warga di titik (x, y) layar; longgar > 0 memperlebar area sentuh (dipakai Lawan Monster).
    function wargaDi(x, y, longgar = 0) {
      let pilih = null, terbaik = Infinity;
      for (const w of warga) {
        const l = w.layar;
        if (!l || Math.abs(x - l.x) > l.h * 0.35 + longgar || y < l.y - 6 - longgar || y > l.kaki + 6 + longgar) continue;
        const dd = Math.abs(x - l.x) + Math.abs(y - (l.y + l.kaki) / 2) * 0.3 - l.kaki * 0.001;
        if (dd < terbaik) { terbaik = dd; pilih = w; }
      }
      return pilih;
    }
    new ResizeObserver(ukur).observe(canvas);
    RESOLUSI.dengar(ukur);
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { terlihat = e.isIntersecting; if (terlihat) mulai(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) mulai(); });

    const api = {
      // list: [{n: nama tampil, k: kata, p: provinsi}], terbaru lebih dulu. Maksimal 2.000 warga.
      // Plaza bergilir (server mengirim maks 2.000 dari puluhan ribu warga): warga baru datang lewat gerbang,
      // warga yang tidak lagi dikirim pulang lewat gerbang lalu hilang. Kapasitas gambar menyesuaikan HP.
      setWarga(list) {
        // kunci = nama|kata|urutan kembar (di puluhan ribu warga banyak nama+kata sama; tetap orang berbeda)
        const kunciDari = (l, f) => { const hit = new Map(); return l.map((e) => { const k = e.n + '|' + e.k; const c = hit.get(k) || 0; hit.set(k, c + 1); return f(e, k + '|' + c); }); };
        const lama = new Map();
        kunciDari(warga.filter((w) => !w.pergi), (w, k) => lama.set(w.kunci || k, w));
        const awal = !warga.length;
        let gerbang = 0;
        const dipakai = new Set();
        const hasil = kunciDari(list.slice(0, MAKS_GAMBAR), (e, k) => {
          const ada = lama.get(k);
          if (ada && !dipakai.has(ada)) { dipakai.add(ada); ada.pergi = 0; ada.kunci = k; return ada; }
          const w = siapkanWarga(e, dipakai.size, !awal && !gerakMinim && gerbang++ < 60);
          w.kunci = k; dipakai.add(w);
          return w;
        });
        const t = performance.now();
        warga.forEach((w) => {
          if (dipakai.has(w)) return;
          if (w.tetap || w === wargaSaya) { hasil.push(w); return; }
          if (awal || gerakMinim || w.mati) return;
          if (!w.pergi) { w.pergi = t; w.tx = 0.44 + w.r() * 0.12; w.ty = 0; w.jeda = w.r() * 6; w.diam = false; }
          hasil.push(w);
        });
        warga = hasil;
        mulai();
      },
      // Pastikan warga tertentu ada di plaza (hasil cari / sasaran Raja Batu yang sedang tidak tampil).
      pastikan(e) {
        const ada = warga.find((w) => w.n === e.n && w.k === e.k);
        if (ada) { ada.pergi = 0; ada.tetap = true; return ada; }
        const w = siapkanWarga(e, warga.length, false);
        w.tetap = true;
        warga.push(w);
        mulai();
        return w;
      },
      // Warga baru masuk dari gerbang lalu berjalan ke tengah plaza.
      tambah(e) {
        const ada = warga.find((w) => w.n === e.n && w.k === e.k);
        if (ada) return ada;
        const w = siapkanWarga(e, warga.length, true);
        warga.unshift(w);
        mulai();
        return w;
      },
      get jumlah() { return warga.length; },
      get tampil() { return warga; },
      cari(q) {
        const norm = (s) => (s || '').toLocaleLowerCase('id').normalize('NFD').replace(/[̀-ͯ]/g, '');
        const nq = norm(q.trim());
        return nq ? warga.filter((w) => norm(w.n).includes(nq)) : [];
      },
      // Sorot: warga berhenti sejenak, ditandai lingkaran, balonnya disematkan (menang atas balon lain).
      sorot(w, ms = 9000, label = '') {
        balon.filter((b) => b.pin).forEach((b) => { b.sampai = 0; });
        const bl = buatBalon(w, true, label);
        bl.sampai = performance.now() + ms;
        w.diam = true;
        balon.push(bl);
        cahaya(w);
        mulai();
      },
      cahaya,
      setRedup(on) { redup = !!on; mulai(); },
      setBalon(on) { balonAktif = on; if (!on) balon.forEach((b) => { b.sampai = 0; }); },
      posisi(w) { return w && w.layar ? { x: w.layar.x, y: w.layar.y, h: w.layar.h, W, H } : null; },
      wargaDi,
      // Lawan Monster: zona = {x, atas, kaki, lebar} (px layar) atau null. Gerak minim → warga langsung dipindah.
      get zona() { return zona; },
      // Lawan Monster: warga panik selama monster di plaza; tumbangkan/bangkitkan warga (w.mati = waktu tumbang).
      setPanik(on) { panik = !!on; mulai(); },
      // Lapisan lantai di bawah warga (fn(ctx, t)) & tingkat khawatir warga 0..1 (retakan tanah sebelum monster muncul).
      setLantaiHook(fn) { lantaiHook = typeof fn === 'function' ? fn : null; mulai(); },
      setCemas(v) { cemas = Math.max(0, Math.min(1, Number(v) || 0)); },
      // Retakan tanah: gambarRetak(ctx, t, k 0..1, kuat 0..1, seed) dipakai monster.js; setRetak(jadwal|null) untuk beranda.
      gambarRetak,
      setRetak(j) {
        const ada = j && Number.isFinite(j.mulai);
        retakJadwal = ada ? j : null;
        if (ada) { if (lantaiHook !== hookRetak) { lantaiHook = hookRetak; mulai(); } } else if (lantaiHook === hookRetak) { lantaiHook = null; cemas = 0; }
      },
      tumbang(w, arah) { if (w && !w.mati) { w.mati = performance.now(); w.matiArah = arah || 0; w.diam = false; mulai(); } },
      bangkitSemua() { warga.forEach((w) => { w.mati = 0; }); mulai(); },
      // Karakter milik pengunjung (dari data festival {n, k}); null = sembunyikan penanda.
      tandaiSaya(e) {
        wargaSaya = e ? warga.find((w) => w.n === e.n && w.k === e.k) || null : null;
        mulai();
        return wargaSaya;
      },
      get saya() { return wargaSaya; },
      // Cari warga dari nama tampil + kata (kunci tampilan publik yang sama dengan server).
      cariNK(n, k) { return warga.find((w) => w.n === n && w.k === k) || null; },
      // Lawan Monster: tandai sasaran jurus berikutnya (array warga) / catat pukulan & sisa nyawa.
      setSasaran(daftar) { warga.forEach((w) => { w.sasaran = false; }); (daftar || []).forEach((w) => { if (w) w.sasaran = true; }); mulai(); },
      kena(w, hp, hpMaks) { if (!w) return; w.kenaT = performance.now(); w.hp = hp; w.hpMaks = hpMaks; mulai(); },
      setNyawa(w, hp, hpMaks) { if (w) { w.hp = hp; w.hpMaks = hpMaks; } },
      bersihTempur() { warga.forEach((w) => { w.sasaran = false; w.kenaT = 0; w.hp = null; }); mulai(); },
      // Menghindar: karakter melompat & melesat menjauh dari monster (efek lokal; keamanan diputuskan server).
      menghindar(w) {
        if (!w || w.mati) return;
        w.hindarT = performance.now();
        if (zona) keluarZona(w); else { w.tx = Math.min(0.97, Math.max(0.03, w.x + (w.x < 0.5 ? -0.15 : 0.15))); w.ty = w.y; w.kabur = true; }
        w.diam = false; w.jeda = 0;
        mulai();
      },
      setZona(z) {
        zona = z && z.lebar > 0 ? z : null;
        if (!zona) { warga.forEach((w) => { w.kabur = false; }); return; }
        if (gerakMinim) warga.forEach((w) => { if (diZona(w.x, w.y)) { keluarZona(w); w.x = w.tx; w.kabur = false; } });
        mulai();
      },
      // Batas lantai plaza (px layar) untuk menaruh objek lain di atas panggung, mis. monster.
      lantai() { return { y0: area.y0, y1: area.y1, W, H }; },
      ciri,
      gambarAvatar(el, e) {
        // Avatar balon muncul tiap ±0,7 dtk: gambar vektornya sekali per ciri, balon berikutnya cukup menyalin.
        const ci = ciri(e), kunci = kunciCiri(ci);
        let asal = cacheAvatar.get(kunci);
        if (!asal) {
          asal = document.createElement('canvas');
          asal.width = asal.height = 96;
          const xa = asal.getContext('2d');
          xa.translate(48, 150);
          gambarOrang(xa, 150, ci);
          if (cacheAvatar.size > 120) cacheAvatar.clear();
          cacheAvatar.set(kunci, asal);
        }
        const c = document.createElement('canvas');
        c.width = c.height = 96;
        c.getContext('2d').drawImage(asal, 0, 0);
        el.textContent = '';
        el.append(c);
      },
      kanvas: canvas,
      // Gambar panggung utuh (lapisan latar + warga) untuk kartu unduhan; kanvas warga saja kini transparan.
      potret() {
        const c = document.createElement('canvas');
        c.width = canvas.width; c.height = canvas.height;
        const x = c.getContext('2d');
        x.drawImage(latarCache, 0, 0, c.width, c.height);
        x.drawImage(canvas, 0, 0);
        return c;
      },
    };
    canvas.ycsFestival = api; // untuk diagnosa & uji (mis. cek warga tidak menimpa monster)
    ukur();
    mulai();
    return api;
  }
  // Gambar karakter adat utuh (untuk pilihan karakter di form).
  YCSFestival.MODEL = MODEL.map((m) => ({ id: m.id, nama: m.nama }));
  YCSFestival.modelProvinsi = (prov) => MODEL_PROVINSI[prov] || 0;
  // Untuk kartu unduhan (assets/js/kartu.js): ciri warga yang sama dengan di plaza + penggambar karakternya.
  YCSFestival.ciri = ciri;
  YCSFestival.gambarOrang = gambarOrang;
  YCSFestival.gambarModel = (el, id, kulit = '#E0AC7E') => {
    const c = document.createElement('canvas');
    c.width = 96; c.height = 128;
    const x = c.getContext('2d');
    x.translate(48, 122);
    gambarOrang(x, 100, { model: id, kulit, lambai: false });
    el.textContent = '';
    el.append(c);
  };
  window.YCSFestival = YCSFestival;
})();
