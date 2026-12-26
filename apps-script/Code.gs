const SPREADSHEET_ID = '1SKSCKrg_Laux39Xdu1_99tIv_NsgiJcASi27mnVe5ME';
const SHEET_NAME = 'Twibbon YCS 2026';
const HEADERS_LAMA = ['Waktu', 'ID permintaan', 'Nama', 'Sekolah', 'Email', 'Bingkai', 'Klik saluran WhatsApp', 'Persetujuan data', 'Sumber'];
const HEADERS = HEADERS_LAMA.concat(['Kota/Kabupaten', 'Provinsi']);
const REKAP_NAME = 'Rekap';
const REKAP_VERSI = '3';
const SKEMA_VERSI = '16';
const MAKS_KARAKTER = 40; // jumlah karakter adat di assets/js/festival.js (saat ini 24, cadangan untuk tambahan)
const WIB = 7 * 3600 * 1000;

const TAB = {
  pengaturan: 'Pengaturan', live: 'Jadwal Live', finalis: 'Finalis', kode: 'Kode Wildcard',
  dana: 'Dana Kaget', survei: 'Survei', kata: 'Satu Kata', admin: 'Admin', log: 'Log Admin',
  tiket: 'Tiket Monster', monster: 'Monster Event', hadiah: 'Hadiah Spin', hasil: 'Hasil Undian', top: 'Top Kontributor',
  blast: 'Blast Email', danaKode: 'Kode Dana Kaget', danaKlaim: 'Klaim Dana Kaget'
};
const KOLOM = {
  pengaturan: ['Kunci', 'Nilai', 'Keterangan'],
  live: ['Judul', 'Platform', 'Mulai (WIB)', 'Selesai (WIB)', 'Link', 'Link cadangan', 'Tampil'],
  finalis: ['Nama', 'Sekolah', 'Kota/Kabupaten', 'Provinsi', 'Jalur', 'Foto (URL)', 'Tampil'],
  kode: ['Kode', 'Email', 'Nama', 'Status', 'Berlaku hingga (WIB)', 'Waktu klaim', 'Percobaan salah', 'Catatan'],
  dana: ['Waktu', 'ID permintaan', 'Nama', 'Email', 'Nomor WhatsApp', 'Sekolah', 'Kota/Kabupaten', 'Provinsi', 'Sumber'],
  survei: ['Waktu', 'ID permintaan', 'Destinasi pilihan', 'Kegiatan favorit', 'Waktu ideal', 'Status', 'Provinsi', 'Destinasi impian lain', 'Email', 'Sumber'],
  kata: ['Waktu', 'ID permintaan', 'Kata', 'Provinsi', 'Sumber', 'Tampil', 'Nama', 'Sekolah', 'Email', 'Klik saluran WhatsApp', 'Karakter', 'WhatsApp'],
  log: ['Waktu', 'Aksi', 'Detail'],
  tiket: ['Waktu', 'Event', 'No tiket', 'Nama', 'Sekolah', 'Provinsi', 'Email', 'Perangkat', 'Kontribusi', 'Status', 'Catatan'],
  monster: ['Event', 'Mulai', 'Selesai', 'Kalah pada', 'Total tenaga', 'Pemain', 'Tiket', 'Pemenang'],
  hadiah: ['Hadiah', 'Stok', 'Terpakai', 'Bobot', 'Peluang'],
  hasil: ['Waktu', 'Ke', 'Sumber', 'Nama', 'Sekolah', 'Kota/Kabupaten', 'Provinsi', 'Jalur', 'Hadiah', 'Catatan'],
  top: ['Waktu', 'Event', 'Peringkat', 'Nama', 'Sekolah', 'Provinsi', 'Email/WA', 'Tenaga', 'Hadiah (Rp)', 'Status'],
  // Diisi server/blast.cjs (antrean email kode wildcard + pelacakan buka/klik).
  blast: ['Waktu antre', 'Kampanye', 'ID', 'Kode', 'Email', 'Nama', 'Status', 'Waktu kirim', 'Keterangan', 'Dibuka', 'Waktu buka', 'Diklik', 'Waktu klik'],
  // Dana Kaget per kode (MRKT-102): tiap kode punya dana sendiri yang dibagi acak antara Min dan Maks per orang.
  danaKode: ['Kode', 'Label', 'Total (Rp)', 'Min (Rp)', 'Maks (Rp)', 'Terbagi (Rp)', 'Penerima', 'Status', 'Dibuat', 'Catatan'],
  danaKlaim: ['Waktu', 'ID permintaan', 'Kode', 'Label', 'Nominal (Rp)', 'Nama', 'Sekolah', 'Provinsi', 'Identitas festival', 'Nomor DANA', 'Nomor HP', 'Status bayar', 'Sumber', 'Perangkat']
};
// Server data utama (Dokploy) memakai rahasia bersama; di sini hanya hash SHA-256-nya (repo publik).
const PRIMER_HASH = '3a5acc3b061cdf7dea58878bc9f5e40f216da8d7312bece45c00763ad8ba8fa5';
const TAB_TANPA_SINKRON = ['Rekap']; // berisi rumus, dibangun di Sheet sendiri
const STATUS_KODE = {belum: 'belum klaim', sudah: 'sudah klaim', hangus: 'hangus'};

// [kunci, nilai awal, keterangan]. Nilai disimpan sebagai teks; waktu ditulis "YYYY-MM-DD HH:mm" (WIB).
const PENGATURAN = [
  ['waktu_pengumuman', '2026-11-16 19:00', 'Countdown & reveal finalis. Data finalis baru bisa diambil setelah waktu ini (jam server).'],
  ['link_live', 'https://www.youtube.com/@universitasstekom/streams', 'Link live utama (tombol Tonton di beranda).'],
  ['link_live_cadangan', 'https://www.instagram.com/universitasstekom', 'Link live cadangan.'],
  ['pakai_link_cadangan', 'TIDAK', 'YA = semua tombol live memakai link cadangan (saat live utama bermasalah).'],
  ['nama_event', 'Event YCS berikutnya', 'Nama event untuk pemegang tiket wildcard.'],
  ['link_event', '', 'Kosong = tombol "Coming Soon". Isi link agar tombol berubah tanpa mengubah kode peserta.'],
  ['road_target', '100000', 'Target dukungan Road to Bali.'],
  ['road_tambahan', '0', 'Dukungan di luar twibbon web (mis. twibbon offline) yang ditambahkan ke progres.'],
  ['klaim_aktif', 'YA', 'YA/TIDAK. Halaman /klaim dibuka setelah waktu_pengumuman.'],
  ['klaim_berlaku_hingga', '2026-12-31 23:59', 'Batas umum masa berlaku kode wildcard (kolom per kode bisa lebih spesifik).'],
  ['survei_aktif', 'YA', 'YA/TIDAK.'],
  ['survei_buka', '', 'Kosong = dibuka bersamaan dengan waktu_pengumuman.'],
  ['dana_aktif', 'TIDAK', 'YA/TIDAK. Saklar form Dana Kaget. Kode & nominal diatur di tab Kode Dana Kaget (panel admin → Dana Kaget).'],
  ['dana_teks_tutup', 'Form akan dibuka saat panitia mengumumkannya lewat live dan saluran WhatsApp YCS. Simpan halaman ini, ya!', 'Teks saat form Dana Kaget belum dibuka / dinonaktifkan.'],
  ['dana_teks_habis', 'Dana kode ini sudah habis dibagikan. Kode berikutnya bisa muncul kapan saja di live, saluran WhatsApp, atau konten YCS. Pantau terus dan jadilah yang tercepat!', 'Teks saat dana sebuah kode sudah habis (form tetap terbuka untuk kode lain).'],
  ['dana_teks_sukses', 'Panitia akan mengirim dana ke nomor DANA-mu. Pastikan nomornya benar dan aktif.', 'Teks setelah klaim berhasil (di bawah nominal yang didapat).'],
  ['popup_aktif', 'TIDAK', 'YA = tampilkan pop-up informasi di beranda (sekali per isi; tampil lagi bila isinya diubah).'],
  ['popup_judul', '', 'Judul pop-up.'],
  ['popup_teks', '', 'Isi singkat pop-up.'],
  ['popup_gambar', '', 'Opsional: URL gambar https, link berbagi Google Drive (publik), atau gambar unggahan admin (rasio 16:9).'],
  ['popup_tombol', 'Lihat selengkapnya', 'Teks tombol.'],
  ['popup_link', '', 'Tujuan saat pop-up/tombol diklik: link https://, halaman situs (mis. /klaim/), atau bagian (#live).'],
  ['waktu_acara_mulai', '2026-12-23 08:00', 'Mulai acara utama (keberangkatan ke Bali). Setelah pengumuman, countdown beranda menghitung ke waktu ini.'],
  ['waktu_acara_selesai', '2027-01-02 23:59', 'Akhir acara utama. Selama acara berlangsung, countdown menghitung ke waktu ini.'],
  ['link_saluran', 'https://whatsapp.com/channel/0029Vb5vVIaId7nEqecJ1I1G', 'Saluran WhatsApp yang harus diikuti untuk membuka hasil Satu Kata.'],
  ['kata_blokir', '', 'Kata tambahan yang ditolak di Satu Kata (pisahkan dengan koma). Sembunyikan kata yang sudah masuk lewat kolom Tampil = TIDAK di tab Satu Kata.'],
  ['monster_aktif', 'TIDAK', 'Lawan Monster: YA = event monster dijalankan sesuai pemicu (diproses server data Dokploy).'],
  ['monster_pemicu', 'sebelum_live', 'sebelum_live = otomatis N menit sebelum setiap jadwal di tab Jadwal Live; jadwal = pada monster_waktu; manual = hanya lewat tombol Mulai sekarang.'],
  ['monster_menit_sebelum', '20', 'Pemicu sebelum_live: monster muncul sekian menit sebelum live dimulai.'],
  ['monster_waktu', '', 'Pemicu jadwal: waktu monster muncul (WIB).'],
  ['monster_durasi', '20', 'Lama event (menit) untuk pemicu jadwal & tombol Mulai sekarang. Pemicu sebelum_live berakhir saat live dimulai.'],
  ['monster_darurat', 'NORMAL', 'NORMAL = ikuti pemicu; MULAI = mulai sekarang (event baru); STOP = hentikan segera.'],
  ['monster_mulai_manual', '', 'Diisi otomatis saat tombol Mulai sekarang ditekan (milidetik jam server). Jangan diubah.'],
  ['monster_target', '', 'Target per level (satuan monster_target_satuan), dipisah koma. Jumlah angka = jumlah level. Kosongkan untuk memakai rumus.'],
  ['monster_target_satuan', 'tap', 'tap = target dihitung dalam jumlah tap (tenaga target = tap x poin level); tenaga = cara lama, angka dibandingkan langsung dengan tenaga.'],
  ['monster_level', '8', 'Rumus (bila monster_target kosong): jumlah level.'],
  ['monster_target_dasar', '5000', 'Rumus: target level 1.'],
  ['monster_target_kali', '1.25', 'Rumus: target level L = dasar x kali^(L-1). 1.25 = naik 25% tiap level.'],
  ['monster_poin', '', 'Poin per tap per level, dipisah koma. Kosong = nomor level (L1 = 1, L2 = 2, ...).'],
  ['monster_skala_naik', '0.3', 'Ukuran monster = 1 + naik x (level-1), maksimal 2,5x.'],
  ['monster_interval_ms', '1000', 'Jeda kirim batch tap (ms, 500-5000). Otomatis diperlambat saat pemain sangat banyak.'],
  ['monster_batas_tap', '10', 'Batas tap per detik per pemain yang dihitung server (anti-bot).'],
  ['monster_batas_menit', '300', 'Anti-curang: batas tap yang dihitung per pemain per menit (60-600). Pemain yang terus menabrak batas ini ditandai pola bot dan tidak ikut hadiah Top.'],
  ['monster_jurus_aktif', 'YA', 'YA = monster mengeluarkan jurus berkala yang mengurangi nyawa warga; nyawa habis = monster menang.'],
  ['monster_hp_warga', '5', 'Nyawa tiap karakter warga: tumbang setelah kena jurus sebanyak ini (1-20).'],
  ['monster_jurus_anim', '1.6', 'Durasi animasi jurus monster (detik, 0.6-4): bersiap, ledakan, gelombang api.'],
  ['monster_jurus_detik', '8', 'Jeda antar jurus monster (detik, 4-60).'],
  ['monster_jurus_damage', '4', 'Nyawa warga yang hilang per jurus di level 1 (%, naik sesuai ukuran level). Tanpa perlawanan: 100/4 = 25 jurus.'],
  ['monster_perisai', '2', 'Perisai: tenaga yang terkumpul antar jurus sebanyak N% target level menahan hingga 80% damage.'],
  ['monster_tiket_min', '1', 'Minimal poin kontribusi untuk mendapat 1 tiket undian per event (1 perangkat = 1 peserta = 1 tiket).'],
  ['monster_nama', 'Raja Batu', 'Nama monster yang tampil di layar.'],
  ['hadiah_hp_jumlah', '8', 'Jumlah HP hadiah undian yang ditampilkan di beranda & /game/ (papan hadiah, "hingga N HP", cincin N HP dibawa pulang). 0-999.'],
  ['hadiah_hp_dibawa', '', 'Jumlah HP yang sudah dibawa pulang (cincin "N/total" di beranda). Kosong = dihitung otomatis dari pemenang undian HP.'],
  ['monster_hadiah_top', '100000,50000,50000', 'Hadiah otomatis Top kontributor tiap event (Rp, urut peringkat 1,2,3,…; dipisah koma; kosong = tanpa hadiah).'],
  ['monster_hadiah_misi', 'gilir', 'Hadiah tiap 5 Misi Pejuang selesai (pemain maks 5 misi per hari; misi selesai tidak diulang): gilir = bergantian tiap hari Racun → Petir → Gempa; racun / petir / gempa = selalu potion itu; semua = 1 Racun + 1 Gempa + 1 Petir.'],
  ['monster_hadiah_top_syarat', 'menang', 'Tetap: hadiah Top kontributor hanya bila bos tumbang (monster menang / kabur = tidak ada hadiah).'],
  ['monster_klaim_wa', '6287848775292', 'Nomor WhatsApp panitia untuk klaim hadiah undian (format 62…). Pemenang menekan tombol Klaim di /game/ → wa.me/nomor ini. Batas klaim 2×24 jam setelah diundi.'],
  ['monster_wujud', 'raja_batu', 'raja_batu = ilustrasi Raja Batu dari panitia; lucu = monster kartun gambar kode (lebih ramah anak).']
];
const MONSTER_PILIHAN = {monster_pemicu: ['sebelum_live', 'jadwal', 'manual'], monster_darurat: ['NORMAL', 'MULAI', 'STOP'], monster_target_satuan: ['tap', 'tenaga'], monster_wujud: ['raja_batu', 'lucu'], monster_hadiah_top_syarat: ['selalu', 'menang'], monster_hadiah_misi: ['gilir', 'racun', 'petir', 'gempa', 'semua']};
const MONSTER_ANGKA = {monster_menit_sebelum: [1, 180], monster_durasi: [1, 180], monster_level: [1, 10], monster_target_dasar: [10, 1e9], monster_interval_ms: [500, 5000], monster_batas_tap: [3, 30], monster_batas_menit: [60, 600], monster_tiket_min: [1, 1000000], monster_jurus_detik: [4, 60], monster_jurus_damage: [0, 100], monster_perisai: [0, 100], monster_hp_warga: [1, 20]};
const MONSTER_DESIMAL = {monster_jurus_anim: [0.6, 4]};
const KUNCI_YA_TIDAK = ['pakai_link_cadangan', 'klaim_aktif', 'survei_aktif', 'dana_aktif', 'popup_aktif', 'monster_aktif', 'monster_jurus_aktif'];
const KUNCI_WAKTU = ['waktu_pengumuman', 'klaim_berlaku_hingga', 'survei_buka', 'waktu_acara_mulai', 'waktu_acara_selesai', 'monster_waktu'];
const KUNCI_ANGKA = ['road_target', 'road_tambahan', 'hadiah_hp_jumlah'];
const LIVE_AWAL = [
  ['Kenalan dengan YCS & YCS Squad', 'Instagram', '2026-10-22 19:00', '2026-10-22 20:00', 'https://www.instagram.com/universitasstekom', '', 'YA'],
  ['Tips Lolos Penjurian & Persiapan ke Bali', 'TikTok', '2026-11-12 19:00', '2026-11-12 20:00', 'https://www.tiktok.com/@stekomuniversity', '', 'YA'],
  ['Pengumuman 100 Finalis YCS 2026', 'YouTube', '2026-11-16 19:00', '2026-11-16 20:30', 'https://www.youtube.com/@universitasstekom/streams', 'https://www.instagram.com/universitasstekom', 'YA']
];
const SURVEI_DESTINASI = ['Bali', 'Lombok', 'Labuan Bajo', 'Yogyakarta', 'Raja Ampat', 'Danau Toba', 'Bromo', 'Belitung', 'Toraja', 'Bandung', 'Wakatobi'];
const SURVEI_KEGIATAN = ['Alam & petualangan', 'Budaya & sejarah', 'Edukasi & sains', 'Bakti sosial', 'Kuliner lokal', 'Kreatif (foto/video)'];
const SURVEI_WAKTU = ['Libur semester Desember', 'Libur kenaikan kelas', 'Akhir pekan panjang'];
const SURVEI_STATUS = ['Kelas 10', 'Kelas 11', 'Kelas 12', 'Guru/pendamping', 'Lainnya'];

