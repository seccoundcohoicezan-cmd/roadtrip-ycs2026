// MRKT-141: tingkat Kartu Misi dicentang bebas (tidak harus berurutan) + reset poin referral semua peserta.
const test = require('node:test');
const assert = require('node:assert/strict');
const {muat} = require('../server/gas-memori.cjs');
const {buatApi} = require('../server/api.cjs');
const {kodeDuta} = require('../server/duta.cjs');
const {IDX_REFERRAL} = require('../server/kartu-misi.cjs');

function siapkan() {
  const app = muat();
  app.get('siapkan');
  app.sheets.Finalis.rows.push(['Ani Lestari', 'SMA 1 Kudus', 'Kudus', 'Jawa Tengah', '', '', 'YA'], ['Budi Santoso', 'SMK 2 Bali', 'Denpasar', 'Bali', '', '', '']);
  const data = {app, tandai() {}, monster: {state: {}, segarkan() {}, lihat: () => ({ok: true, fase: 'mati'}), pemenangPublik: () => ({ok: true, pemenang: []})}, tertunda: () => false, info: {}, adaSheet: false};
  const {rute} = buatApi(data, {rahasia: 'r'.repeat(40), tanpaTimer: true});
  const token = app.post({aksi: 'admin-login', sandi: app.sheets.Admin.rows[1][1]}).token;
  const admin = async (d) => (await rute['POST admin'].fn({aksi: 'admin-primer', token, perintah: 'kartu-misi', data: d}, '9.9.9.9')).body;
  return {rute, data, admin};
}
const ani = kodeDuta('Ani Lestari', 'SMA 1 Kudus'), budi = kodeDuta('Budi Santoso', 'SMK 2 Bali');
const kirim = async (rute, body) => (await rute['POST kartu-misi'].fn(body, '1.1.1.1')).body;
async function masukPeserta(rute, kode) { return (await kirim(rute, {aksi: 'sandi', kode, pin: '12345678', sandiBaru: 'sandi-' + kode})).token; }

test('peserta mencentang Tingkat 3 dulu: hanya Tingkat 3 yang tercentang, poin +10', async () => {
  const {rute} = siapkan();
  const token = await masukPeserta(rute, ani);
  let r = await kirim(rute, {aksi: 'simpan', kode: ani, token, misi: 5, tingkat: 3, centang: true});
  assert.equal(r.ok, true);
  assert.equal(r.peserta.b[5], 0b100); assert.equal(r.peserta.s[5], 1); assert.equal(r.peserta.poin, 10);
  r = await kirim(rute, {aksi: 'simpan', kode: ani, token, misi: 5, tingkat: 1, centang: true});
  assert.equal(r.peserta.b[5], 0b101); assert.equal(r.peserta.poin, 20);
  r = await kirim(rute, {aksi: 'simpan', kode: ani, token, misi: 5, tingkat: 3, centang: false});
  assert.equal(r.peserta.b[5], 0b001); assert.equal(r.peserta.poin, 10);
  // validasi
  assert.equal((await kirim(rute, {aksi: 'simpan', kode: ani, token, misi: 5, tingkat: 4, centang: true})).error, 'validation');
  assert.equal((await kirim(rute, {aksi: 'simpan', kode: ani, token, misi: 5, tingkat: 2})).error, 'validation');
});

test('klien lama {stempel: n} tetap diartikan berurutan; data lama tanpa b dibaca berurutan', async () => {
  const {rute, data} = siapkan();
  const token = await masukPeserta(rute, ani);
  const r = await kirim(rute, {aksi: 'simpan', kode: ani, token, misi: 2, stempel: 2});
  assert.equal(r.peserta.b[2], 0b011); assert.equal(r.peserta.s[2], 2);
  // simulasikan state lama (sebelum MRKT-141): hanya s[] jumlah
  data.monster.state.kartuMisi.p[budi] = {s: [3, 1, 0, 0, 0, 0, 0, 0, 0, 0], log: []};
  const g = (await rute['GET kartu-misi'].fn(null, '', new URL('http://x'))).body;
  const b = g.peserta.find((p) => p.kode === budi);
  assert.deepEqual(b.b.slice(0, 3), [0b111, 0b001, 0]); assert.equal(b.poin, 40);
});

test('admin atur bitmask bebas & log mencatat tingkat', async () => {
  const {admin} = siapkan();
  const b = new Array(10).fill(0); b[0] = 0b110; b[9] = 0b100;
  const d = await admin({aksi: 'atur', kode: ani, b});
  assert.equal(d.ok, true);
  const p = d.peserta.find((x) => x.kode === ani);
  assert.equal(p.b[0], 0b110); assert.equal(p.s[0], 2); assert.equal(p.poin, 30);
  const l = d.log.find((x) => x.misi === 0);
  assert.equal(l.dariB, 0); assert.equal(l.keB, 0b110); assert.equal(l.oleh, 'admin');
  assert.equal((await admin({aksi: 'atur', kode: ani, b: [8, 0, 0, 0, 0, 0, 0, 0, 0, 0]})).error, 'validation');
});

test('reset poin referral: semua peserta stempel Share Referral → 0, misi lain tetap, tercatat di log', async () => {
  const {admin} = siapkan();
  const s = (ref, lain) => { const a = new Array(10).fill(0); a[IDX_REFERRAL] = ref; a[0] = lain; return a; };
  await admin({aksi: 'atur', kode: ani, b: s(0b111, 0b001)});
  await admin({aksi: 'atur', kode: budi, b: s(0b010, 0)});
  const d = await admin({aksi: 'reset-referral'});
  assert.equal(d.ok, true); assert.equal(d.direset, 2);
  const a = d.peserta.find((x) => x.kode === ani), bd = d.peserta.find((x) => x.kode === budi);
  assert.equal(a.s[IDX_REFERRAL], 0); assert.equal(a.s[0], 1); assert.equal(a.poin, 10);
  assert.equal(bd.poin, 0); assert.equal(bd.peringkat, null);
  assert.ok(d.log.some((l) => l.kode === ani && l.misi === IDX_REFERRAL && l.oleh === 'admin reset referral' && l.ke === 0));
  assert.equal((await admin({aksi: 'reset-referral'})).direset, 0);
});
