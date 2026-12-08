// Uji logika Apps Script fase pengumuman dengan Spreadsheet tiruan di memori.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const {muat} = require('./_mock-gas.cjs');
const T = (s) => Date.parse(s);
const uuid = () => crypto.randomUUID();

test('skema dibuat otomatis, sandi admin awal ditulis ke tab Admin, config publik tanpa data rahasia', () => {
  const jam = {now: T('2026-11-10T10:00:00+07:00')};
  const app = muat(jam);
  const cfg = app.get('config');
  assert.equal(cfg.ok, true);
  assert.equal(cfg.fase, 'pra');
  assert.equal(cfg.pengumuman, '2026-11-16T19:00:00+07:00');
  assert.equal(cfg.live.length, 3);
  assert.ok(!JSON.stringify(cfg).includes('YCS-'), 'kode akses Dana Kaget tidak bocor');
  assert.match(app.sheets.Admin.rows[1][1], /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.ok(app.props.get('ADMIN_HASH'));
});

test('reveal ditolak sebelum waktunya dan terbuka setelahnya', () => {
  const jam = {now: T('2026-11-16T18:59:59+07:00')};
  const app = muat(jam);
  app.get('siapkan');
  app.sheets.Finalis.rows.push(['Aisyah', 'SMAN 1', 'Kota Semarang', 'Jawa Tengah', 'golden buzzer', 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view', 'YA'], ['Raka', 'SMK 2', 'Kab. Grobogan', 'Jawa Tengah', '', '', 'TIDAK']);
  assert.equal(app.get('reveal').error, 'belum_waktunya');
  jam.now += 1000;
  const r = app.get('reveal');
  assert.equal(r.ok, true);
  assert.equal(r.finalis.length, 1);
  assert.equal(r.finalis[0].jalur, 'Golden Buzzer');
  assert.equal(r.finalis[0].foto, 'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345=w480');
  assert.equal(app.get('config').fase, 'pasca');
});

test('klaim: email harus cocok, sekali pakai, idempoten, hangus, dan dibatasi 5 kali salah', () => {
  const jam = {now: T('2026-11-17T09:00:00+07:00')};
  const app = muat(jam);
  app.get('siapkan');
  app.sheets['Kode Wildcard'].rows.push(['ABCD2345', 'budi@mail.com', 'Budi Santoso', 'belum klaim', '', '', 0, ''], ['HANG5678', 'ani@mail.com', 'Ani', 'belum klaim', '2026-11-17 08:00', '', 0, '']);
  const dasar = {perangkat: 'dev-1', ipHash: 'ip-1'};
  assert.equal(app.post({aksi: 'klaim-cek', kode: 'ABCD2345', email: 'lain@mail.com', ...dasar}).error, 'tidak_cocok');
  const cek = app.post({aksi: 'klaim-cek', kode: 'abcd-2345', email: 'BUDI@mail.com', ...dasar});
  assert.equal(cek.status, 'siap');
  assert.equal(cek.email, 'bu•••@mail.com');
  assert.equal(cek.nama, 'Budi');
  assert.equal(app.post({aksi: 'klaim-verifikasi', kode: 'ABCD2345', email: 'budi@mail.com', ...dasar}).status, 'aktif');
  assert.equal(app.sheets['Kode Wildcard'].rows[1][3], 'sudah klaim');
  const lagi = app.post({aksi: 'klaim-verifikasi', kode: 'ABCD2345', email: 'budi@mail.com', ...dasar});
  assert.equal(lagi.status, 'sudah');
  assert.ok(lagi.waktuKlaim);
  assert.equal(app.post({aksi: 'klaim-cek', kode: 'HANG5678', email: 'ani@mail.com', ...dasar}).error, 'hangus');
  for (let i = 0; i < 4; i++) app.post({aksi: 'klaim-cek', kode: 'ZZZZ9999', email: 'x@mail.com', ...dasar});
  assert.equal(app.post({aksi: 'klaim-cek', kode: 'ABCD2345', email: 'budi@mail.com', ...dasar}).error, 'terlalu_banyak');
  assert.equal(app.post({aksi: 'klaim-cek', kode: 'ABCD2345', email: 'budi@mail.com', perangkat: 'dev-2', ipHash: 'ip-2'}).status, 'sudah');
});

test('klaim ditutup sebelum pengumuman', () => {
  const app = muat({now: T('2026-11-01T09:00:00+07:00')});
  assert.equal(app.post({aksi: 'klaim-cek', kode: 'ABCD2345', email: 'budi@mail.com'}).error, 'belum_waktunya');
});

// MRKT-102: Dana Kaget per kode, identitas dari Festival Satu Kata, nominal acak min–maks, papan pemenang.
function siapDana(jam = '2026-12-02T09:00:00+07:00') {
  const app = muat({now: T(jam)});
  app.get('siapkan');
  const sandi = app.sheets.Admin.rows[1][1];
  const {token} = app.post({aksi: 'admin-login', sandi});
  const warga = (i, kontak) => app.post({aksi: 'kata-kirim', kata: 'jujur', karakter: 1, nama: 'Warga Ceria ' + i, sekolah: 'SMA ' + i, provinsi: 'Jawa Tengah', email: kontak, channelClicked: true, consent: true, requestId: uuid(), ipHash: 'w' + i});
  const klaim = (kontak, kode, i, extra = {}) => app.post({aksi: 'dana-kirim', kontak, kodeAkses: kode, danaNomor: '0812000000' + String(i).padStart(2, '0'), hp: '0857000000' + String(i).padStart(2, '0'), requestId: uuid(), consent: true, perangkat: 'd' + i, ...extra});
  return {app, token, warga, klaim};
}

test('Dana Kaget: wajib Festival Satu Kata dulu, form cukup nomor DANA + HP + kode', () => {
  const {app, token, warga, klaim} = siapDana();
  const {kode} = app.post({aksi: 'admin-dana', sub: 'buat', token, total: '500.000', min: '10000', maks: '50000', label: 'Live 2 Des'});
  assert.match(kode, /^YCS-[A-Z2-9]{5}$/);
  assert.equal(klaim('a@mail.com', kode, 1).error, 'nonaktif');
  app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {dana_aktif: 'YA'}});
  assert.equal(app.post({aksi: 'dana-cek', kontak: 'a@mail.com', perangkat: 'd1'}).error, 'belum_festival');
  assert.equal(klaim('a@mail.com', kode, 1).error, 'belum_festival');
  warga(1, 'a@mail.com');
  warga(2, '0812 3456 7890');
  const cek = app.post({aksi: 'dana-cek', kontak: 'A@Mail.com', perangkat: 'd1'});
  assert.equal(cek.ok, true);
  assert.equal(cek.nama, 'Warga C.', 'nama tampil (depan + inisial)');
  assert.equal(app.post({aksi: 'dana-cek', kontak: '+62 812-3456-7890'}).ok, true, 'nomor WA festival juga dikenali');
  assert.equal(klaim('a@mail.com', kode, 1, {danaNomor: '123'}).error, 'validation');
  assert.equal(klaim('a@mail.com', 'YCS-SALAH', 1).error, 'kode_salah');
  const r = klaim('a@mail.com', kode.toLowerCase(), 1);
  assert.equal(r.ok, true);
  assert.ok(r.nominal >= 10000 && r.nominal <= 50000 && r.nominal % 1000 === 0, 'nominal ' + r.nominal);
  assert.equal(r.label, 'Live 2 Des');
  assert.deepEqual(r.papan, [{n: 'Warga C.', p: 'Jawa Tengah', rp: r.nominal}]);
  const baris = app.sheets['Klaim Dana Kaget'].rows[1];
  assert.equal(baris[5], 'Warga Ceria 1', 'nama dari festival');
  assert.equal(baris[6], 'SMA 1', 'sekolah dari festival');
  assert.equal(baris[9], '081200000001', 'nomor DANA disimpan sebagai teks (awalan 0 tidak hilang)');
  assert.equal(klaim('a@mail.com', kode, 3).error, 'sudah_klaim', '1 identitas = 1 hadiah per kode');
  assert.equal(klaim('a@mail.com', kode, 3).nominal, r.nominal);
  assert.equal(klaim('081234567890', kode, 1).error, 'sudah_klaim', 'nomor DANA yang sama ditolak');
  // Ganti identitas + nomor lain di perangkat yang sama tetap ditolak (1 perangkat = 1 hadiah per kode).
  warga(5, 'lain@mail.com');
  assert.equal(klaim('lain@mail.com', kode, 50, {perangkat: 'd1'}).error, 'perangkat_sudah');
  assert.equal(klaim('lain@mail.com', kode, 50).ok, true, 'perangkat lain boleh');
  const cfg = app.get('config');
  assert.equal(cfg.dana.aktif, true);
  assert.equal(cfg.dana.penuh, false);
  assert.ok(!JSON.stringify(cfg).includes(kode), 'kode tidak bocor di config');
  const pub = app.get('dana');
  assert.equal(pub.putaran[0].label, 'Live 2 Des');
  assert.ok(pub.putaran[0].terbagi > r.nominal);
  assert.equal(pub.putaran[0].total, undefined, 'total dana tidak dipublikasikan');
  assert.equal(pub.putaran[0].sisa, undefined);
  assert.equal(r.peringkat, 1);
  assert.equal(r.penerima, 1);
  assert.deepEqual(pub.terbaru.map((x) => x.n), ['Warga C.', 'Warga C.']);
  assert.ok(!JSON.stringify(pub).includes(kode) && !JSON.stringify(pub).includes('@') && !JSON.stringify(pub).includes('0812'), 'papan publik tanpa kode/kontak');
});

test('Dana Kaget: dana per kode dibagi habis tanpa melebihi total; kode habis tetap bisa diganti kode lain', () => {
  const {app, token, warga, klaim} = siapDana();
  app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {dana_aktif: 'YA'}});
  assert.equal(app.post({aksi: 'admin-dana', sub: 'buat', token, total: 100000, min: 60000, maks: 50000}).error, 'nominal_tidak_valid');
  assert.equal(app.post({aksi: 'admin-dana', sub: 'buat', token, total: 100000, min: 10000, maks: 50000, kode: 'LIVE1'}).kode, 'LIVE1');
  assert.equal(app.post({aksi: 'admin-dana', sub: 'buat', token, total: 100000, min: 10000, maks: 50000, kode: 'live1'}).error, 'kode_sudah_ada');
  const {kode: kode2} = app.post({aksi: 'admin-dana', sub: 'buat', token, total: 500000, min: 10000, maks: 40000});
  let total = 0, n = 0, habis = null;
  for (let i = 1; i <= 15; i++) {
    warga(i, `w${i}@mail.com`);
    const r = klaim(`w${i}@mail.com`, 'LIVE1', i);
    if (!r.ok) { habis = {i, r}; break; }
    assert.ok(r.nominal >= 10000 && r.nominal <= 50000);
    total += r.nominal; n++;
  }
  assert.ok(habis, 'dana habis sebelum 15 orang');
  assert.equal(habis.r.error, 'habis');
  assert.equal(total, 100000, 'dana terbagi tepat Rp100.000 (sisa kecil ikut diberikan)');
  const kodeRow = app.sheets['Kode Dana Kaget'].rows.find((r) => r[0] === 'LIVE1');
  assert.equal(Number(kodeRow[5]), 100000);
  assert.equal(Number(kodeRow[6]), n);
  // Kode habis tidak menutup form: orang yang sama langsung bisa pakai kode berikutnya.
  const lagi = klaim(`w${habis.i}@mail.com`, kode2, habis.i);
  assert.equal(lagi.ok, true);
  assert.ok(lagi.nominal >= 10000 && lagi.nominal <= 40000);
  // Kode nonaktif = kode salah.
  assert.equal(app.post({aksi: 'admin-dana', sub: 'status', token, kode: kode2, aktif: false}).ok, true);
  warga(99, 'z@mail.com');
  assert.equal(klaim('z@mail.com', kode2, 99).error, 'kode_salah');
  // Admin melihat daftar kode + klaim lengkap (nomor DANA) dan bisa menandai dibayar.
  const adm = app.post({aksi: 'admin-dana', token});
  assert.equal(adm.kode.length, 2);
  assert.equal(adm.klaim[0].dana, '0812000000' + String(habis.i).padStart(2, '0'));
  assert.equal(app.post({aksi: 'admin-dana', sub: 'bayar', token, id: adm.klaim[0].id, dibayar: true}).ok, true);
  assert.equal(app.post({aksi: 'admin-dana', token}).klaim[0].bayar, 'sudah');
  assert.equal(app.get('dana').putaran.length, 2);
  // (n + 2) warga festival + (n + 1) klaim Dana Kaget
  assert.equal(app.get('stats').road.current, 2 * n + 3, 'klaim Dana Kaget menambah dukungan Road to Bali');
});

