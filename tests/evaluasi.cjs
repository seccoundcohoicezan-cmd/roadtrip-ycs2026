// Uji Evaluasi + Predikat Karakter (MRKT-143): impor admin, daftar publik tanpa predikat/HP, verifikasi 4 digit HP,
// predikat hanya keluar setelah evaluasi tersimpan, idempoten, batas salah HP, ekspor & hapus admin.
const test = require('node:test');
const assert = require('node:assert/strict');
const {muat} = require('../server/gas-memori.cjs');
const {buatApi} = require('../server/api.cjs');
const {idDari, hp4Dari} = require('../server/evaluasi.cjs');

function siapkan() {
  const app = muat();
  app.get('siapkan');
  let ditandai = 0;
  const data = {app, tandai() { ditandai++; }, monster: {state: {}, segarkan() {}, lihat: () => ({ok: true, fase: 'mati'}), pemenangPublik: () => ({ok: true, pemenang: []})}, tertunda: () => false, info: {}, adaSheet: false};
  const {rute} = buatApi(data, {rahasia: 'r'.repeat(40), tanpaTimer: true});
  const token = app.post({aksi: 'admin-login', sandi: app.sheets.Admin.rows[1][1]}).token;
  const admin = (d) => rute['POST admin'].fn({aksi: 'admin-primer', token, perintah: 'evaluasi', data: d}, '9.9.9.9');
  return {app, rute, admin, ditandai: () => ditandai};
}
const PESERTA = [
  {nama: 'Anna  Althafunnisa', sekolah: 'MAN 1 Sungai Penuh', kategori: 'Gold', love: 2, hp: {seri: 8117483309}},
  {nama: 'Budi Santoso', sekolah: 'SMK 2 Bali', kategori: 'Silver Medal', love: 1, hp: '0812-3456-0912'},
  {nama: 'Citra Tanpa HP', sekolah: 'SMA 3', kategori: 'bronze', love: 0, hp: ''},
  {nama: 'Tanpa Kategori', sekolah: 'SMA 4', kategori: '', hp: '081234567890'},
];
const JAWABAN = {q1: 5, q2: 'Bakti sosial di pantai', q3: ['Kerja Sama', 'Empati', 'Palsu'], q3lain: '', q4: 4, q5: 'Lebih disiplin dan menghargai waktu setiap hari.',
  q6: {materi: 5, pemateri: 4, aktivitas: 5, panitia: 5, penyelenggaraan: 4}, q7: 'Waktu istirahat ditambah supaya tidak terlalu lelah.', q8: '=Berkesan sekali'};
const kirim = (rute, body, ip = '1.1.1.1') => rute['POST evaluasi'].fn(body, ip);
const anna = idDari('Anna Althafunnisa', 'MAN 1 Sungai Penuh');

test('hp4Dari: angka Excel, teks ber-strip, terlalu pendek', () => {
  assert.equal(hp4Dari({seri: 8117483309}), '3309');
  assert.equal(hp4Dari('0812-3456-0912'), '0912');
  assert.equal(hp4Dari('8117483309.0'), '3309');
  assert.equal(hp4Dari('12'), '');
});

test('impor admin → daftar publik tanpa kategori & tanpa HP', async () => {
  const {rute, admin} = siapkan();
  const im = await admin({aksi: 'impor', peserta: PESERTA});
  assert.equal(im.kode, 200); assert.equal(im.body.diimpor, 3); assert.deepEqual(im.body.salah, [4]);
  assert.equal(im.body.tanpaHp, 1);
  const g = await rute['GET evaluasi'].fn(null, '', new URL('http://x/api/evaluasi'));
  assert.equal(g.kode, 200); assert.match(g.cache, /s-maxage=15/);
  assert.deepEqual(g.body.peserta.map((p) => p.nama), ['Anna Althafunnisa', 'Budi Santoso', 'Citra Tanpa HP']);
  const s = JSON.stringify(g.body);
  assert.ok(!/Gold|Silver|Bronze|3309|0912/.test(s));
  assert.equal(g.body.nilai.length, 9); assert.equal(g.body.aspek.length, 5);
});