/* ===================== Utilitas ===================== */

// Pemisah argumen rumus mengikuti lokal spreadsheet: lokal desimal-koma (mis. id_ID) memakai ';'.
function pemisah_(ss) {
  const lokal = ss.getSpreadsheetLocale() || 'en_US';
  return /^(en|ja|ko|zh|th|he|iw|hi|ms|fil|tl|sw|ur|bn|ta|te|ga|mt|cy|my|km|ne|si)(_|$)/.test(lokal) ? ',' : ';';
}
function rumus_(ss, teks) {
  const s = pemisah_(ss);
  // Ganti koma pemisah argumen saja; koma di dalam string "..." (teks QUERY) dibiarkan.
  return teks.replace(/("[^"]*")|,/g, (m, str) => str || s);
}
function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
function cleanCell_(value) {
  return /^[=+@-]/.test(value) ? "'" + value : value;
}
function teks_(v, maks) {
  return typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, maks) : '';
}
// Nomor WhatsApp Indonesia → "62…" (kosong bila tidak valid). Dipakai sebagai alternatif email.
function waNorm_(v) {
  const d = String(v || '').replace(/[^\d+]/g, '').replace(/^\+/, '');
  const n = d.charAt(0) === '0' ? '62' + d.slice(1) : d;
  return /^628\d{7,12}$/.test(n) ? n : '';
}
function emailValid_(e) {
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
}
// Waktu teks WIB ("2026-11-16 19:00", ISO, atau Date dari sel) → milidetik UTC.
function waktu_(v) {
  if (v instanceof Date) return v.getTime();
  let s = String(v == null ? '' : v).trim();
  if (!s) return NaN;
  s = s.replace(' ', 'T');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s += 'T00:00';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s)) s += '+07:00';
  return new Date(s).getTime();
}
function isoWib_(ms) {
  return new Date(ms + WIB).toISOString().slice(0, 19) + '+07:00';
}
function teksWib_(ms) {
  return new Date(ms + WIB).toISOString().slice(0, 16).replace('T', ' ');
}
function ya_(v) {
  return /^(ya|y|true|1|aktif|on)$/i.test(String(v).trim());
}
function hash_(s) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s)));
}
function acak_(n) {
  const huruf = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  while (out.length < n) {
    const hex = Utilities.getUuid().replace(/-/g, '');
    for (let i = 0; i + 2 <= hex.length && out.length < n; i += 2) out += huruf[parseInt(hex.slice(i, i + 2), 16) % 32];
  }
  return out;
}
function ss_() {
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}
function tab_(ss, kunci) {
  return ss.getSheetByName(TAB[kunci]) || buatTab_(ss, kunci);
}
function buatTab_(ss, kunci) {
  const sheet = ss.insertSheet(TAB[kunci]);
  const kol = KOLOM[kunci];
  if (kol) {
    sheet.getRange(1, 1, 1, kol.length).setValues([kol]).setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#0E5A66').setWrap(true);
    sheet.setFrozenRows(1);
    sheet.getRange(2, 1, sheet.getMaxRows() - 1, kol.length).setNumberFormat('@');
  }
  return sheet;
}
function baris_(sheet, lebar) {
  const n = sheet.getLastRow() - 1;
  return n > 0 ? sheet.getRange(2, 1, n, lebar).getValues() : [];
}
function cache_() {
  return CacheService.getScriptCache();
}
function kunci_(lock, fn) {
  if (!lock.tryLock(15000)) return {ok: false, error: 'busy'};
  try { return fn(); } finally { lock.releaseLock(); }
}
// Batas percobaan gagal per perangkat dan per IP (hash dari proxy Vercel), jendela 1 jam.
function terblokir_(jenis, p, batas) {
  const c = cache_();
  return [p.perangkat, p.ipHash].filter(Boolean).some(id => Number(c.get('gagal:' + jenis + ':' + hash_(id)) || 0) >= batas);
}
function catatGagal_(jenis, p) {
  const c = cache_();
  [p.perangkat, p.ipHash].filter(Boolean).forEach(id => {
    const k = 'gagal:' + jenis + ':' + hash_(id);
    c.put(k, String(Number(c.get(k) || 0) + 1), 3600);
  });
}
function batasKirim_(jenis, p, batas) {
  const c = cache_();
  const id = p.ipHash || p.perangkat;
  if (!id) return false;
  const k = 'kirim:' + jenis + ':' + hash_(id);
  const n = Number(c.get(k) || 0);
  if (n >= batas) return true;
  c.put(k, String(n + 1), 3600);
  return false;
}

/* ===================== Sheet: setup ===================== */