test('Dana Kaget: kirim ulang requestId sama tidak menggandakan nominal', () => {
  const {app, token, warga} = siapDana();
  app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {dana_aktif: 'YA'}});
  const {kode} = app.post({aksi: 'admin-dana', sub: 'buat', token, total: 500000, min: 10000, maks: 40000});
  warga(1, 'a@mail.com');
  const p = {aksi: 'dana-kirim', kontak: 'a@mail.com', kodeAkses: kode, danaNomor: '081211112222', hp: '081233334444', requestId: uuid(), consent: true};
  const a = app.post(p), b = app.post(p);
  assert.equal(b.duplicate, true);
  assert.equal(b.nominal, a.nominal);
  assert.equal(app.sheets['Klaim Dana Kaget'].rows.length, 2);
});

test('survei: validasi pilihan dan dedup requestId', () => {
  const app = muat({now: T('2026-11-17T09:00:00+07:00')});
  const id = uuid();
  const p = {aksi: 'survei-kirim', destinasi: ['Bali', 'Raja Ampat', 'Hack', 'Bali'], kegiatan: ['Bakti sosial'], waktu: 'Akhir pekan panjang', status: 'Kelas 11', provinsi: 'Jawa Tengah', impian: 'Derawan', requestId: id, ipHash: 'x'};
  assert.equal(app.post({...p, kegiatan: []}).error, 'validation');
  assert.equal(app.post(p).ok, true);
  assert.equal(app.post(p).duplicate, true);
  assert.equal(app.sheets.Survei.rows[1][2], 'Bali, Raja Ampat');
});