test('alur: HP salah ditolak → masuk → kirim evaluasi → predikat keluar; kirim ulang idempoten', async () => {
  const {rute, admin, app} = siapkan();
  await admin({aksi: 'impor', peserta: PESERTA});
  const salah = await kirim(rute, {aksi: 'masuk', id: anna, hp4: '0000'});
  assert.equal(salah.kode, 401); assert.equal(salah.body.error, 'hp_salah'); assert.equal(salah.body.sisa, 4);
  const m = await kirim(rute, {aksi: 'masuk', id: anna, hp4: '3309'});
  assert.equal(m.kode, 200); assert.equal(m.body.sudah, false); assert.equal(m.body.hasil, undefined);
  assert.ok(!JSON.stringify(m.body).includes('Gold'));
  assert.equal((await kirim(rute, {aksi: 'kirim', id: anna, token: 'x.y', jawaban: JAWABAN})).kode, 401);
  assert.equal((await kirim(rute, {aksi: 'kirim', id: anna, token: m.body.token, jawaban: {...JAWABAN, q1: 6}})).kode, 400);
  assert.equal((await kirim(rute, {aksi: 'kirim', id: anna, token: m.body.token, jawaban: {...JAWABAN, q7: 'pendek'}})).kode, 400);
  const k = await kirim(rute, {aksi: 'kirim', id: anna, token: m.body.token, jawaban: JAWABAN, perangkat: 'HP'});
  assert.equal(k.kode, 200); assert.deepEqual(k.body.hasil, {nama: 'Anna Althafunnisa', sekolah: 'MAN 1 Sungai Penuh', kategori: 'Gold', love: 2});
  const k2 = await kirim(rute, {aksi: 'kirim', id: anna, token: m.body.token, jawaban: JAWABAN});
  assert.equal(k2.body.baru, undefined); assert.equal(k2.body.hasil.kategori, 'Gold');
  const rows = app.sheets['Evaluasi YCS'].rows;
  assert.equal(rows.length, 2);
  assert.equal(rows[1][7], 'Kerja Sama, Empati'); // nilai tak dikenal dibuang
  assert.equal(rows[1][16], "'=Berkesan sekali"); // rumus dinetralkan
  // masuk lagi (HP lain / perangkat baru) → langsung hasil
  const m2 = await kirim(rute, {aksi: 'masuk', id: anna, hp4: '3309'});
  assert.equal(m2.body.sudah, true); assert.equal(m2.body.hasil.kategori, 'Gold');
  const l = await kirim(rute, {aksi: 'lihat', id: anna, token: m.body.token});
  assert.equal(l.body.hasil.kategori, 'Gold');
});

test('peserta tanpa No HP cukup pilih nama; kategori lain terbaca', async () => {
  const {rute, admin} = siapkan();
  await admin({aksi: 'impor', peserta: PESERTA});
  const id = idDari('Citra Tanpa HP', 'SMA 3');
  const m = await kirim(rute, {aksi: 'masuk', id});
  assert.equal(m.kode, 200);
  const k = await kirim(rute, {aksi: 'kirim', id, token: m.body.token, jawaban: {...JAWABAN, q3: [], q3lain: 'Sabar'}});
  assert.equal(k.body.hasil.kategori, 'Bronze');
  const budi = await kirim(rute, {aksi: 'masuk', id: idDari('Budi Santoso', 'SMK 2 Bali'), hp4: '0912'});
  assert.equal(budi.kode, 200);
});

test('5x salah HP → dikunci sementara', async () => {
  const {rute, admin} = siapkan();
  await admin({aksi: 'impor', peserta: PESERTA});
  for (let i = 0; i < 5; i++) await kirim(rute, {aksi: 'masuk', id: anna, hp4: '1111'});
  const r = await kirim(rute, {aksi: 'masuk', id: anna, hp4: '3309'});
  assert.equal(r.kode, 429);
});