// Jalankan sekali dari editor (pilih siapkanSheet → Jalankan) untuk memberi izin Google
// dan membangun semua tab. Aman dijalankan ulang; data yang ada tidak dihapus.
function siapkanSheet() {
  const ss = ss_();
  siapkanTabData_(ss);
  siapkanTabRekap_(ss);
  siapkanSkema_(ss);
  ss.setActiveSheet(ss.getSheetByName(REKAP_NAME));
  return 'Sheet siap: ' + SHEET_NAME + ', ' + REKAP_NAME + ', ' + Object.keys(TAB).map(k => TAB[k]).join(', ');
}
function onOpen() {
  SpreadsheetApp.getUi().createMenu('YCS 2026').addItem('Siapkan / rapikan sheet', 'siapkanSheet').addToUi();
}
function siapkanTabData_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME, 0);
  if (!sheet.getLastRow()) sheet.appendRow(HEADERS);
  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
    .setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#0E5A66')
    .setVerticalAlignment('middle').setWrap(true);
  sheet.setFrozenRows(1);
  sheet.setRowHeight(1, 36);
  [150, 120, 200, 240, 240, 100, 120, 120, 110, 180, 160].forEach((w, i) => sheet.setColumnWidth(i + 1, w));
  sheet.getRange('A2:A').setNumberFormat('dd/mm/yyyy hh:mm');
  sheet.getRange('B:B').setFontColor('#6B7280');
  sheet.getRange('F2:I').setHorizontalAlignment('center');
  if (!sheet.getBandings().length) {
    sheet.getRange(1, 1, sheet.getMaxRows(), HEADERS.length)
      .applyRowBanding(SpreadsheetApp.BandingTheme.CYAN, true, false)
      .setHeaderRowColor('#0E5A66');
  }
  const filter = sheet.getFilter();
  if (filter && filter.getRange().getNumColumns() < HEADERS.length) filter.remove();
  if (!sheet.getFilter()) sheet.getRange(1, 1, sheet.getMaxRows(), HEADERS.length).createFilter();
  const desc = 'Header twibbon: jangan diubah, dipakai backend';
  sheet.getProtections(SpreadsheetApp.ProtectionType.RANGE).filter(x => x.getDescription() === desc).forEach(x => x.remove());
  sheet.getRange(1, 1, 1, HEADERS.length).protect().setDescription(desc).setWarningOnly(true);
  return sheet;
}
function siapkanTabRekap_(ss) {
  const sheet = ss.getSheetByName(REKAP_NAME) || ss.insertSheet(REKAP_NAME, 0);
  const d = "'" + SHEET_NAME + "'!";
  sheet.clear();
  sheet.getRange('A1').setValue('Rekap Twibbon YCS 2026').setFontSize(16).setFontWeight('bold').setFontColor('#0E5A66');
  sheet.getRange('A2').setValue('Dihitung otomatis dari tab "' + SHEET_NAME + '". Jangan ketik di tab ini.').setFontColor('#6B7280');
  const stats = [
    ['Total twibbon dibuat', '=COUNTA(' + d + 'B2:B)'],
    ['Email unik', '=COUNTUNIQUE(' + d + 'E2:E)'],
    ['Sekolah unik', '=COUNTUNIQUE(' + d + 'D2:D)'],
    ['Hari ini', rumus_(ss, '=COUNTIFS(' + d + 'A2:A,">="&TODAY())')],
    ['Bingkai Delegasi', rumus_(ss, '=COUNTIF(' + d + 'F2:F,"delegasi")')],
    ['Bingkai YCS Squad', rumus_(ss, '=COUNTIF(' + d + 'F2:F,"squad")')]
  ];
  sheet.getRange(4, 1, stats.length, 1).setValues(stats.map(r => [r[0]]));
  sheet.getRange(4, 2, stats.length, 1).setFormulas(stats.map(r => [r[1]]));
  sheet.getRange(4, 1, stats.length, 1).setFontWeight('bold');
  sheet.getRange(4, 2, stats.length, 1).setFontSize(14).setFontWeight('bold').setFontColor('#C2410C').setHorizontalAlignment('left');
  const tabel = [
    ['A12:B12', 'Sekolah teratas', 'A13', "=IFERROR(QUERY(" + d + "D2:D,\"select D, count(D) where D <> '' group by D order by count(D) desc limit 30 label D 'Sekolah', count(D) 'Jumlah'\",0),\"Belum ada data\")"],
    ['D12:E12', 'Per hari', 'D13', "=IFERROR(QUERY(" + d + "A2:B,\"select toDate(A), count(B) where B is not null group by toDate(A) order by toDate(A) desc label toDate(A) 'Tanggal', count(B) 'Jumlah'\",0),\"Belum ada data\")"],
    ['G12:H12', 'Per sumber (?ref=)', 'G13', "=IFERROR(QUERY(" + d + "I2:I,\"select I, count(I) where I <> '' group by I order by count(I) desc label I 'Sumber', count(I) 'Jumlah'\",0),\"Belum ada data\")"],
    ['J12:K12', 'Per provinsi', 'J13', "=IFERROR(QUERY(" + d + "K2:K,\"select K, count(K) where K <> '' group by K order by count(K) desc label K 'Provinsi', count(K) 'Jumlah'\",0),\"Belum ada data\")"]
  ];
  tabel.forEach(t => {
    sheet.getRange(t[0]).setValues([[t[1], '']]).setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#0E5A66');
    sheet.getRange(t[2]).setFormula(rumus_(ss, t[3]));
  });
  sheet.getRange('D14:D').setNumberFormat('dd/mm/yyyy');
  sheet.getRange('A13:K13').setFontWeight('bold');
  [260, 90, 24, 120, 90, 24, 160, 90, 24, 180, 90].forEach((w, i) => sheet.setColumnWidth(i + 1, w));
  sheet.setHiddenGridlines(true);
  PropertiesService.getScriptProperties().setProperty('rekap_versi', REKAP_VERSI);
  return sheet;
}
// Tab baru untuk fase pengumuman. Hanya menambah yang belum ada; isi lama tidak disentuh.
function siapkanSkema_(ss) {
  const props = PropertiesService.getScriptProperties();
  const peng = tab_(ss, 'pengaturan');
  const ada = baris_(peng, 1).map(r => String(r[0]));
  const tambah = PENGATURAN.filter(r => ada.indexOf(r[0]) < 0);
  if (tambah.length) peng.getRange(peng.getLastRow() + 1, 1, tambah.length, 3).setNumberFormat('@').setValues(tambah);
  peng.setColumnWidth(1, 200); peng.setColumnWidth(2, 320); peng.setColumnWidth(3, 520);
  // Teks bawaan lama yang masih menyebut WhatsApp (form tidak lagi meminta nomor) diganti, kecuali sudah diubah panitia.
  baris_(peng, 2).forEach((r, i) => {
    // MRKT-102: teks bawaan lama (kuota tunggal, dihubungi lewat email) diganti ke alur kode + nomor DANA.
    const baru = {
      dana_teks_sukses: [['Panitia akan menghubungimu lewat WhatsApp atau email. Pastikan nomormu aktif.', 'Panitia akan menghubungimu lewat email. Pastikan emailmu aktif.'], 'Panitia akan mengirim dana ke nomor DANA-mu. Pastikan nomornya benar dan aktif.'],
      dana_teks_habis: [['Kuota Dana Kaget kali ini sudah terpenuhi. Terima kasih sudah antusias! Pantau live YCS berikutnya, siapa tahu ada kesempatan lagi.', 'Dana untuk kode ini sudah habis dibagikan. Pantau live & saluran WhatsApp YCS untuk kode berikutnya, lalu coba lagi!'], 'Dana kode ini sudah habis dibagikan. Kode berikutnya bisa muncul kapan saja di live, saluran WhatsApp, atau konten YCS. Pantau terus dan jadilah yang tercepat!']
    }[r[0]];
    if (baru && baru[0].indexOf(String(r[1])) >= 0) peng.getRange(i + 2, 2).setValue(baru[1]);
  });
  const live = tab_(ss, 'live');
  if (live.getLastRow() < 2 && !props.getProperty('live_diisi')) live.getRange(2, 1, LIVE_AWAL.length, 7).setNumberFormat('@').setValues(LIVE_AWAL);
  props.setProperty('live_diisi', '1');
  ['finalis', 'kode', 'dana', 'survei', 'kata', 'log', 'blast', 'danaKode', 'danaKlaim'].forEach(k => tab_(ss, k));
  // Tab Satu Kata lama (6 kolom) mendapat kolom identitas di belakang; data lama tidak bergeser.
  const kt = tab_(ss, 'kata');
  kt.getRange(1, 1, 1, KOLOM.kata.length).setValues([KOLOM.kata]).setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#0E5A66');
  if (!props.getProperty('ADMIN_HASH')) {
    const sandi = acak_(4) + '-' + acak_(4) + '-' + acak_(4);
    aturSandi_(sandi);
    const adm = ss.getSheetByName(TAB.admin) || ss.insertSheet(TAB.admin);
    adm.clear();
    adm.getRange('A1:B4').setValues([
      ['Panel admin', 'https://ycs.topstar.id/admin/'],
      ['Password awal', sandi],
      ['Dibuat', teksWib_(Date.now()) + ' WIB'],
      ['Catatan', 'Ganti password di panel admin (menu Keamanan), lalu hapus isi sel B2. Jangan bagikan tab ini.']
    ]);
    adm.getRange('A1:A4').setFontWeight('bold');
    adm.setColumnWidth(1, 160); adm.setColumnWidth(2, 520);
    adm.protect().setDescription('Rahasia admin YCS').setWarningOnly(true);
  }
  props.setProperty('skema_versi', SKEMA_VERSI);
  cache_().removeAll(['cfg', 'reveal', 'stats', 'kata', 'danaPapan']);
}
function pastikanSkema_() {
  if (PropertiesService.getScriptProperties().getProperty('skema_versi') !== SKEMA_VERSI) siapkanSkema_(ss_());
}

/* ===================== Pengaturan & data publik ===================== */