test('admin: login, sesi, simpan pengaturan tervalidasi, impor kode dengan kode acak, ekspor', () => {
  const app = muat({now: T('2026-11-10T09:00:00+07:00')});
  app.get('siapkan');
  const sandi = app.sheets.Admin.rows[1][1];
  assert.equal(app.post({aksi: 'admin-data', token: 'x'.repeat(64)}).error, 'sesi_habis');
  assert.equal(app.post({aksi: 'admin-login', sandi: 'salah-sekali'}).error, 'sandi_salah');
  const {token} = app.post({aksi: 'admin-login', sandi});
  assert.ok(token);
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {waktu_pengumuman: 'besok'}}).error, 'nilai_tidak_valid');
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {waktu_pengumuman: '2026-11-16T20:00', dana_aktif: 'ya', link_event: 'https://contoh.id/event'}}).ok, true);
  const cfg = app.get('config');
  assert.equal(cfg.pengumuman, '2026-11-16T20:00:00+07:00');
  assert.equal(cfg.event.link, 'https://contoh.id/event');
  const imp = app.post({aksi: 'admin-impor', token, jenis: 'kode', mode: 'tambah', baris: [['Email', 'Nama'], ['a@mail.com', 'A'], ['bukan-email', 'B'], ['A@mail.com', 'A lagi'], ['c@mail.com', 'C']]});
  assert.equal(imp.jumlah, 2);
  assert.equal(imp.dilewati, 2);
  const kode = app.sheets['Kode Wildcard'].rows.slice(1).map((r) => r[0]);
  kode.forEach((k) => assert.match(k, /^[A-HJ-NP-Z2-9]{8}$/));
  const eks = app.post({aksi: 'admin-ekspor', token, jenis: 'kode'});
  assert.equal(eks.total, 2);
  assert.equal(eks.header[0], 'Kode');
  const live = app.post({aksi: 'admin-simpan-live', token, baris: [['Live A', 'YouTube', '2026-11-16 19:00', '2026-11-16 18:00', 'https://y.tb', '', 'YA']]});
  assert.equal(live.error, 'baris_tidak_valid');
  // MRKT-110: jadwal roadtrip (YouTube + TikTok per live) > 8 KB tetap bisa disimpan.
  const banyak = [];
  for (let i = 0; i < 60; i++) for (const [pl, l] of [['YouTube', 'https://www.youtube.com/@universitasstekom/live'], ['TikTok', 'https://www.tiktok.com/@universitasstekom/live']]) banyak.push([`Live roadtrip hari ke-${i + 1} di lokasi wisata`, pl, `2026-12-${String(1 + (i % 28)).padStart(2, '0')} ${String(8 + (i % 12)).padStart(2, '0')}:00`, `2026-12-${String(1 + (i % 28)).padStart(2, '0')} ${String(9 + (i % 12)).padStart(2, '0')}:30`, l, l, 'YA']);
  assert.ok(JSON.stringify({aksi: 'admin-simpan-live', token, baris: banyak}).length > 8192);
  assert.equal(app.post({aksi: 'admin-simpan-live', token, baris: banyak}).ok, true);
  assert.equal(app.sheets['Jadwal Live'].rows.length - 1, 120);
  assert.equal(app.post({aksi: 'admin-ganti-sandi', token, sandi, sandiBaru: 'sandi-baru-panjang'}).ok, true);
  assert.ok(app.post({aksi: 'admin-login', sandi: 'sandi-baru-panjang'}).token);
});

