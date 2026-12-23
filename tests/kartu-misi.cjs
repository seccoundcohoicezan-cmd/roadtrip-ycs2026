// Uji Kartu Misi (MRKT-124): daftar publik tanpa PIN, masuk dengan PIN, simpan stempel 0–3, kunci, batas salah PIN, admin.
const test = require('node:test');
const assert = require('node:assert/strict');
const {muat} = require('../server/gas-memori.cjs');
const {buatApi} = require('../server/api.cjs');
const {kodeDuta} = require('../server/duta.cjs');

function siapkan() {
  const app = muat();
  app.get('siapkan');
  app.sheets.Finalis.rows.push(['Ani Lestari', 'SMA 1 Kudus', 'Kudus', 'Jawa Tengah', 'Golden Buzzer', '', 'YA'], ['Budi Santoso', 'SMK 2 Bali', 'Denpasar', 'Bali', 'Umum', '', ''], ['Citra Disembunyikan', 'SMA 3', 'X', 'Y', '', '', 'TIDAK']);
  let ditandai = 0;
  const data = {app, tandai() { ditandai++; }, monster: {state: {}, segarkan() {}, lihat: () => ({ok: true, fase: 'mati'}), pemenangPublik: () => ({ok: true, pemenang: []})}, tertunda: () => false, info: {}, adaSheet: false};
  const {rute} = buatApi(data, {rahasia: 'r'.repeat(40), tanpaTimer: true});
  const token = app.post({aksi: 'admin-login', sandi: app.sheets.Admin.rows[1][1]}).token;
  const admin = (d) => rute['POST admin'].fn({aksi: 'admin-primer', token, perintah: 'kartu-misi', data: d}, '9.9.9.9');
  return {app, rute, data, admin, ditandai: () => ditandai};
}
const ani = kodeDuta('Ani Lestari', 'SMA 1 Kudus');
const kirim = (rute, body, ip = '1.1.1.1') => rute['POST kartu-misi'].fn(body, ip);

test('GET publik: 10 misi, peserta tampil (yang disembunyikan tidak), tanpa PIN, cache singkat', async () => {
  const {rute} = siapkan();
  const j = await rute['GET kartu-misi'].fn(null, '', new URL('http://x/api/kartu-misi'));
  assert.equal(j.kode, 200); assert.match(j.cache, /s-maxage=15/);
  assert.equal(j.body.misi.length, 10);
  assert.deepEqual(j.body.peserta.map((p) => p.nama).sort(), ['Ani Lestari', 'Budi Santoso']);
  const p = j.body.peserta[0];
  assert.deepEqual(p.s, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); assert.equal(p.poin, 0); assert.equal(p.peringkat, null);
  assert.ok(!JSON.stringify(j.body).includes('"pin"'));
});

test('masuk & simpan stempel dengan sandi awal 12345678; poin = stempel × 10; peringkat', async () => {
  const {rute, admin} = siapkan();
  const pin = (await admin({aksi: 'daftar'})).body.peserta.find((p) => p.kode === ani).pin;
  assert.equal(pin, '12345678');
  assert.equal((await kirim(rute, {aksi: 'masuk', kode: ani, pin: '87654321'})).kode, 401);
  const m = await kirim(rute, {aksi: 'masuk', kode: ani, pin: ' 12345678 '});
  assert.equal(m.kode, 200); assert.equal(m.body.peserta.nama, 'Ani Lestari'); assert.equal(m.body.perluSandi, true);
  assert.equal((await kirim(rute, {aksi: 'simpan', kode: ani, pin, misi: 2, stempel: 3})).body.error, 'perlu_sandi');
  const sd = await kirim(rute, {aksi: 'sandi', kode: ani, pin, sandiBaru: 'kudus123'});
  assert.equal(sd.kode, 200); assert.equal(sd.body.perluSandi, false);
  const token = sd.body.token;
  let s = await kirim(rute, {aksi: 'simpan', kode: ani, token, misi: 2, stempel: 3});
  assert.equal(s.kode, 200); assert.equal(s.body.peserta.s[2], 3); assert.equal(s.body.peserta.poin, 30);
  s = await kirim(rute, {aksi: 'simpan', kode: ani, token, misi: 0, stempel: 1});
  assert.equal(s.body.peserta.poin, 40); assert.equal(s.body.peserta.peringkat, 1);
  assert.equal((await kirim(rute, {aksi: 'simpan', kode: ani, token, misi: 10, stempel: 1})).kode, 400);
  assert.equal((await kirim(rute, {aksi: 'simpan', kode: ani, token, misi: 1, stempel: 4})).kode, 400);
  const g = (await rute['GET kartu-misi'].fn(null, '', new URL('http://x'))).body;
  assert.equal(g.peserta[0].kode, ani); assert.equal(g.peserta[0].stempel, 4); assert.equal(g.peserta[1].peringkat, null);
  const log = (await admin({aksi: 'daftar'})).body.peserta.find((p) => p.kode === ani).log;
  assert.equal(log.length, 3); assert.equal(log[0][4], 'peserta'); assert.equal(log[2][1], 'sandi');
});