function bacaPengaturan_() {
  const c = cache_();
  const simpan = c.get('cfg');
  if (simpan) return JSON.parse(simpan);
  const sheet = tab_(ss_(), 'pengaturan');
  const nilai = {};
  PENGATURAN.forEach(r => { nilai[r[0]] = r[1]; });
  baris_(sheet, 2).forEach(r => { if (r[0]) nilai[String(r[0]).trim()] = r[1] instanceof Date ? teksWib_(r[1].getTime()) : String(r[1]).trim(); });
  c.put('cfg', JSON.stringify(nilai), 20);
  return nilai;
}
// Baris berplatform "Rekaman" (MRKT-139) = link rekaman untuk live berjudul & berjam mulai sama;
// tidak dikirim sebagai live sendiri (agar monster/countdown/tombol Tonton tidak terpengaruh).
const kunciLive_ = (judul, mulai) => String(judul).trim().toLowerCase() + '|' + mulai;
function bacaLive_(cfg) {
  const cadangan = ya_(cfg.pakai_link_cadangan);
  const rekaman = {};
  const list = baris_(tab_(ss_(), 'live'), 7).filter(r => r[0] && (r[6] === '' || ya_(r[6]))).map(r => {
    const mulai = waktu_(r[2]), selesai = waktu_(r[3]);
    if (isNaN(mulai)) return null;
    if (/^rekaman$/i.test(String(r[1]).trim())) { if (String(r[4]).trim()) rekaman[kunciLive_(r[0], mulai)] = String(r[4]).trim(); return null; }
    const link = String(cadangan && r[5] ? r[5] : r[4] || cfg.link_live).trim();
    return {judul: String(r[0]), platform: String(r[1] || 'Live'), mulai: isoWib_(mulai), selesai: isoWib_(isNaN(selesai) ? mulai + 3600000 : selesai), link: link, cadangan: String(r[5] || '').trim(), _k: kunciLive_(r[0], mulai)};
  }).filter(Boolean);
  list.forEach(l => { if (rekaman[l._k]) l.rekaman = rekaman[l._k]; delete l._k; });
  return list.sort((a, b) => a.mulai < b.mulai ? -1 : 1);
}
function hitungDana_(ss) {
  const out = {kode: 0, aktif: 0, total: 0, terbagi: 0, penerima: 0};
  baris_(tab_(ss || ss_(), 'danaKode'), 8).forEach(r => {
    if (!r[0]) return;
    out.kode++;
    if (String(r[7]).toLowerCase() !== 'nonaktif') out.aktif++;
    out.total += Number(r[2]) || 0; out.terbagi += Number(r[5]) || 0; out.penerima += Number(r[6]) || 0;
  });
  return out;
}
function konfigPublik_() {
  const cfg = bacaPengaturan_();
  const now = Date.now();
  const umum = waktu_(cfg.waktu_pengumuman);
  const surveiBuka = isNaN(waktu_(cfg.survei_buka)) ? umum : waktu_(cfg.survei_buka);
  const danaAktif = ya_(cfg.dana_aktif);
  const cadangan = ya_(cfg.pakai_link_cadangan);
  return {
    ok: true, now: now,
    pengumuman: isNaN(umum) ? null : isoWib_(umum),
    fase: !isNaN(umum) && now >= umum ? 'pasca' : 'pra',
    linkLive: cadangan && cfg.link_live_cadangan ? cfg.link_live_cadangan : cfg.link_live,
    linkLiveCadangan: cfg.link_live_cadangan || '',
    live: bacaLive_(cfg),
    klaim: {aktif: ya_(cfg.klaim_aktif), buka: isNaN(umum) ? null : isoWib_(umum), berlaku: isNaN(waktu_(cfg.klaim_berlaku_hingga)) ? null : isoWib_(waktu_(cfg.klaim_berlaku_hingga))},
    survei: {aktif: ya_(cfg.survei_aktif), buka: isNaN(surveiBuka) ? null : isoWib_(surveiBuka)},
    // Sejak MRKT-102 form tidak pernah "penuh": habis/tidaknya dana dicek per kode saat kode dimasukkan.
    dana: {aktif: danaAktif, saklar: danaAktif, penuh: false, sisa: null, kuota: null,
      teksTutup: cfg.dana_teks_tutup || '', teksHabis: cfg.dana_teks_habis || '', teksSukses: cfg.dana_teks_sukses || ''},
    event: {nama: cfg.nama_event || '', link: cfg.link_event || ''},
    saluran: cfg.link_saluran || '',
    acara: {mulai: isNaN(waktu_(cfg.waktu_acara_mulai)) ? null : isoWib_(waktu_(cfg.waktu_acara_mulai)), selesai: isNaN(waktu_(cfg.waktu_acara_selesai)) ? null : isoWib_(waktu_(cfg.waktu_acara_selesai))},
    monster: monsterPublik_(cfg),
    hadiahHp: jumlahHp_(cfg),
    hadiahHpDibawa: /^\d{1,4}$/.test(String(cfg.hadiah_hp_dibawa || '').trim()) ? Number(String(cfg.hadiah_hp_dibawa).trim()) : null,
    popup: ya_(cfg.popup_aktif) && (cfg.popup_judul || cfg.popup_teks || cfg.popup_gambar) ? {aktif: true, judul: cfg.popup_judul || '', teks: cfg.popup_teks || '', gambar: gambarLangsung_(cfg.popup_gambar || ''), tombol: cfg.popup_tombol || '', link: cfg.popup_link || ''} : {aktif: false}
  };
}
// Jumlah HP hadiah undian (pengaturan hadiah_hp_jumlah); nilai rusak/kosong = 8.
function jumlahHp_(cfg) {
  const n = parseInt(String(cfg.hadiah_hp_jumlah == null ? '' : cfg.hadiah_hp_jumlah).trim(), 10);
  return isNaN(n) || n < 0 ? 8 : Math.min(n, 999);
}
// Link berbagi Google Drive (…/file/d/ID/view, open?id=ID, uc?id=ID) bukan file gambar; ubah ke URL gambar langsung.
// File di Drive harus dibagikan "Siapa saja yang memiliki link".
function gambarLangsung_(u) {
  u = String(u || '').trim();
  const m = /^https:\/\/(?:(?:drive|docs)\.google\.com\/(?:file\/d\/([\w-]{20,})|(?:open|uc|thumbnail)\?(?:.*&)?id=([\w-]{20,}))|lh3\.googleusercontent\.com\/d\/([\w-]{20,})(?:=[\w-]*)?$)/.exec(u);
  return m ? 'https://lh3.googleusercontent.com/d/' + (m[1] || m[2] || m[3]) + '=w800-rw' : u;
}
// Pengaturan mentah Lawan Monster; aturan level & jadwal dihitung di api/_monster.js (jam server Vercel).
function monsterPublik_(cfg) {
  const t = waktu_(cfg.monster_waktu);
  return {
    aktif: ya_(cfg.monster_aktif), pemicu: cfg.monster_pemicu || 'sebelum_live', menit: cfg.monster_menit_sebelum, waktu: isNaN(t) ? null : isoWib_(t),
    durasi: cfg.monster_durasi, darurat: cfg.monster_darurat || 'NORMAL', mulaiManual: Number(cfg.monster_mulai_manual) || null,
    target: cfg.monster_target, level: cfg.monster_level, targetDasar: cfg.monster_target_dasar, targetKali: cfg.monster_target_kali,
    poin: cfg.monster_poin, skalaNaik: cfg.monster_skala_naik, interval: cfg.monster_interval_ms, batasTap: cfg.monster_batas_tap,
    satuan: cfg.monster_target_satuan || 'tap', batasMenit: cfg.monster_batas_menit || '300',
    nama: cfg.monster_nama || 'Raja Batu', wujud: cfg.monster_wujud || 'raja_batu', tiketMin: cfg.monster_tiket_min || '1',
    jurus: cfg.monster_jurus_aktif == null ? true : ya_(cfg.monster_jurus_aktif), jurusDetik: cfg.monster_jurus_detik || '8', jurusDamage: cfg.monster_jurus_damage || '4', perisai: cfg.monster_perisai || '2', jurusAnim: cfg.monster_jurus_anim || '1.6', hpWarga: cfg.monster_hp_warga || '5', hadiahTop: cfg.monster_hadiah_top == null ? '100000,50000,50000' : cfg.monster_hadiah_top, hadiahTopSyarat: 'menang', hadiahMisi: cfg.monster_hadiah_misi || 'gilir', klaimWa: nomorWa_(cfg.monster_klaim_wa == null ? '6287848775292' : cfg.monster_klaim_wa) || ''
  };
}
// Nomor WA untuk wa.me: hanya angka, awalan 0 / +62 → 62. Hasil '' = tidak valid.
function nomorWa_(v) {
  let d = String(v || '').replace(/[\s\-().+]/g, '');
  if (/^0\d/.test(d)) d = '62' + d.slice(1);
  return /^[1-9]\d{7,14}$/.test(d) ? d : '';
}
// Validasi satu nilai monster_*; hasil null = tidak valid.
function nilaiMonster_(k, v) {
  if (MONSTER_PILIHAN[k]) { const u = k === 'monster_darurat' ? v.toUpperCase() : v.toLowerCase(); return MONSTER_PILIHAN[k].indexOf(u) >= 0 ? u : null; }
  if (MONSTER_ANGKA[k]) { const n = Number(v); return /^\d{1,10}$/.test(v) && n >= MONSTER_ANGKA[k][0] && n <= MONSTER_ANGKA[k][1] ? v : null; }
  if (k === 'monster_hadiah_top') { const d = v.replace(/\./g, '').split(/[,;\s]+/).filter(String); return d.length <= 5 && d.every(x => /^\d{1,9}$/.test(x)) ? d.join(',') : null; }
  if (k === 'monster_target' || k === 'monster_poin') { const d = v.split(/[,;\s]+/).filter(String); return d.length <= 10 && d.every(x => /^\d{1,9}$/.test(x) && Number(x) > 0) ? d.join(',') : null; }
  if (MONSTER_DESIMAL[k]) { const n = Number(v.replace(',', '.')); return v !== '' && isFinite(n) && n >= MONSTER_DESIMAL[k][0] && n <= MONSTER_DESIMAL[k][1] ? String(n) : null; }
  if (k === 'monster_target_kali' || k === 'monster_skala_naik') { const n = Number(v.replace(',', '.')); return isFinite(n) && n >= 0 && n <= 20 && v !== '' ? String(n) : null; }
  if (k === 'monster_mulai_manual') return /^\d{0,15}$/.test(v) ? v : null;
  if (k === 'monster_klaim_wa') return nomorWa_(v) || null;
  if (k === 'monster_nama') return teks_(v, 40) || 'Raja Batu';
  return v;
}

// Dukungan = twibbon lama + Satu Kata + klaim Dana Kaget (lama & per kode). Leaderboard per provinsi dari semuanya.
function statistik_() {
  const c = cache_();
  const simpan = c.get('stats');
  if (simpan) return JSON.parse(simpan);
  const cfg = bacaPengaturan_();
  const ss = ss_();
  const prov = {};
  let total = 0;
  const hitung = (sheet, kolProv, kolTampil) => {
    const n = sheet ? sheet.getLastRow() - 1 : 0;
    if (n <= 0) return;
    const lebar = Math.max(kolProv, kolTampil || 0);
    sheet.getRange(2, 1, n, lebar).getValues().forEach(r => {
      if (kolTampil && String(r[kolTampil - 1]).toUpperCase() === 'TIDAK') return;
      total++;
      const p = String(r[kolProv - 1] || '').trim();
      if (p) prov[p] = (prov[p] || 0) + 1;
    });
  };
  hitung(ss.getSheetByName(SHEET_NAME), 11);
  hitung(tab_(ss, 'kata'), 4, 6);
  hitung(tab_(ss, 'dana'), 8);
  hitung(tab_(ss, 'danaKlaim'), 8);
  const top = o => Object.keys(o).map(k => ({nama: k, jumlah: o[k]})).sort((a, b) => b.jumlah - a.jumlah).slice(0, 10);
  const out = {ok: true, road: {current: total + (Number(cfg.road_tambahan) || 0), target: Number(cfg.road_target) || 100000}, kota: [], provinsi: top(prov), diperbarui: isoWib_(Date.now())};
  c.put('stats', JSON.stringify(out), 300);
  return out;
}

/* ===================== Satu Kata ===================== */

// Daftar dasar kata kasar/tidak pantas (bentuk dasar; pencocokan juga menangkap imbuhan sederhana).
const KATA_KASAR = ['anjing', 'anjir', 'anjay', 'babi', 'bangsat', 'bajingan', 'brengsek', 'kampret', 'kontol', 'memek', 'ngentot', 'entot', 'jancuk', 'jancok', 'cuk', 'asu', 'tai', 'taik', 'goblok', 'goblog', 'tolol', 'bego', 'idiot', 'kafir', 'pelacur', 'lonte', 'perek', 'pepek', 'jembut', 'titit', 'peler', 'setan', 'iblis', 'bodoh', 'sialan', 'keparat', 'fuck', 'shit', 'bitch', 'porn', 'bokep', 'sange', 'mesum', 'judi', 'slot', 'gacor', 'togel'];
function kataDiblokir_(k, cfg) {
  const ekstra = String(cfg.kata_blokir || '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean);
  return KATA_KASAR.concat(ekstra).some(b => k === b || (b.length >= 4 && k.indexOf(b) >= 0));
}
// Nama publik: nama depan + inisial nama kedua (mis. "Fauzan R."). Email tidak pernah ditampilkan.
function namaTampil_(nama) {
  const k = String(nama || '').trim().split(/\s+/).filter(Boolean);
  if (!k.length) return 'Sahabat YCS';
  const besar = w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  return besar(k[0]).slice(0, 20) + (k[1] ? ' ' + k[1].charAt(0).toUpperCase() + '.' : '');
}
function entriKata_(r) {
  const m = Number(r[10]);
  return {n: namaTampil_(r[6]), k: String(r[2] || ''), p: String(r[3] || ''), m: m >= 1 && m <= MAKS_KARAKTER ? m : 0};
}
// Satu Kata = satu orang: wajib identitas (seperti twibbon dulu) + klik saluran WhatsApp; satu email satu kata.
function kataKirim_(p) {
  const cfg = bacaPengaturan_();
  const kata = teks_(p.kata, 30).toLowerCase().replace(/[^a-z\u00c0-\u024f-]/g, '');
  const nama = teks_(p.nama, 60), sekolah = teks_(p.sekolah, 100);
  // Identitas: email ATAU nomor WhatsApp (salah satu wajib). 1 email / 1 nomor = 1 warga.
  const emailMentah = teks_(p.email, 254).toLowerCase();
  const email = emailValid_(emailMentah) ? emailMentah : '';
  const wa = waNorm_(p.wa) || (email ? '' : waNorm_(p.email));
  const prov = teks_(p.provinsi, 40), ref = teks_(p.ref, 40).replace(/[^\w-]/g, '');
  if (!/^[a-z\u00c0-\u024f-]{2,20}$/.test(kata) || /\s/.test(teks_(p.kata, 30)) || nama.length < 2 || sekolah.length < 2 || (!email && !wa) || !prov || p.channelClicked !== true || p.consent !== true || !/^[a-f0-9-]{36}$/i.test(p.requestId || '') || p.website) return {ok: false, error: 'validation'};
  // Karakter baju adat pilihan (1..MAKS_KARAKTER) wajib.
  const karakter = Number(p.karakter);
  if (!(karakter >= 1 && karakter <= MAKS_KARAKTER && Math.floor(karakter) === karakter)) return {ok: false, error: 'validation'};
  if (kataDiblokir_(kata, cfg)) return {ok: false, error: 'kata_ditolak'};
  if (namaTampil_(nama).toLowerCase().split(/[\s.]+/).some(w => w.length > 1 && KATA_KASAR.indexOf(w) >= 0)) return {ok: false, error: 'nama_ditolak'};
  if (batasKirim_('kata', p, 10)) return {ok: false, error: 'terlalu_banyak'};
  return kunci_(LockService.getScriptLock(), () => {
    const sheet = tab_(ss_(), 'kata');
    const last = sheet.getLastRow();
    if (last > 1) {
      const dup = sheet.getRange(2, 2, last - 1, 1).createTextFinder(p.requestId).matchEntireCell(true).findNext()
        || (email && sheet.getRange(2, 9, last - 1, 1).createTextFinder(email).matchEntireCell(true).matchCase(false).findNext())
        || (wa && sheet.getRange(2, 12, last - 1, 1).createTextFinder("'" + wa).matchEntireCell(true).findNext())
        || (wa && sheet.getRange(2, 12, last - 1, 1).createTextFinder(wa).matchEntireCell(true).findNext());
      if (dup) return {ok: true, sudah: true, entri: entriKata_(sheet.getRange(dup.getRow(), 1, 1, 11).getValues()[0])};
    }
    const baris = [teksWib_(Date.now()), p.requestId, kata, cleanCell_(prov), ref || 'web', 'YA', cleanCell_(nama), cleanCell_(sekolah), cleanCell_(email), 'Ya', karakter, wa ? "'" + wa : ''];
    sheet.appendRow(baris);
    cache_().remove('kata');
    return {ok: true, entri: entriKata_(baris)};
  });
}
function kataPublik_() {
  const c = cache_();
  const simpan = c.get('kata');
  if (simpan) return JSON.parse(simpan);
  const sheet = tab_(ss_(), 'kata');
  const n = sheet.getLastRow() - 1;
  const hit = {};
  let total = 0;
  const orang = [];
  if (n > 0) sheet.getRange(2, 1, n, 11).getValues().forEach(r => {
    if (String(r[5]).toUpperCase() === 'TIDAK') return;
    const k = String(r[2] || '').trim().toLowerCase();
    if (!k) return;
    total++;
    hit[k] = (hit[k] || 0) + 1;
    const e = entriKata_(r);
    orang.push([e.n, e.k, e.p, e.m]);
  });
  const kata = Object.keys(hit).map(k => [k, hit[k]]).sort((a, b) => b[1] - a[1]).slice(0, 150);
  // Seluruh warga (terbaru lebih dulu, hingga 60.000). Server Node (server/plaza.cjs) memilih yang digambar di plaza
  // secara bergilir; duta (server/duta.cjs) & warga pembuka (server/dummy.cjs) ditambahkan di sana.
  const out = {ok: true, total: total, kata: kata, orang: orang.reverse().slice(0, 60000), diperbarui: isoWib_(Date.now())};
  try { c.put('kata', JSON.stringify(out), 60); } catch (e) { /* lebih dari batas cache: dilayani dari CDN */ }
  return out;
}
function urlFoto_(u) {
  u = String(u || '').trim();
  const m = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{20,})/);
  return m ? 'https://lh3.googleusercontent.com/d/' + m[1] + '=w480' : (/^https:\/\//.test(u) ? u : '');
}
// Finalis hanya dikirim setelah waktu_pengumuman (jam server), walau endpoint dipanggil langsung.
function reveal_() {
  const cfg = bacaPengaturan_();
  const umum = waktu_(cfg.waktu_pengumuman);
  if (isNaN(umum) || Date.now() < umum) return {ok: false, error: 'belum_waktunya', buka: isNaN(umum) ? null : isoWib_(umum)};
  const c = cache_();
  const simpan = c.get('reveal');
  if (simpan) return JSON.parse(simpan);
  const finalis = baris_(tab_(ss_(), 'finalis'), 7).filter(r => r[0] && (r[6] === '' || ya_(r[6]))).map(r => ({
    nama: String(r[0]).trim(), sekolah: String(r[1]).trim(), kota: String(r[2]).trim(), provinsi: String(r[3]).trim(),
    jalur: /golden/i.test(r[4]) ? 'Golden Buzzer' : 'Seleksi Umum', foto: urlFoto_(r[5])
  }));
  const out = {ok: true, finalis: finalis, dirilis: isoWib_(umum)};
  c.put('reveal', JSON.stringify(out), 120);
  return out;
}