test('twibbon: migrasi header lama, simpan kota/provinsi/ref, statistik leaderboard', () => {
  const app = muat({now: T('2026-11-10T09:00:00+07:00')});
  const tw = app.ctx.SpreadsheetApp.openById().insertSheet('Twibbon YCS 2026');
  tw.rows.push(['Waktu', 'ID permintaan', 'Nama', 'Sekolah', 'Email', 'Bingkai', 'Klik saluran WhatsApp', 'Persetujuan data', 'Sumber']);
  tw.rows.push([new Date(), uuid(), 'Lama', 'SMA', 'l@mail.com', 'squad', 'Ya', 'Ya', 'web-ycs2026']);
  const base = {name: 'Budi', school: 'SMAN 1', email: 'b@mail.com', frame: 'delegasi', channelClicked: true, consent: true};
  assert.equal(app.post({...base, requestId: uuid(), city: 'Kota Semarang', province: 'Jawa Tengah', ref: 'ig-bio'}).ok, true);
  assert.equal(app.post({...base, email: 'c@mail.com', requestId: uuid(), city: 'Kota Semarang', province: 'Jawa Tengah'}).ok, true);
  assert.equal(tw.rows[0].length, 11);
  assert.equal(tw.rows[2][8], 'ig-bio');
  assert.equal(tw.rows[3][8], 'web-ycs2026');
  const st = app.get('stats');
  assert.equal(st.road.current, 3);
  assert.deepEqual(st.provinsi[0], {nama: 'Jawa Tengah', jumlah: 2});
});