test('admin: ringkas, ekspor (terisi + belum), hapus; impor ulang tidak menghapus jawaban', async () => {
  const {rute, admin} = siapkan();
  await admin({aksi: 'impor', peserta: PESERTA});
  const m = await kirim(rute, {aksi: 'masuk', id: anna, hp4: '3309'});
  await kirim(rute, {aksi: 'kirim', id: anna, token: m.body.token, jawaban: JAWABAN});
  const r = (await admin({aksi: 'ringkas'})).body;
  assert.equal(r.peserta, 3); assert.equal(r.terisi, 1); assert.equal(r.rata.kesan, 5); assert.equal(r.rata.pemateri, 4);
  assert.equal(r.perKategori.Gold.terisi, 1);
  await admin({aksi: 'impor', peserta: PESERTA.slice(0, 2)});
  const e = (await admin({aksi: 'ekspor'})).body;
  assert.equal(e.rows.length, 1); assert.equal(e.rows[0][2], 'Anna Althafunnisa'); assert.deepEqual(e.belum, [['Budi Santoso', 'SMK 2 Bali', 'Silver']]);
  assert.equal(e.header.length, e.rows[0].length);
  const h = await admin({aksi: 'hapus', id: anna});
  assert.equal(h.body.terisi, 0);
  assert.equal((await admin({aksi: 'x'})).kode, 400);
});

test('impor workbook panitia: Penilaian Karakter + No HP dari Data Peserta; sheet sederhana', async () => {
  const EI = require('../assets/js/evaluasi-impor.js');
  const JX = require('../assets/js/jadwal-excel.js');
  const pk = [['Stiker Tambahan', 'Kategori', 'Keterangan'], ['Tidak ada', 'Bronze Medal', ''], [], ['Nama', '1 Love', '2 Love', 'Tanpa Love', 'Kategori', 'Hadiah'],
    ['Ani  Lestari', 'Love', 'Love', '', 'Gold', 'Kalender', 'SMA 1 KUDUS'], ['Budi', 'Love', '', '', 'Silver', 'Kalender', 'SMK 2'], ['Cici', '', '', 'Tanpa', 'Bronze', 'Kalender', ''], ['Dodi', '', '', '', '', '', 'SMA 9']];
  const dp = [['DATA PESERTA'], [], ['No', 'ID', 'Nama Lengkap', 'No HP', 'Sekolah', 'Status Keikutsertaan'], [{seri: 1}, {seri: 9}, 'ani lestari', {seri: 81234561111}, 'SMA 1 KUDUS', 'Aktif'], ['', '', 'Cici', '0813-2222', 'SMA 5', 'Aktif']];
  // lewat file .xlsx sungguhan (dua sheet) agar pembaca sheet-by-name ikut teruji
  const buf = JX.buatXlsx([{nama: 'Statistik', rows: [['x']]}, {nama: 'Penilaian Karakter', rows: pk.map((r) => r.map((c) => (c && c.seri ? String(c.seri) : c)))}, {nama: 'Data Peserta', rows: dp.map((r) => r.map((c) => (c && c.seri ? String(c.seri) : c)))}]);
  const r = EI.pesertaDari(await JX.bacaXlsx(buf, 'penilaian karakter'), await JX.bacaXlsx(buf, 'Data Peserta'));
  assert.deepEqual(r.peserta.map((p) => [p.nama, p.sekolah, p.kategori, p.love, hp4Dari(p.hp)]), [['Ani Lestari', 'SMA 1 KUDUS', 'Gold', 2, '1111'], ['Budi', 'SMK 2', 'Silver', 1, ''], ['Cici', 'SMA 5', 'Bronze', 0, '2222']]);
  assert.equal(r.cocokHp, 2); assert.deepEqual(r.perKategori, {Gold: 1, Silver: 1, Bronze: 1}); assert.equal(r.lewat[0].nama, 'Dodi');
  await assert.rejects(JX.bacaXlsx(buf, 'Tidak Ada'), /sheet_tidak_ada/);
  const s = EI.pesertaDari([['Nama', 'Sekolah', 'Kategori', 'Love', 'No HP'], ['Eka', 'SMA 2', 'Silver Medal', '1', '0812 9999 3333']]);
  assert.deepEqual(s.peserta, [{nama: 'Eka', sekolah: 'SMA 2', kategori: 'Silver Medal', love: 1, hp: '0812 9999 3333'}]);
  assert.throws(() => EI.pesertaDari([['a', 'b']]), /kolom_tidak_ada/);
});