/* ===================== Klaim wildcard ===================== */

function cariKode_(sheet, kode) {
  if (sheet.getLastRow() < 2) return null;
  const f = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).createTextFinder(kode).matchEntireCell(true).matchCase(false).findNext();
  return f ? f.getRow() : null;
}
function samarkanEmail_(e) {
  const p = e.split('@');
  return p[0].slice(0, 2) + '•••@' + p[1];
}
function klaim_(p, verifikasi) {
  const cfg = bacaPengaturan_();
  const umum = waktu_(cfg.waktu_pengumuman);
  if (!ya_(cfg.klaim_aktif)) return {ok: false, error: 'nonaktif'};
  if (isNaN(umum) || Date.now() < umum) return {ok: false, error: 'belum_waktunya', buka: isNaN(umum) ? null : isoWib_(umum)};
  const kode = teks_(p.kode, 16).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const email = teks_(p.email, 254).toLowerCase();
  if (kode.length !== 8 || !emailValid_(email)) return {ok: false, error: 'validation'};
  if (terblokir_('klaim', p, 5)) return {ok: false, error: 'terlalu_banyak'};
  return kunci_(LockService.getScriptLock(), () => {
    const sheet = tab_(ss_(), 'kode');
    const row = cariKode_(sheet, kode);
    const data = row ? sheet.getRange(row, 1, 1, 8).getValues()[0] : null;
    if (!data || String(data[1]).trim().toLowerCase() !== email) {
      if (data) sheet.getRange(row, 7).setValue((Number(data[6]) || 0) + 1);
      catatGagal_('klaim', p);
      return {ok: false, error: 'tidak_cocok'};
    }
    const batasKode = waktu_(data[4]);
    const batas = isNaN(batasKode) ? waktu_(cfg.klaim_berlaku_hingga) : batasKode;
    let status = String(data[3]).trim().toLowerCase();
    const sudah = status === STATUS_KODE.sudah;
    if (!sudah && (status === STATUS_KODE.hangus || (!isNaN(batas) && Date.now() > batas))) {
      if (status !== STATUS_KODE.hangus) sheet.getRange(row, 4).setValue(STATUS_KODE.hangus);
      return {ok: false, error: 'hangus', berlaku: isNaN(batas) ? null : isoWib_(batas)};
    }
    const info = {ok: true, kode: kode, email: samarkanEmail_(email), nama: String(data[2] || '').trim().split(' ')[0], berlaku: isNaN(batas) ? null : isoWib_(batas), event: {nama: cfg.nama_event || '', link: cfg.link_event || ''}};
    const wk = waktu_(data[5]);
    if (sudah) return Object.assign(info, {status: 'sudah', waktuKlaim: isNaN(wk) ? null : isoWib_(wk)});
    if (!verifikasi) return Object.assign(info, {status: 'siap'});
    sheet.getRange(row, 4, 1, 3).setValues([[STATUS_KODE.sudah, teksWib_(Date.now()), data[6] || 0]]);
    return Object.assign(info, {status: 'aktif', waktuKlaim: isoWib_(Date.now())});
  });
}

/* ===================== Dana Kaget (MRKT-102) ===================== */
// Alur: isi Festival Satu Kata dulu (identitas: nama, sekolah, provinsi, email/WA) → di Dana Kaget cukup isi
// nomor DANA + nomor HP + kode. Tiap kode punya dana sendiri (mis. Rp500.000) yang dibagi acak antara Min dan Maks
// per orang; nominal langsung tampil. Kode yang dananya habis menjawab "habis" — form tetap terbuka untuk kode lain.
// 1 identitas festival = 1 hadiah per kode (nomor DANA & nomor HP juga hanya sekali per kode).