test('pop-up informasi: hanya tampil di config bila aktif, link tujuan divalidasi', () => {
  const app = muat({now: Date.parse('2026-11-10T09:00:00+07:00')});
  app.get('siapkan');
  const {token} = app.post({aksi: 'admin-login', sandi: app.sheets.Admin.rows[1][1]});
  assert.equal(app.get('config').popup.aktif, false);
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {popup_link: 'javascript:alert(1)'}}).error, 'nilai_tidak_valid');
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {popup_aktif: 'YA', popup_judul: 'Dana Kaget dibuka!', popup_link: '/dana-kaget/'}}).ok, true);
  const pop = app.get('config').popup;
  assert.equal(pop.aktif, true);
  assert.equal(pop.link, '/dana-kaget/');
});

test('pop-up: link Google Drive diubah ke gambar langsung, gambar unggahan diterima, tampil tanpa judul', () => {
  const app = muat({now: Date.parse('2026-11-10T09:00:00+07:00')});
  app.get('siapkan');
  const {token} = app.post({aksi: 'admin-login', sandi: app.sheets.Admin.rows[1][1]});
  const id = '1Zaean0Wv85UW2H6keEcFoYON3suwhui9';
  // isi tanpa judul (kasus laporan MRKT-83): dulu pop-up tidak pernah tampil
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {popup_aktif: 'YA', popup_teks: 'Kalahkan Monster', popup_gambar: `https://drive.google.com/file/d/${id}/view?usp=drive_link`}}).ok, true);
  let pop = app.get('config').popup;
  assert.equal(pop.aktif, true);
  assert.equal(pop.judul, '');
  assert.equal(pop.gambar, `https://lh3.googleusercontent.com/d/${id}=w800-rw`);
  for (const u of [`https://drive.google.com/open?id=${id}`, `https://drive.google.com/uc?export=view&id=${id}`, `https://lh3.googleusercontent.com/d/${id}=w1600`]) {
    assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {popup_gambar: u}}).ok, true);
    assert.equal(app.get('config').popup.gambar, `https://lh3.googleusercontent.com/d/${id}=w800-rw`);
  }
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {popup_gambar: '/api/popup-gambar?v=abc_DEF-123'}}).ok, true);
  assert.equal(app.get('config').popup.gambar, '/api/popup-gambar?v=abc_DEF-123');
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {popup_gambar: '/admin/rahasia'}}).error, 'nilai_tidak_valid');
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {popup_gambar: 'javascript:alert(1)'}}).error, 'nilai_tidak_valid');
  // aktif tetapi kosong → tidak tampil
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {popup_teks: '', popup_gambar: ''}}).ok, true);
  assert.equal(app.get('config').popup.aktif, false);
});