test('impor dicocokkan ke database Finalis: ejaan beda/disingkat ikut database, ID = kode duta; uji tidak menyimpan', async () => {
  const {kodeDuta} = require('../server/duta.cjs');
  const {rute, admin, app} = siapkan();
  app.sheets.Finalis.rows.push(['Natasya Shakeila', 'SMA NEGERI 1 TEMANGGUNG', '', 'Jawa Tengah', '', '', 'YA'], ['Muhammad Khairul Anam', 'SMA NEGERI 1 INDRALAYA', '', '', '', '', ''],
    ['Maria Felishia Putri', 'SMA PANGUDI LUHUR ST. YOSEF SURAKARTA', '', '', '', '', ''], ['Safaraz', 'SMA NEGERI 3 SEMARANG', '', '', '', '', ''], ['Intan', 'SMAN 3 KOTA PARE-PARE', '', '', '', '', '']);
  const file = [
    {nama: 'Natasya Shakeila Amalia', sekolah: 'SMA NEGERI 1 TEMANGGUNG', kategori: 'Gold', love: 2, hp: '0811112222'},
    {nama: 'M.Khairul Anam', sekolah: 'SMAN NEGERI 1 INDRALAYA, KAB. OGAN ILIR', kategori: 'Silver', love: 1, hp: '0811113333'},
    {nama: 'Maria Fellishia Putri', sekolah: 'SMAS PANGUDI LUHUR ST, YOSEF, KOTA SURAKARTA', kategori: 'Bronze', hp: '0811114444'},
    {nama: 'Safaraz Aufa Azalia Dwianto', sekolah: 'SMA NEGERI 07 SEMARANG', kategori: 'Bronze', hp: '0811115555'}, // sekolah beda → jangan dipaksa cocok
    {nama: 'Orang Baru', sekolah: 'SMA 9', kategori: 'Silver', hp: '0811116666'},
  ];
  const u = (await admin({aksi: 'impor', uji: true, peserta: file})).body;
  assert.equal(u.uji, true); assert.equal(u.cocok, 3); assert.deepEqual(u.tidakCocok.map((x) => x.nama), ['Safaraz Aufa Azalia Dwianto', 'Orang Baru']);
  assert.equal(app.sheets['Predikat Karakter'], undefined); // uji tidak menyimpan
  const im = (await admin({aksi: 'impor', peserta: file})).body;
  assert.equal(im.diimpor, 5); assert.equal(im.cocok, 3);
  const g = (await rute['GET evaluasi'].fn(null, '', new URL('http://x'))).body;
  const natasya = g.peserta.find((p) => p.nama === 'Natasya Shakeila');
  assert.equal(natasya.id, kodeDuta('Natasya Shakeila', 'SMA NEGERI 1 TEMANGGUNG'));
  assert.ok(g.peserta.some((p) => p.nama === 'Muhammad Khairul Anam' && p.sekolah === 'SMA NEGERI 1 INDRALAYA'));
  assert.ok(!g.peserta.some((p) => p.nama === 'Intan')); // di database tapi tanpa predikat → tidak tampil
  const m = await kirim(rute, {aksi: 'masuk', id: natasya.id, hp4: '2222'});
  assert.equal(m.kode, 200);
});

