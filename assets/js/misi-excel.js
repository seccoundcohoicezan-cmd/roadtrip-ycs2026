// Impor/ekspor Misi Pejuang lewat Excel (.xlsx) atau CSV (MRKT-120). Memakai penulis/pembaca .xlsx dari jadwal-excel.js.
// Kolom: Judul | Keterangan | Jenis | Link. Jenis boleh kode (link, latihan, ingat, gabung, bagi) atau label Indonesia;
// misi sosial (follow, komen, like, subscribe, share, …) = jenis "link": selesai saat pemain membuka link-nya.
(function (root) {
  'use strict';
  const JX = typeof module === 'object' && module.exports ? require('./jadwal-excel.js') : root.YCS_JADWAL_EXCEL;
  const KOLOM = ['Judul', 'Keterangan', 'Jenis', 'Link'];
  const MAKS = 50;
  const JENIS = [
    ['link', 'Buka link', 'Follow, komen, like, subscribe, share, kunjungi halaman. Selesai saat pemain membuka link-nya. Link wajib (https:// atau /).'],
    ['latihan', 'Selesaikan latihan', 'Selesai otomatis setelah pemain menamatkan 1 latihan Raja Batu. Link dikosongkan.'],
    ['ingat', 'Pasang pengingat', 'Selesai otomatis saat pemain memasang pengingat bos / live. Link dikosongkan.'],
    ['gabung', 'Gabung festival', 'Selesai otomatis bila pemain sudah gabung Festival Satu Kata. Link opsional (bawaan /#satu-kata).'],
    ['bagi', 'Bagikan/tantang teman', 'Selesai saat pemain membagikan skor latihan / tantang teman. Link dikosongkan.'],
  ];
  const bersih = (v) => String(v == null ? '' : (v && typeof v === 'object' && 'seri' in v ? v.seri : v)).replace(/\s+/g, ' ').trim();
  const norm = (v) => bersih(v).toLowerCase();

  // Label/kata kunci → kode jenis. Kosong = link (paling umum untuk misi sosial).
  function jenisDari(v) {
    const s = norm(v);
    if (!s) return 'link';
    for (const [kode, label] of JENIS) if (s === kode || s === label.toLowerCase()) return kode;
    if (/latih/.test(s)) return 'latihan';
    if (/ingat|reminder|pengingat/.test(s)) return 'ingat';
    if (/gabung|festival|satu kata/.test(s)) return 'gabung';
    if (/tantang|bagikan skor/.test(s)) return 'bagi';
    if (/link|follow|ikuti|komen|comment|like|suka|subscribe|langganan|share|bagikan|kunjungi|tonton|buka/.test(s)) return 'link';
    return '';
  }
  const kolomDari = (h) => {
    const s = norm(h);
    if (/^(judul|nama misi|misi|title)/.test(s)) return 'judul';
    if (/^(keterangan|deskripsi|sub|catatan)/.test(s)) return 'sub';
    if (/^(jenis|tipe|type)/.test(s)) return 'jenis';
    if (/^(link|url|tautan)/.test(s)) return 'link';
    return '';
  };

  // rows (array baris dari bacaXlsx/CSV) → {misi: [{judul, sub, jenis, link}], salah: [{no, judul, alasan}]}
  function misiDariTabel(rows) {
    const misi = [], salah = [];
    if (!rows || !rows.length) return { misi, salah: [{ no: 1, judul: '', alasan: 'File kosong.' }] };
    let peta = rows[0].map(kolomDari), mulai = 1;
    if (!peta.includes('judul')) { peta = ['judul', 'sub', 'jenis', 'link']; mulai = 0; } // tanpa baris judul kolom
    for (let i = mulai; i < rows.length; i++) {
      const r = rows[i] || [], x = { judul: '', sub: '', jenis: '', link: '' };
      peta.forEach((k, j) => { if (k) x[k] = bersih(r[j]); });
      if (!x.judul && !x.sub && !x.link) continue; // baris kosong
      const no = i + 1;
      if (!x.judul) { salah.push({ no, judul: '', alasan: 'Judul kosong.' }); continue; }
      const jenis = jenisDari(x.jenis);
      if (!jenis) { salah.push({ no, judul: x.judul, alasan: `Jenis "${x.jenis}" tidak dikenal. Pakai: ${JENIS.map((j) => j[0]).join(', ')}.` }); continue; }
      let link = x.link;
      if (jenis === 'link' && !/^(https:\/\/\S+|\/\S*)$/i.test(link)) { salah.push({ no, judul: x.judul, alasan: 'Jenis link wajib diisi link yang diawali https:// atau /.' }); continue; }
      if (jenis === 'gabung' && link && !/^(https:\/\/\S+|\/\S*)$/i.test(link)) link = '';
      if (jenis !== 'link' && jenis !== 'gabung') link = '';
      misi.push({ judul: x.judul.slice(0, 60), sub: x.sub.slice(0, 90), jenis, link: link.slice(0, 300) });
    }
    if (misi.length > MAKS) salah.push({ no: 0, judul: '', alasan: `Terlalu banyak: ${misi.length} misi (maks. ${MAKS}). Hanya ${MAKS} misi pertama yang dipakai.` });
    return { misi: misi.slice(0, MAKS), salah };
  }

  const labelJenis = (kode) => (JENIS.find((j) => j[0] === kode) || JENIS[0])[1];
  const CONTOH = [
    ['Selesaikan 1 latihan', 'Asah jari sebelum bos muncul', 'Selesaikan latihan', ''],
    ['Pasang pengingat live', 'Biar nggak ketinggalan bos & live', 'Pasang pengingat', ''],
    ['Gabung Festival Satu Kata', 'Karaktermu ikut bertarung', 'Gabung festival', '/#satu-kata'],
    ['Tantang teman', 'Bagikan skor latihanmu', 'Bagikan/tantang teman', ''],
    ['Follow Instagram @universitasstekom', 'Follow lalu kembali ke game', 'Buka link', 'https://www.instagram.com/universitasstekom'],
    ['Komen di postingan terbaru YCS', 'Tulis semangatmu di kolom komentar', 'Buka link', 'https://www.instagram.com/universitasstekom'],
    ['Like video TikTok YCS', 'Kasih like video terbaru', 'Buka link', 'https://www.tiktok.com/@stekomuniversity'],
    ['Follow TikTok @stekomuniversity', 'Follow akun TikTok resmi', 'Buka link', 'https://www.tiktok.com/@stekomuniversity'],
    ['Subscribe YouTube Universitas STEKOM', 'Nyalakan loncengnya juga', 'Buka link', 'https://www.youtube.com/@universitasstekom'],
    ['Ikuti saluran WhatsApp YCS', 'Info bos & kode Dana Kaget', 'Buka link', 'https://whatsapp.com/channel/0029Vb5vVIaId7nEqecJ1I1G'],
  ];
  // Template: daftar misi saat ini (bila ada) atau contoh + lembar Petunjuk.
  function templateXlsx(misiSekarang) {
    const isi = misiSekarang && misiSekarang.length ? misiSekarang.map((m) => [m.judul || '', m.sub || '', labelJenis(m.jenis), m.link || '']) : CONTOH;
    const petunjuk = [
      ['Petunjuk', ''],
      ['Aturan main', `Maks ${MAKS} misi. Pemain mengerjakan maks 5 misi per hari; sisanya lanjut besok. Setiap 5 misi selesai = 1 potion. Misi yang selesai pindah ke "Misi selesai" dan tidak diulang.`],
      ['Kolom Judul', 'Wajib, maks 60 karakter. Judul + link dipakai sebagai identitas misi: jangan diubah setelah misi berjalan agar progres pemain tidak hilang.'],
      ['Kolom Keterangan', 'Opsional, maks 90 karakter.'],
      ['Kolom Jenis', 'Isi salah satu nilai di bawah (boleh kode atau label).'],
      ...JENIS.map(([kode, label, ket]) => [`${label} (${kode})`, ket]),
      ['Kolom Link', 'Wajib untuk jenis Buka link: diawali https:// atau / (halaman situs, mis. /#satu-kata).'],
    ];
    return JX.buatXlsx([
      { nama: 'Misi Pejuang', rows: [KOLOM, ...isi], lebar: [44, 44, 24, 60] },
      { nama: 'Petunjuk', rows: petunjuk, lebar: [32, 110] },
    ]);
  }

  const api = { KOLOM, MAKS, JENIS, jenisDari, misiDariTabel, templateXlsx, labelJenis };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.YCS_MISI_EXCEL = api;
})(typeof window !== 'undefined' ? window : globalThis);