test('Satu Kata: wajib identitas + saluran, 1 email = 1 orang, kata kasar ditolak, warga festival publik tanpa email', () => {
  const app = muat({now: Date.parse('2026-11-10T09:00:00+07:00')});
  app.get('siapkan');
  let i = 0;
  const id = (extra = {}) => ({aksi: 'kata-kirim', karakter: 3, nama: 'Fauzan Rahman', sekolah: 'SMAN 1', email: `f${++i}@mail.com`, provinsi: 'Jawa Tengah', channelClicked: true, consent: true, requestId: crypto.randomUUID(), ipHash: 'ip' + i, ...extra});
  assert.equal(app.post(id({kata: 'berani', channelClicked: false})).error, 'validation', 'wajib klik saluran');
  assert.equal(app.post(id({kata: 'berani', email: 'bukan'})).error, 'validation');
  assert.equal(app.post(id({kata: 'dua kata'})).error, 'validation');
  assert.equal(app.post(id({kata: 'Anjing'})).error, 'kata_ditolak');
  const r = app.post(id({kata: 'Sejahtera!', email: 'fauzan@mail.com'}));
  assert.deepEqual(r.entri, {n: 'Fauzan R.', k: 'sejahtera', p: 'Jawa Tengah', m: 3});
  assert.equal(app.post(id({kata: 'maju', karakter: 99})).error, 'validation', 'karakter wajib dalam daftar');
  const lagi = app.post(id({kata: 'maju', email: 'FAUZAN@mail.com'}));
  assert.equal(lagi.sudah, true, 'email sama = orang yang sama');
  assert.equal(lagi.entri.k, 'sejahtera');
  app.post(id({kata: 'sejahtera', nama: 'sinta', provinsi: 'Bali'}));
  const k = app.get('kata');
  assert.equal(k.total, 2);
  assert.deepEqual(k.kata[0], ['sejahtera', 2]);
  assert.deepEqual(k.orang[0], ['Sinta', 'sejahtera', 'Bali', 3], 'terbaru lebih dulu');
  assert.ok(app.get('config').acara.mulai.startsWith('2026-12-23'));
  assert.ok(!JSON.stringify(k).includes('@'), 'email tidak bocor');
  assert.equal(app.get('stats').road.current, 2);
});