test('buka/tutup pengisian: ditutup → kirim ditolak 423, yang sudah mengisi tetap bisa lihat hasil; dibuka lagi → bisa kirim', async () => {
  const {rute, admin} = siapkan();
  await admin({aksi: 'impor', peserta: PESERTA});
  const budi = idDari('Budi Santoso', 'SMK 2 Bali');
  const ma = await kirim(rute, {aksi: 'masuk', id: anna, hp4: '3309'});
  await kirim(rute, {aksi: 'kirim', id: anna, token: ma.body.token, jawaban: JAWABAN});
  assert.equal((await admin({aksi: 'ringkas'})).body.buka, true); // bawaan terbuka
  const t = (await admin({aksi: 'buka', buka: false})).body;
  assert.equal(t.buka, false);
  assert.equal((await rute['GET evaluasi'].fn(null, '', new URL('http://x'))).body.buka, false);
  const mb = await kirim(rute, {aksi: 'masuk', id: budi, hp4: '0912'});
  assert.equal(mb.body.buka, false);
  const kb = await kirim(rute, {aksi: 'kirim', id: budi, token: mb.body.token, jawaban: JAWABAN});
  assert.equal(kb.kode, 423); assert.equal(kb.body.error, 'ditutup');
  assert.equal((await kirim(rute, {aksi: 'masuk', id: anna, hp4: '3309'})).body.hasil.kategori, 'Gold');
  await admin({aksi: 'buka', buka: true});
  assert.equal((await kirim(rute, {aksi: 'kirim', id: budi, token: mb.body.token, jawaban: JAWABAN})).body.hasil.kategori, 'Silver');
  assert.equal((await admin({aksi: 'buka', buka: 'ya'})).kode, 400);
});

test('mode uji coba: token admin → 3 peserta tiruan, tidak disimpan, tetap jalan saat ditutup; token palsu ditolak', async () => {
  const {rute, admin, app} = siapkan();
  await admin({aksi: 'impor', peserta: PESERTA});
  await admin({aksi: 'buka', buka: false});
  const uji = (await admin({aksi: 'uji'})).body.uji;
  const g = await rute['GET evaluasi'].fn(null, '', new URL('http://x/api/evaluasi?uji=' + encodeURIComponent(uji)));
  assert.equal(g.cache, 'no-store'); assert.equal(g.body.uji, true); assert.equal(g.body.buka, true);
  assert.deepEqual(g.body.peserta.map((p) => p.id).sort(), ['uji-bronze', 'uji-gold', 'uji-silver']);
  const m = await kirim(rute, {aksi: 'masuk', id: 'uji-silver', uji});
  assert.equal(m.body.uji, true); assert.equal(m.body.sudah, false);
  assert.equal((await kirim(rute, {aksi: 'kirim', id: 'uji-silver', uji, token: m.body.token, jawaban: {...JAWABAN, q1: 9}})).kode, 400);
  const k = await kirim(rute, {aksi: 'kirim', id: 'uji-silver', uji, token: m.body.token, jawaban: JAWABAN});
  assert.equal(k.body.hasil.kategori, 'Silver'); assert.equal(k.body.uji, true);
  assert.equal(app.sheets['Evaluasi YCS'], undefined); // tidak ada yang tersimpan
  const palsu = await rute['GET evaluasi'].fn(null, '', new URL('http://x/api/evaluasi?uji=abc.def'));
  assert.equal(palsu.body.uji, false); assert.equal(palsu.body.buka, false);
  assert.equal((await kirim(rute, {aksi: 'masuk', id: 'uji-gold', uji: 'abc.def'})).kode, 404);
});

test('template: peserta database + predikat yang sudah diimpor', async () => {
  const {admin, app} = siapkan();
  app.sheets.Finalis.rows.push(['Natasya Shakeila', 'SMA NEGERI 1 TEMANGGUNG', '', '', '', '', 'YA'], ['Intan', 'SMAN 3 PARE-PARE', '', '', '', '', '']);
  let t = (await admin({aksi: 'template'})).body;
  assert.deepEqual(t.kolom, ['Nama', 'Sekolah', 'Kategori', 'Love', 'No HP']);
  assert.deepEqual(t.rows.map((r) => r[0]), ['Intan', 'Natasya Shakeila']);
  await admin({aksi: 'impor', peserta: [{nama: 'Natasya Shakeila Amalia', sekolah: 'SMA NEGERI 1 TEMANGGUNG', kategori: 'Gold', love: 2, hp: '0811112222'}]});
  t = (await admin({aksi: 'template'})).body;
  assert.deepEqual(t.rows.find((r) => r[0] === 'Natasya Shakeila'), ['Natasya Shakeila', 'SMA NEGERI 1 TEMANGGUNG', 'Gold', '2', '2222']);
});