// Nomor HP / DANA Indonesia → "08…" (kosong bila tidak valid).
function hpNorm_(v) {
  const n = waNorm_(v);
  return n ? '0' + n.slice(2) : '';
}
function kodeDana_(v) {
  return teks_(v, 40).toUpperCase().replace(/\s+/g, '');
}
const kodeDanaValid_ = k => /^[A-Z0-9][A-Z0-9-]{2,19}$/.test(k);
// Kode sendiri yang isinya tepat 8 huruf/angka (selain pola YCS-XXXXX) dianggap kode tiket wildcard oleh kotak
// "Masukkan kode" di beranda → ditolak saat dibuat agar peserta tidak diarahkan ke halaman yang salah.
const kodeDanaBentrok_ = k => k.replace(/[^A-Z0-9]/g, '').length === 8 && !/^YCS-?[A-Z0-9]{5}$/.test(k);
function rp_(v) { return Math.max(0, Math.floor(Number(String(v == null ? '' : v).replace(/[^\d]/g, '')) || 0)); }
// Warga festival dari email / nomor WA yang dipakai saat mengisi Satu Kata.
function cariWarga_(ss, kontak) {
  const raw = teks_(kontak, 254).toLowerCase();
  const email = emailValid_(raw) ? raw : '';
  const wa = email ? '' : waNorm_(raw);
  if (!email && !wa) return null;
  const sheet = tab_(ss, 'kata');
  const last = sheet.getLastRow();
  if (last < 2) return null;
  const f = email ? sheet.getRange(2, 9, last - 1, 1).createTextFinder(email).matchEntireCell(true).matchCase(false).findNext()
    : (sheet.getRange(2, 12, last - 1, 1).createTextFinder("'" + wa).matchEntireCell(true).findNext() || sheet.getRange(2, 12, last - 1, 1).createTextFinder(wa).matchEntireCell(true).findNext());
  if (!f) return null;
  const r = sheet.getRange(f.getRow(), 1, 1, 12).getValues()[0];
  return {kunci: email || wa, nama: String(r[6] || '').trim(), sekolah: String(r[7] || '').trim(), provinsi: String(r[3] || '').trim(), tampil: namaTampil_(r[6])};
}
function cariKodeDana_(sheet, kode) {
  const last = sheet.getLastRow();
  if (last < 2) return null;
  const f = sheet.getRange(2, 1, last - 1, 1).createTextFinder(kode).matchEntireCell(true).matchCase(false).findNext();
  return f ? f.getRow() : null;
}
// Nominal acak kelipatan Rp1.000 (bila memungkinkan) antara min dan min(maks, sisa). Bila sisanya setelah ini
// tidak cukup untuk orang berikutnya (< min) dan masih muat di maks, sisa itu ikut diberikan agar dana habis tuntas.
function undiNominal_(sisa, min, maks) {
  const atas = Math.min(maks, sisa);
  if (sisa <= 0 || atas < min) return 0;
  const langkah = min % 1000 === 0 && atas - min >= 1000 ? 1000 : 1;
  const n = Math.floor((atas - min) / langkah);
  let x = min + Math.floor(Math.random() * (n + 1)) * langkah;
  if (sisa - x < min && sisa <= maks) x = sisa;
  return x;
}
function papanDana_(ss, kode, batas) {
  return baris_(tab_(ss, 'danaKlaim'), 8).filter(r => String(r[2]).toUpperCase() === kode)
    .map(r => ({n: namaTampil_(r[5]), p: String(r[7] || ''), rp: Number(r[4]) || 0, t: waktu_(r[0])}))
    .sort((a, b) => b.rp - a.rp || a.t - b.t).slice(0, batas || 10).map(x => ({n: x.n, p: x.p, rp: x.rp}));
}
// Kode tanpa label → "Dana Kaget 02/12 11.05" (dari waktu dibuat) agar tab papan tidak kembar.
function labelBawaan_(dibuat) {
  const t = waktu_(dibuat);
  if (isNaN(t)) return 'Dana Kaget';
  const m = /^\d{4}-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(teksWib_(t));
  return m ? 'Dana Kaget ' + m[2] + '/' + m[1] + ' ' + m[3] + '.' + m[4] : 'Dana Kaget';
}
function infoKode_(r) {
  const total = Number(r[2]) || 0, terbagi = Number(r[5]) || 0, min = Number(r[3]) || 0;
  return {label: String(r[1] || '').trim() || labelBawaan_(r[8]), total: total, terbagi: terbagi, sisa: Math.max(0, total - terbagi), penerima: Number(r[6]) || 0, habis: total - terbagi < min || total - terbagi <= 0};
}
function dana_(p) {
  const cfg = bacaPengaturan_();
  if (!ya_(cfg.dana_aktif)) return {ok: false, error: 'nonaktif'};
  const ss = ss_();
  if (p.aksi === 'dana-cek') {
    if (terblokir_('dana-cek', p, 20)) return {ok: false, error: 'terlalu_banyak'};
    const w = cariWarga_(ss, p.kontak);
    if (!w) { catatGagal_('dana-cek', p); return {ok: false, error: 'belum_festival'}; }
    return {ok: true, nama: w.tampil, provinsi: w.provinsi};
  }
  const kode = kodeDana_(p.kodeAkses);
  const dana = hpNorm_(p.danaNomor), hp = hpNorm_(p.hp), ref = teks_(p.ref, 40).replace(/[^\w-]/g, '');
  if (!kode || !dana || !hp || !/^[a-f0-9-]{36}$/i.test(p.requestId || '') || p.consent !== true || p.website) return {ok: false, error: 'validation'};
  if (terblokir_('dana', p, 10)) return {ok: false, error: 'terlalu_banyak'};
  const w = cariWarga_(ss, p.kontak);
  if (!w) return {ok: false, error: 'belum_festival'};
  return kunci_(LockService.getScriptLock(), () => {
    const kodeSheet = tab_(ss, 'danaKode');
    const row = kodeDanaValid_(kode) ? cariKodeDana_(kodeSheet, kode) : null;
    const data = row ? kodeSheet.getRange(row, 1, 1, 10).getValues()[0] : null;
    if (!data || String(data[7]).toLowerCase() === 'nonaktif') { catatGagal_('dana', p); return {ok: false, error: 'kode_salah'}; }
    const kodeAsli = String(data[0]).toUpperCase();
    const info = infoKode_(data);
    const klaim = tab_(ss, 'danaKlaim');
    const rows = baris_(klaim, 14);
    const lama = rows.find(r => r[1] === p.requestId);
    if (lama) return {ok: true, duplicate: true, nominal: Number(lama[4]) || 0, label: info.label, papan: papanDana_(ss, kodeAsli)};
    const sudah = rows.find(r => String(r[2]).toUpperCase() === kodeAsli && (String(r[8]).replace(/^'/, '').toLowerCase() === w.kunci || String(r[9]).replace(/^'/, '') === dana || String(r[10]).replace(/^'/, '') === hp));
    // 1 perangkat = 1 hadiah per kode: ganti identitas ("Bukan kamu?") atau nomor lain di HP yang sama tetap ditolak.
    const alat = p.perangkat ? hash_('dk:' + teks_(String(p.perangkat), 80)) : '';
    const sudahAlat = !sudah && alat && rows.find(r => String(r[2]).toUpperCase() === kodeAsli && String(r[13]) === alat);
    if (sudahAlat) return {ok: false, error: 'perangkat_sudah', label: info.label, papan: papanDana_(ss, kodeAsli)};
    if (sudah) return {ok: false, error: 'sudah_klaim', nominal: Number(sudah[4]) || 0, label: info.label, papan: papanDana_(ss, kodeAsli)};
    const nominal = undiNominal_(info.sisa, Number(data[3]) || 0, Number(data[4]) || 0);
    if (!nominal) return {ok: false, error: 'habis', label: info.label, papan: papanDana_(ss, kodeAsli)};
    kodeSheet.getRange(row, 6, 1, 2).setValues([[info.terbagi + nominal, info.penerima + 1]]);
    klaim.appendRow([teksWib_(Date.now()), p.requestId, kodeAsli, cleanCell_(info.label), nominal, cleanCell_(w.nama), cleanCell_(w.sekolah), cleanCell_(w.provinsi), /^\d+$/.test(w.kunci) ? "'" + w.kunci : w.kunci, "'" + dana, "'" + hp, 'belum', ref || 'web', alat]);
    cache_().removeAll(['danaPapan', 'stats']);
    // Peringkat nyata di kode ini (1 = nominal terbesar) untuk ditampilkan ke pemenang.
    const sekode = rows.filter(r => String(r[2]).toUpperCase() === kodeAsli);
    const peringkat = 1 + sekode.filter(r => (Number(r[4]) || 0) > nominal).length;
    return {ok: true, nominal: nominal, label: info.label, nama: w.tampil, peringkat: peringkat, penerima: sekode.length + 1, papan: papanDana_(ss, kodeAsli)};
  });
}
// Papan publik: kode terbaru (maks 3) beserta pemenang terbesarnya. Kode tidak pernah dikirim, hanya labelnya.
function danaPublik_() {
  const c = cache_();
  const simpan = c.get('danaPapan');
  if (simpan) return JSON.parse(simpan);
  const ss = ss_();
  const kode = baris_(tab_(ss, 'danaKode'), 10).filter(r => r[0] && Number(r[6]) > 0)
    .sort((a, b) => (waktu_(b[8]) || 0) - (waktu_(a[8]) || 0)).slice(0, 3);
  // Pemenang terbaru lintas kode (asli, untuk ticker "baru saja dapat").
  const terbaru = baris_(tab_(ss, 'danaKlaim'), 8).slice(-8).reverse().map(r => ({n: namaTampil_(r[5]), p: String(r[7] || ''), rp: Number(r[4]) || 0, t: isNaN(waktu_(r[0])) ? null : isoWib_(waktu_(r[0]))}));
  const out = {ok: true, // Total & sisa dana tidak dipublikasikan (hanya yang sudah dibagikan + jumlah penerima).
    putaran: kode.map(r => { const i = infoKode_(r); return {label: i.label, terbagi: i.terbagi, penerima: i.penerima, habis: i.habis, pemenang: papanDana_(ss, String(r[0]).toUpperCase(), 10)}; }), terbaru: terbaru, diperbarui: isoWib_(Date.now())};
  c.put('danaPapan', JSON.stringify(out), 15);
  return out;
}
// Admin: daftar kode + klaim terbaru, buat kode, ubah status kode, tandai klaim sudah dibayar.
function adminDana_(p, ss) {
  const kodeSheet = tab_(ss, 'danaKode'), klaim = tab_(ss, 'danaKlaim');
  const ubah = () => cache_().removeAll(['danaPapan', 'stats']);
  if (p.sub === 'buat') {
    const total = rp_(p.total), min = rp_(p.min), maks = rp_(p.maks);
    let kode = kodeDana_(p.kode);
    if (!(total >= 1000 && total <= 1e9 && min >= 1 && maks >= min && maks <= total)) return {ok: false, error: 'nominal_tidak_valid'};
    if (kode && !kodeDanaValid_(kode)) return {ok: false, error: 'kode_tidak_valid'};
    if (kode && kodeDanaBentrok_(kode)) return {ok: false, error: 'kode_bentrok'};
    return kunci_(LockService.getScriptLock(), () => {
      if (kode && cariKodeDana_(kodeSheet, kode)) return {ok: false, error: 'kode_sudah_ada'};
      if (!kode) { do { kode = 'YCS-' + acak_(5); } while (cariKodeDana_(kodeSheet, kode)); }
      kodeSheet.appendRow([kode, cleanCell_(teks_(p.label, 60)), total, min, maks, 0, 0, 'aktif', teksWib_(Date.now()), cleanCell_(teks_(p.catatan, 200))]);
      ubah();
      logAdmin_('buat kode Dana Kaget', kode + ' Rp' + total + ' (' + min + '–' + maks + ')');
      return {ok: true, kode: kode};
    });
  }
  if (p.sub === 'status') {
    const row = cariKodeDana_(kodeSheet, kodeDana_(p.kode));
    if (!row) return {ok: false, error: 'validation'};
    kodeSheet.getRange(row, 8).setValue(p.aktif ? 'aktif' : 'nonaktif');
    ubah();
    logAdmin_('status kode Dana Kaget', kodeDana_(p.kode) + ' → ' + (p.aktif ? 'aktif' : 'nonaktif'));
    return {ok: true};
  }
  if (p.sub === 'bayar') {
    const last = klaim.getLastRow();
    const f = last > 1 && /^[a-f0-9-]{36}$/i.test(p.id || '') ? klaim.getRange(2, 2, last - 1, 1).createTextFinder(p.id).matchEntireCell(true).findNext() : null;
    if (!f) return {ok: false, error: 'validation'};
    klaim.getRange(f.getRow(), 12).setValue(p.dibayar ? 'sudah' : 'belum');
    logAdmin_('bayar Dana Kaget', p.id + ' → ' + (p.dibayar ? 'sudah' : 'belum'));
    return {ok: true};
  }
  // MRKT-139: hapus klaim (mis. uji coba). Nominal & jumlah penerima kode dikembalikan; tab ditulis ulang tanpa baris itu.
  if (p.sub === 'hapus') {
    if (!/^[a-f0-9-]{36}$/i.test(p.id || '')) return {ok: false, error: 'validation'};
    return kunci_(LockService.getScriptLock(), () => {
      const w = KOLOM.danaKlaim.length, rows = baris_(klaim, w);
      const i = rows.findIndex(r => String(r[1]) === p.id);
      if (i < 0) return {ok: false, error: 'validation'};
      const r = rows[i], sisa = rows.filter((_, j) => j !== i).map(x => x.map(v => v instanceof Date ? teksWib_(v.getTime()) : v));
      klaim.getRange(2, 1, rows.length, w).clearContent();
      if (sisa.length) klaim.getRange(2, 1, sisa.length, w).setNumberFormat('@').setValues(sisa);
      const kr = cariKodeDana_(kodeSheet, String(r[2]).toUpperCase());
      if (kr) {
        const k = kodeSheet.getRange(kr, 6, 1, 2).getValues()[0];
        kodeSheet.getRange(kr, 6, 1, 2).setValues([[Math.max(0, (Number(k[0]) || 0) - (Number(r[4]) || 0)), Math.max(0, (Number(k[1]) || 0) - 1)]]);
      }
      ubah();
      logAdmin_('hapus klaim Dana Kaget', String(r[2]) + ' · ' + String(r[5]) + ' · Rp' + (Number(r[4]) || 0));
      return {ok: true};
    });
  }
  const kode = baris_(kodeSheet, 10).filter(r => r[0]).map(r => Object.assign(infoKode_(r), {kode: String(r[0]), min: Number(r[3]) || 0, maks: Number(r[4]) || 0, status: String(r[7] || 'aktif'), dibuat: String(r[8] instanceof Date ? teksWib_(r[8].getTime()) : r[8] || '')})).reverse();
  const klaimTerbaru = baris_(klaim, 13).slice(-300).reverse().map(r => ({waktu: String(r[0] instanceof Date ? teksWib_(r[0].getTime()) : r[0]), id: String(r[1]), kode: String(r[2]), nominal: Number(r[4]) || 0, nama: String(r[5]), sekolah: String(r[6]), provinsi: String(r[7]), dana: String(r[9]).replace(/^'/, ''), hp: String(r[10]).replace(/^'/, ''), bayar: String(r[11] || 'belum')}));
  return {ok: true, kode: kode, klaim: klaimTerbaru, totalKlaim: Math.max(0, klaim.getLastRow() - 1)};
}

/* ===================== Survei ===================== */

function pilihan_(v, daftar, maks) {
  const arr = (Array.isArray(v) ? v : [v]).filter(x => daftar.indexOf(x) >= 0);
  return arr.filter((x, i) => arr.indexOf(x) === i).slice(0, maks);
}
function survei_(p) {
  const cfg = bacaPengaturan_();
  const buka = isNaN(waktu_(cfg.survei_buka)) ? waktu_(cfg.waktu_pengumuman) : waktu_(cfg.survei_buka);
  if (!ya_(cfg.survei_aktif)) return {ok: false, error: 'nonaktif'};
  if (!isNaN(buka) && Date.now() < buka) return {ok: false, error: 'belum_waktunya', buka: isoWib_(buka)};
  const dest = pilihan_(p.destinasi, SURVEI_DESTINASI, 3), keg = pilihan_(p.kegiatan, SURVEI_KEGIATAN, 2);
  const kapan = pilihan_(p.waktu, SURVEI_WAKTU, 1), status = pilihan_(p.status, SURVEI_STATUS, 1);
  const prov = teks_(p.provinsi, 40), impian = teks_(p.impian, 80), email = teks_(p.email, 254).toLowerCase();
  const ref = teks_(p.ref, 40).replace(/[^\w-]/g, '');
  if (!dest.length || !keg.length || !kapan.length || !status.length || !prov || (email && !emailValid_(email)) || !/^[a-f0-9-]{36}$/i.test(p.requestId || '') || p.website) return {ok: false, error: 'validation'};
  if (batasKirim_('survei', p, 5)) return {ok: false, error: 'terlalu_banyak'};
  return kunci_(LockService.getScriptLock(), () => {
    const sheet = tab_(ss_(), 'survei');
    if (sheet.getLastRow() > 1 && sheet.getRange(2, 2, sheet.getLastRow() - 1, 1).createTextFinder(p.requestId).matchEntireCell(true).findNext()) return {ok: true, duplicate: true};
    sheet.appendRow([teksWib_(Date.now()), p.requestId, dest.join(', '), keg.join(', '), kapan[0], status[0], cleanCell_(prov), cleanCell_(impian), cleanCell_(email), ref || 'web']);
    return {ok: true};
  });
}

/* ===================== Admin ===================== */

function aturSandi_(sandi) {
  const garam = Utilities.getUuid();
  PropertiesService.getScriptProperties().setProperty('ADMIN_HASH', garam + ':' + regangkan_(garam, sandi));
}
function regangkan_(garam, sandi) {
  let h = garam + sandi;
  for (let i = 0; i < 300; i++) h = hash_(h + garam);
  return h;
}
function cekSandi_(sandi) {
  const simpan = PropertiesService.getScriptProperties().getProperty('ADMIN_HASH') || '';
  const i = simpan.indexOf(':');
  return i > 0 && typeof sandi === 'string' && sandi.length >= 8 && regangkan_(simpan.slice(0, i), sandi) === simpan.slice(i + 1);
}
function logAdmin_(aksi, detail) {
  try { tab_(ss_(), 'log').appendRow([teksWib_(Date.now()), aksi, String(detail || '').slice(0, 500)]); } catch (e) { console.error(e.message); }
}
const EKSPOR = {
  twibbon: () => [SHEET_NAME, HEADERS.length],
  kode: () => [TAB.kode, KOLOM.kode.length],
  dana: () => [TAB.dana, KOLOM.dana.length],
  danaKlaim: () => [TAB.danaKlaim, KOLOM.danaKlaim.length],
  danaKode: () => [TAB.danaKode, KOLOM.danaKode.length],
  survei: () => [TAB.survei, KOLOM.survei.length],
  finalis: () => [TAB.finalis, KOLOM.finalis.length],
  kata: () => [TAB.kata, KOLOM.kata.length],
  tiket: () => [TAB.tiket, KOLOM.tiket.length],
  hasil: () => [TAB.hasil, KOLOM.hasil.length],
  top: () => [TAB.top, KOLOM.top.length],
  blast: () => [TAB.blast, KOLOM.blast.length]
};
function hitungStatus_(ss) {
  const kode = {total: 0, belum: 0, sudah: 0, hangus: 0};
  baris_(tab_(ss, 'kode'), 4).forEach(r => {
    if (!r[0]) return;
    kode.total++;
    const s = String(r[3]).toLowerCase();
    if (s === STATUS_KODE.sudah) kode.sudah++; else if (s === STATUS_KODE.hangus) kode.hangus++; else kode.belum++;
  });
  return kode;
}
function ringkasanAdmin_() {
  const ss = ss_();
  const cfg = bacaPengaturan_();
  const tw = ss.getSheetByName(SHEET_NAME);
  const n = tw ? tw.getLastRow() - 1 : 0;
  const sumber = {};
  let hariIni = 0;
  const awalHari = Math.floor((Date.now() + WIB) / 86400000) * 86400000 - WIB;
  if (n > 0) {
    tw.getRange(2, 1, n, 9).getValues().forEach(r => {
      const s = String(r[8] || '(tanpa sumber)');
      sumber[s] = (sumber[s] || 0) + 1;
      if (r[0] instanceof Date && r[0].getTime() >= awalHari) hariIni++;
    });
  }
  const kt = tab_(ss, 'kata'), nk = kt.getLastRow() - 1, sumberKata = {};
  let kataHariIni = 0;
  if (nk > 0) kt.getRange(2, 1, nk, 5).getValues().forEach(r => {
    const s = String(r[4] || 'web');
    sumberKata[s] = (sumberKata[s] || 0) + 1;
    if (waktu_(r[0]) >= awalHari) kataHariIni++;
  });
  return {
    kata: {total: Math.max(0, nk), hariIni: kataHariIni, sumber: Object.keys(sumberKata).map(k => ({nama: k, jumlah: sumberKata[k]})).sort((a, b) => b.jumlah - a.jumlah).slice(0, 15)},
    twibbon: {total: Math.max(0, n), hariIni: hariIni, sumber: Object.keys(sumber).map(k => ({nama: k, jumlah: sumber[k]})).sort((a, b) => b.jumlah - a.jumlah).slice(0, 15)},
    klaim: hitungStatus_(ss),
    dana: hitungDana_(ss),
    survei: Math.max(0, tab_(ss, 'survei').getLastRow() - 1),
    finalis: baris_(tab_(ss, 'finalis'), 1).filter(r => r[0]).length
  };
}
function impor_(p) {
  const jenis = p.jenis, baris = Array.isArray(p.baris) ? p.baris : [];
  if (['finalis', 'kode'].indexOf(jenis) < 0 || baris.length < 2 || baris.length > 20001) return {ok: false, error: 'validation'};
  const kepala = baris[0].map(h => String(h).trim().toLowerCase());
  const kol = nama => kepala.findIndex(h => nama.some(n => h.indexOf(n) === 0));
  const ss = ss_();
  const sheet = tab_(ss, jenis);
  const lebar = KOLOM[jenis].length;
  let isi;
  if (jenis === 'finalis') {
    const i = {nama: kol(['nama']), sekolah: kol(['sekolah', 'asal']), kota: kol(['kota', 'kab', 'daerah']), prov: kol(['prov']), jalur: kol(['jalur']), foto: kol(['foto', 'gambar', 'url'])};
    if (i.nama < 0) return {ok: false, error: 'kolom_nama'};
    isi = baris.slice(1).filter(r => teks_(String(r[i.nama] || ''), 80)).map(r => {
      const g = k => i[k] < 0 ? '' : cleanCell_(teks_(String(r[i[k]] || ''), 300));
      return [g('nama'), g('sekolah'), g('kota'), g('prov'), /golden/i.test(g('jalur')) ? 'Golden Buzzer' : 'Seleksi Umum', g('foto'), 'YA'];
    });
    // Nama + sekolah yang sama dianggap orang yang sama: dilewati (impor ulang file yang sama tidak menggandakan data).
    const kunciF = r => String(r[0]).trim().toLowerCase().replace(/\s+/g, ' ') + '|' + String(r[1]).trim().toLowerCase().replace(/\s+/g, ' ');
    const adaF = {};
    if (p.mode !== 'ganti') baris_(sheet, 2).forEach(r => { if (r[0]) adaF[kunciF(r)] = 1; });
    isi = isi.filter(r => { const k = kunciF(r); if (adaF[k]) return false; adaF[k] = 1; return true; });
  } else {
    const i = {kode: kol(['kode']), email: kol(['email', 'e-mail', 'surel']), nama: kol(['nama']), berlaku: kol(['berlaku', 'kedaluwarsa', 'expired'])};
    if (i.email < 0) return {ok: false, error: 'kolom_email'};
    const lama = {};
    baris_(sheet, 2).forEach(r => { lama[String(r[0]).toUpperCase()] = 1; lama['@' + String(r[1]).toLowerCase()] = 1; });
    isi = [];
    baris.slice(1).forEach(r => {
      const email = teks_(String(r[i.email] || ''), 254).toLowerCase();
      if (!emailValid_(email) || (p.mode !== 'ganti' && lama['@' + email])) return;
      let kode = i.kode < 0 ? '' : teks_(String(r[i.kode] || ''), 16).toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (kode.length !== 8 || lama[kode]) { do { kode = acak_(8); } while (lama[kode]); }
      lama[kode] = 1; lama['@' + email] = 1;
      const berlaku = i.berlaku < 0 ? NaN : waktu_(r[i.berlaku]);
      isi.push([kode, email, i.nama < 0 ? '' : cleanCell_(teks_(String(r[i.nama] || ''), 80)), STATUS_KODE.belum, isNaN(berlaku) ? '' : teksWib_(berlaku), '', 0, '']);
    });
  }
  return kunci_(LockService.getScriptLock(), () => {
    if (p.mode === 'ganti' && sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, lebar).clearContent();
    if (isi.length) sheet.getRange(sheet.getLastRow() + 1, 1, isi.length, lebar).setNumberFormat('@').setValues(isi);
    cache_().remove('reveal'); cache_().remove('kata');
    logAdmin_('impor ' + jenis, (p.mode === 'ganti' ? 'ganti, ' : 'tambah, ') + isi.length + ' baris');
    return {ok: true, jumlah: isi.length, dilewati: baris.length - 1 - isi.length};
  });
}
function admin_(p) {
  const c = cache_();
  if (p.aksi === 'admin-login') {
    if (Number(c.get('admin:gagal') || 0) >= 10) return {ok: false, error: 'terlalu_banyak'};
    if (!cekSandi_(p.sandi)) { c.put('admin:gagal', String(Number(c.get('admin:gagal') || 0) + 1), 900); return {ok: false, error: 'sandi_salah'}; }
    const token = Utilities.getUuid() + Utilities.getUuid();
    c.put('adm:' + hash_(token), '1', 21600);
    logAdmin_('login', '');
    return {ok: true, token: token, berlakuDetik: 21600};
  }
  if (typeof p.token !== 'string' || p.token.length < 40 || !c.get('adm:' + hash_(p.token))) return {ok: false, error: 'sesi_habis'};
  const ss = ss_();
  switch (p.aksi) {
    case 'admin-data': {
      const cfg = bacaPengaturan_();
      return {ok: true, pengaturan: PENGATURAN.map(r => ({kunci: r[0], nilai: cfg[r[0]] == null ? '' : cfg[r[0]], keterangan: r[2]})),
        live: baris_(tab_(ss, 'live'), 7).map(r => r.map(v => v instanceof Date ? teksWib_(v.getTime()) : String(v))),
        ringkasan: ringkasanAdmin_(), sekarang: isoWib_(Date.now())};
    }
    case 'admin-simpan-pengaturan': {
      const nilai = p.nilai || {};
      const sheet = tab_(ss, 'pengaturan');
      const rows = baris_(sheet, 2);
      const salah = [];
      const tulis_ = (k, v) => {
        const i = rows.findIndex(r => r[0] === k);
        if (i >= 0) sheet.getRange(i + 2, 2).setNumberFormat('@').setValue(v);
        else { sheet.appendRow([k, v, '']); rows.push([k, v]); }
      };
      Object.keys(nilai).forEach(k => {
        if (!PENGATURAN.some(r => r[0] === k)) return;
        let v = teks_(String(nilai[k]), 500);
        if (KUNCI_YA_TIDAK.indexOf(k) >= 0) v = ya_(v) ? 'YA' : 'TIDAK';
        if (KUNCI_WAKTU.indexOf(k) >= 0 && v) { const t = waktu_(v); if (isNaN(t)) { salah.push(k); return; } v = teksWib_(t); }
        // Jadwal monster di masa lalu tidak akan pernah jalan (mis. salah pilih 12:10 AM = 00.10 dini hari) → tolak.
        if (k === 'monster_waktu' && v && waktu_(v) < Date.now() - 60000) { salah.push(k); return; }
        if (KUNCI_ANGKA.indexOf(k) >= 0) { if (!/^\d{1,9}$/.test(v)) { salah.push(k); return; } }
        if (k === 'hadiah_hp_dibawa' && v && !/^\d{1,4}$/.test(v)) { salah.push(k); return; } // kosong = otomatis
        if (/^link/.test(k) && v && !/^https:\/\/\S+$/.test(v)) { salah.push(k); return; }
        if (k === 'popup_gambar' && v) { v = gambarLangsung_(v); if (!/^(https:\/\/\S+|\/api\/popup-gambar\?v=[\w-]+)$/.test(v)) { salah.push(k); return; } }
        if (k === 'popup_link' && v && !/^(https:\/\/\S+|\/[\w\-\/?=&#.%]*|#[\w-]+)$/.test(v)) { salah.push(k); return; }
        if (/^monster_/.test(k) && KUNCI_YA_TIDAK.indexOf(k) < 0 && KUNCI_WAKTU.indexOf(k) < 0) { const m = nilaiMonster_(k, v); if (m === null) { salah.push(k); return; } v = m; }
        // Tombol "Mulai sekarang": catat jam server sebagai awal event baru (id event = waktu ini, progres mulai dari nol).
        if (k === 'monster_darurat' && v === 'MULAI') tulis_('monster_mulai_manual', String(Date.now()));
        tulis_(k, v);
      });
      if (salah.length) return {ok: false, error: 'nilai_tidak_valid', kunci: salah};
      c.removeAll(['cfg', 'reveal', 'stats']);
      logAdmin_('simpan pengaturan', Object.keys(nilai).join(', '));
      return {ok: true};
    }
    case 'admin-simpan-live': {
      const rows = (Array.isArray(p.baris) ? p.baris : []).slice(0, 200).map(r => [
        teks_(String(r[0] || ''), 120), teks_(String(r[1] || ''), 30), r[2], r[3], teks_(String(r[4] || ''), 300), teks_(String(r[5] || ''), 300), ya_(r[6]) ? 'YA' : 'TIDAK'
      ]).filter(r => r[0]);
      for (const r of rows) {
        const m = waktu_(r[2]), s = waktu_(r[3]);
        if (isNaN(m) || isNaN(s) || s <= m || (r[4] && !/^https:\/\//.test(r[4])) || (r[5] && !/^https:\/\//.test(r[5]))) return {ok: false, error: 'baris_tidak_valid', judul: r[0]};
        r[2] = teksWib_(m); r[3] = teksWib_(s);
      }
      const sheet = tab_(ss, 'live');
      return kunci_(LockService.getScriptLock(), () => {
        if (sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, 7).clearContent();
        if (rows.length) sheet.getRange(2, 1, rows.length, 7).setNumberFormat('@').setValues(rows.map(r => r.map(cleanCell_)));
        c.remove('cfg');
        logAdmin_('simpan jadwal live', rows.length + ' baris');
        return {ok: true};
      });
    }
    case 'admin-dana': return adminDana_(p, ss);
    case 'admin-impor': return impor_(p);
    case 'admin-ekspor': {
      const e = EKSPOR[p.jenis];
      if (!e) return {ok: false, error: 'validation'};
      const info = e();
      const sheet = ss.getSheetByName(info[0]);
      if (!sheet) return {ok: true, header: [], baris: [], total: 0};
      const total = Math.max(0, sheet.getLastRow() - 1);
      const dari = Math.max(0, Number(p.dari) || 0), jumlah = Math.min(4000, total - dari);
      const header = sheet.getRange(1, 1, 1, info[1]).getDisplayValues()[0];
      const isi = jumlah > 0 ? sheet.getRange(2 + dari, 1, jumlah, info[1]).getDisplayValues() : [];
      if (dari === 0) logAdmin_('ekspor ' + p.jenis, total + ' baris');
      return {ok: true, header: header, baris: isi, total: total, berikutnya: dari + jumlah < total ? dari + jumlah : null};
    }
    case 'admin-ganti-sandi': {
      if (!cekSandi_(p.sandi)) return {ok: false, error: 'sandi_salah'};
      if (typeof p.sandiBaru !== 'string' || p.sandiBaru.length < 10 || p.sandiBaru.length > 100) return {ok: false, error: 'sandi_lemah'};
      aturSandi_(p.sandiBaru);
      const adm = ss.getSheetByName(TAB.admin);
      if (adm) adm.getRange('B2').setValue('(sudah diganti ' + teksWib_(Date.now()) + ' WIB)');
      logAdmin_('ganti password', '');
      return {ok: true};
    }
    case 'admin-keluar':
      c.remove('adm:' + hash_(p.token));
      return {ok: true};
  }
  return {ok: false, error: 'aksi_tidak_dikenal'};
}

/* ===================== Server data utama (Dokploy) ===================== */
// Sejak MRKT-56 data utama ada di server Dokploy (menjalankan Code.gs ini di memori). Sheet ini menjadi CADANGAN:
// - primer-ekspor: server mengambil seluruh isi Sheet saat pertama kali hidup / saat admin menekan "Ambil dari Sheet".
// - primer-terapkan: server meneruskan perubahan (tambah baris di akhir, atau ganti isi tab) beberapa detik sekali.
function hex_(bytes) { return bytes.map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join(''); }
function primerSah_(rahasia) {
  return typeof rahasia === 'string' && rahasia.length >= 32 && hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, rahasia)) === PRIMER_HASH;
}
const keSel_ = v => (v && typeof v === 'object' && '$d' in v) ? new Date(v.$d) : v;
const dariSel_ = v => v instanceof Date ? {$d: v.getTime()} : v;
function primer_(p) {
  if (!primerSah_(p.rahasia)) return {ok: false, error: 'sandi_salah'};
  const ss = ss_();
  if (p.aksi === 'primer-ekspor') {
    const tabs = ss.getSheets().filter(sh => TAB_TANPA_SINKRON.indexOf(sh.getName()) < 0).map(sh => {
      const n = sh.getLastRow(), w = sh.getLastColumn();
      return {nama: sh.getName(), baris: n && w ? sh.getRange(1, 1, n, w).getValues().map(r => r.map(dariSel_)) : []};
    });
    const pr = PropertiesService.getScriptProperties();
    const props = {};
    ['ADMIN_HASH', 'live_diisi', 'skema_versi', 'rekap_versi'].forEach(k => { const v = pr.getProperty(k); if (v != null) props[k] = v; });
    return {ok: true, tabs: tabs, props: props, waktu: Date.now()};
  }
  const hasil = [];
  return kunci_(LockService.getScriptLock(), () => {
    (Array.isArray(p.ops) ? p.ops : []).forEach(op => {
      if (!op || typeof op.nama !== 'string' || TAB_TANPA_SINKRON.indexOf(op.nama) >= 0) return;
      const kunciTab = Object.keys(TAB).filter(k => TAB[k] === op.nama)[0];
      const sh = ss.getSheetByName(op.nama) || (kunciTab ? buatTab_(ss, kunciTab) : ss.insertSheet(op.nama));
      const baris = (op.baris || []).map(r => r.map(keSel_));
      const lebar = Math.max(1, ...baris.map(r => r.length));
      const kotak = baris.map(r => r.concat(Array(lebar - r.length).fill('')));
      if (op.mode === 'append') {
        if (sh.getLastRow() !== op.dari - 1) { hasil.push({nama: op.nama, ok: false, perlu: 'replace'}); return; }
        if (kotak.length) sh.getRange(op.dari, 1, kotak.length, lebar).setValues(kotak);
      } else {
        const n = sh.getLastRow(), w = sh.getLastColumn();
        if (n && w) sh.getRange(1, 1, n, w).clearContent();
        if (kotak.length) sh.getRange(1, 1, kotak.length, lebar).setValues(kotak);
      }
      hasil.push({nama: op.nama, ok: true, baris: sh.getLastRow()});
    });
    cache_().removeAll(['cfg', 'reveal', 'stats', 'kata', 'danaPapan']);
    return {ok: true, hasil: hasil};
  });
}

/* ===================== Router ===================== */

function doGet(e) {
  const aksi = e && e.parameter ? e.parameter.aksi : '';
  try {
    if (aksi === 'config') { pastikanSkema_(); return json_(konfigPublik_()); }
    if (aksi === 'stats') { pastikanSkema_(); return json_(statistik_()); }
    if (aksi === 'reveal') { pastikanSkema_(); return json_(reveal_()); }
    if (aksi === 'kata') { pastikanSkema_(); return json_(kataPublik_()); }
    if (aksi === 'dana') { pastikanSkema_(); return json_(danaPublik_()); }
    if (aksi === 'siapkan') { pastikanSkema_(); return json_({ok: true, skema: SKEMA_VERSI}); }
    // ?aksi=perbarui-rekap membangun ulang tab Rekap sekali per versi kode (aman dipanggil publik).
    if (aksi === 'perbarui-rekap') {
      const ss = ss_();
      const perlu = PropertiesService.getScriptProperties().getProperty('rekap_versi') !== REKAP_VERSI;
      if (perlu) { siapkanTabData_(ss); siapkanTabRekap_(ss); }
      SpreadsheetApp.flush();
      const nilai = ss.getSheetByName(REKAP_NAME).getRange('B4:B9').getDisplayValues().map(r => r[0]);
      const atas = ss.getSheetByName(REKAP_NAME).getRange('A13:K13').getDisplayValues()[0];
      return json_({ok: true, dibangunUlang: perlu, lokal: ss.getSpreadsheetLocale(), adaError: nilai.concat(atas).some(v => /^#/.test(v))});
    }
  } catch (err) {
    console.error('GET ' + aksi + ' gagal: ' + err.message);
    return json_({ok: false, error: 'server'});
  }
  return json_({ok: true, service: 'YCS 2026'});
}
function doPost(e) {
  try {
    if (!e || !e.postData || e.postData.contents.length > 30000000) return json_({ok: false, error: 'invalid_request'});
    const p = JSON.parse(e.postData.contents);
    const aksi = typeof p.aksi === 'string' ? p.aksi : 'twibbon';
    if (aksi === 'primer-ekspor' || aksi === 'primer-terapkan') return json_(primer_(p));
    if (aksi !== 'twibbon') pastikanSkema_();
    if (e.postData.contents.length > (aksi === 'admin-impor' ? 4000000 : aksi === 'admin-simpan-live' ? 200000 : 8192)) return json_({ok: false, error: 'invalid_request'});
    if (aksi === 'twibbon') return json_(twibbon_(p));
    if (aksi === 'klaim-cek') return json_(klaim_(p, false));
    if (aksi === 'klaim-verifikasi') return json_(klaim_(p, true));
    if (aksi === 'dana-cek' || aksi === 'dana-kirim') return json_(dana_(p));
    if (aksi === 'survei-kirim') return json_(survei_(p));
    if (aksi === 'kata-kirim') return json_(kataKirim_(p));
    if (aksi.indexOf('admin-') === 0) return json_(admin_(p));
    return json_({ok: false, error: 'aksi_tidak_dikenal'});
  } catch (err) {
    console.error('POST gagal: ' + err.message);
    return json_({ok: false, error: 'save_failed'});
  }
}

/* ===================== Twibbon ===================== */

function twibbon_(p) {
  let lock;
  try {
    const name = typeof p.name === 'string' ? p.name.trim() : '';
    const school = typeof p.school === 'string' ? p.school.trim() : '';
    const email = typeof p.email === 'string' ? p.email.trim().toLowerCase() : '';
    const city = teks_(p.city, 80), province = teks_(p.province, 40);
    const ref = teks_(p.ref, 40).replace(/[^\w-]/g, '');
    if (name.length < 2 || name.length > 60 || school.length < 2 || school.length > 100 || !emailValid_(email) || !/^[a-f0-9-]{36}$/i.test(p.requestId || '') || !['delegasi', 'squad'].includes(p.frame) || p.channelClicked !== true || p.consent !== true || p.website) {
      return {ok: false, error: 'validation'};
    }
    lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) return {ok: false, error: 'busy'};
    const ss = ss_();
    const sheet = ss.getSheetByName(SHEET_NAME) || siapkanTabData_(ss);
    if (!sheet.getLastRow()) { sheet.appendRow(HEADERS); sheet.setFrozenRows(1); }
    const kepala = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
    if (kepala.join('|') !== HEADERS.join('|')) {
      // Migrasi otomatis dari skema lama (9 kolom) ke skema dengan Kota/Kabupaten & Provinsi.
      if (kepala.slice(0, HEADERS_LAMA.length).join('|') !== HEADERS_LAMA.join('|')) return {ok: false, error: 'sheet_schema'};
      sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    }
    const last = sheet.getLastRow();
    if (last > 1) {
      const found = sheet.getRange(2, 2, last - 1, 1).createTextFinder(p.requestId).matchEntireCell(true).findNext();
      if (found) {
        const row = sheet.getRange(found.getRow(), 3, 1, 4).getValues()[0];
        if (row.join('|') !== [cleanCell_(name), cleanCell_(school), cleanCell_(email), p.frame].join('|')) return {ok: false, error: 'request_conflict'};
        return {ok: true, requestId: p.requestId, duplicate: true};
      }
    }
    // Batasi kiriman per email tanpa membuat email atau data peserta dapat dibaca publik.
    const cache = cache_();
    const key = hash_(email);
    const count = Number(cache.get(key) || 0);
    if (count >= 5) return {ok: false, error: 'rate_limit'};
    sheet.appendRow([new Date(), p.requestId, cleanCell_(name), cleanCell_(school), cleanCell_(email), p.frame, 'Ya', 'Ya', ref || 'web-ycs2026', cleanCell_(city), cleanCell_(province)]);
    SpreadsheetApp.flush();
    cache.put(key, String(count + 1), 3600);
    return {ok: true, requestId: p.requestId};
  } catch (err) {
    console.error('Twibbon save failed: ' + err.message);
    return {ok: false, error: 'save_failed'};
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}