test('Dana Kaget: kode bisa ditentukan panitia, kecuali format tiket wildcard (8 huruf/angka)', () => {
  const {app, token, warga, klaim} = siapDana();
  app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {dana_aktif: 'YA'}});
  // Kode ditentukan panitia (MRKT-103): bebas 3–20 karakter, kecuali tepat 8 huruf/angka (format tiket wildcard).
  const buatKode = (kode) => app.post({aksi: 'admin-dana', sub: 'buat', token, total: 100000, min: 10000, maks: 50000, kode});
  assert.equal(buatKode('live bali 2').kode, 'LIVEBALI2');
  assert.equal(buatKode('YCS-BALI').kode, 'YCS-BALI');
  assert.equal(buatKode('YCS-12345').kode, 'YCS-12345');
  assert.equal(buatKode('LIVEBALI').error, 'kode_bentrok');
  assert.equal(buatKode('LIVE-BALI').error, 'kode_bentrok');
  assert.equal(buatKode('AB').error, 'kode_tidak_valid');
  assert.equal(buatKode('BALI_2').error, 'kode_tidak_valid');
  warga(1, 'w1@mail.com');
  assert.ok(klaim('w1@mail.com', 'livebali2', 1).ok, 'peserta bisa klaim dengan kode buatan panitia (huruf kecil pun)');
});

test('jumlah HP hadiah: default 8, diatur admin, nilai tidak valid ditolak (MRKT-120)', () => {
  const app = muat({now: Date.parse('2026-11-10T09:00:00+07:00')});
  app.get('siapkan');
  const {token} = app.post({aksi: 'admin-login', sandi: app.sheets.Admin.rows[1][1]});
  assert.equal(app.get('config').hadiahHp, 8);
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {hadiah_hp_jumlah: '5'}}).ok, true);
  assert.equal(app.get('config').hadiahHp, 5);
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {hadiah_hp_jumlah: 'lima'}}).error, 'nilai_tidak_valid');
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {hadiah_hp_jumlah: '-3'}}).error, 'nilai_tidak_valid');
  assert.equal(app.get('config').hadiahHp, 5);
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {hadiah_hp_jumlah: '0'}}).ok, true);
  assert.equal(app.get('config').hadiahHp, 0);
});

test('HP sudah dibawa pulang: kosong = otomatis, angka diatur admin (MRKT-120)', () => {
  const app = muat({now: Date.parse('2026-11-10T09:00:00+07:00')});
  app.get('siapkan');
  const {token} = app.post({aksi: 'admin-login', sandi: app.sheets.Admin.rows[1][1]});
  assert.equal(app.get('config').hadiahHpDibawa, null);
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {hadiah_hp_dibawa: '2'}}).ok, true);
  assert.equal(app.get('config').hadiahHpDibawa, 2);
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {hadiah_hp_dibawa: 'dua'}}).error, 'nilai_tidak_valid');
  assert.equal(app.get('config').hadiahHpDibawa, 2);
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {hadiah_hp_dibawa: ''}}).ok, true);
  assert.equal(app.get('config').hadiahHpDibawa, null);
});