test('kunci: simpan ditolak 423, masuk tetap bisa; admin bisa ubah & reset sandi', async () => {
  const {rute, admin} = siapkan();
  const pin = (await admin({})).body.peserta.find((p) => p.kode === ani).pin;
  const token = (await kirim(rute, {aksi: 'sandi', kode: ani, pin, sandiBaru: 'rahasia-ani'})).body.token;
  await admin({aksi: 'kunci', kunci: true});
  assert.equal((await kirim(rute, {aksi: 'simpan', kode: ani, token, misi: 0, stempel: 1})).kode, 423);
  assert.equal((await kirim(rute, {aksi: 'masuk', kode: ani, pin: 'rahasia-ani'})).kode, 200);
  const a = await admin({aksi: 'atur', kode: ani, s: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3]});
  assert.equal(a.body.peserta.find((p) => p.kode === ani).poin, 300);
  assert.equal((await admin({aksi: 'atur', kode: ani, s: [1]})).kode, 400);
  assert.equal((await kirim(rute, {aksi: 'masuk', kode: ani, pin})).kode, 401); // sandi awal tidak berlaku setelah sandi pribadi
  const r = (await admin({aksi: 'pin-baru', kode: ani})).body.peserta.find((p) => p.kode === ani);
  assert.equal(r.pin, '12345678'); assert.equal(r.sandi, false);
  assert.equal((await kirim(rute, {aksi: 'masuk', kode: ani, pin: 'rahasia-ani'})).kode, 401);
  const lagi = await kirim(rute, {aksi: 'masuk', kode: ani, pin});
  assert.equal(lagi.kode, 200); assert.equal(lagi.body.perluSandi, true);
});

test('PIN salah berulang dibatasi per peserta', async () => {
  const {rute, admin} = siapkan();
  const pin = (await admin({})).body.peserta.find((p) => p.kode === ani).pin;
  for (let i = 0; i < 8; i++) assert.equal((await kirim(rute, {aksi: 'masuk', kode: ani, pin: 'AAAAAA'}, '2.2.2.' + i)).kode, 401);
  assert.equal((await kirim(rute, {aksi: 'masuk', kode: ani, pin})).kode, 429);
});

test('admin tanpa sesi ditolak', async () => {
  const {rute} = siapkan();
  const j = await rute['POST admin'].fn({aksi: 'admin-primer', token: 'x'.repeat(40), perintah: 'kartu-misi', data: {}}, '1.1.1.1');
  assert.equal(j.body.error, 'sesi_habis');
});

test('sandi pribadi menggantikan PIN; token batal saat reset admin; log gabungan untuk admin', async () => {
  const {rute, admin} = siapkan();
  const pin = (await admin({})).body.peserta.find((p) => p.kode === ani).pin;
  assert.equal((await kirim(rute, {aksi: 'sandi', kode: ani, pin, sandiBaru: '123'})).body.error, 'sandi_lemah');
  const tpl = await kirim(rute, {aksi: 'sandi', kode: ani, pin, sandiBaru: '12345678'});
  assert.equal(tpl.kode, 400); assert.equal(tpl.body.error, 'sandi_template');
  const t1 = (await kirim(rute, {aksi: 'sandi', kode: ani, pin, sandiBaru: 'Ani Kudus 2026'})).body.token;
  assert.equal((await kirim(rute, {aksi: 'masuk', kode: ani, pin})).body.error, 'sandi_salah');
  const m = await kirim(rute, {aksi: 'masuk', kode: ani, pin: 'Ani Kudus 2026'});
  assert.equal(m.kode, 200); assert.equal(m.body.perluSandi, false); assert.equal(m.body.token, t1);
  assert.equal((await kirim(rute, {aksi: 'masuk', kode: ani, token: 'salah'})).body.error, 'sesi_habis');
  await kirim(rute, {aksi: 'simpan', kode: ani, token: t1, misi: 4, stempel: 2});
  let d = (await admin({})).body;
  assert.equal(d.peserta.find((p) => p.kode === ani).sandi, true);
  assert.deepEqual(d.log.slice(0, 2).map((l) => [l.nama, l.misi, l.dari, l.ke, l.oleh]), [['Ani Lestari', 4, 0, 2, 'peserta'], ['Ani Lestari', 'sandi', 0, 0, 'peserta buat sandi']]);
  d = (await admin({aksi: 'pin-baru', kode: ani})).body;
  const baru = d.peserta.find((p) => p.kode === ani);
  assert.equal(baru.sandi, false); assert.equal(d.log[0].misi, 'reset');
  assert.equal((await kirim(rute, {aksi: 'masuk', kode: ani, token: t1})).body.error, 'sesi_habis');
  const lagi = await kirim(rute, {aksi: 'masuk', kode: ani, pin: baru.pin});
  assert.equal(lagi.kode, 200); assert.equal(lagi.body.perluSandi, true);
});
