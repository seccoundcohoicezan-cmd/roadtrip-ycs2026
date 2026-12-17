// Uji pantau data masuk (MRKT-135): laporan admin realtime + diagnosis angka "Warga festival" beku.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {muat} = require('../server/gas-memori.cjs');
const {buatApi} = require('../server/api.cjs');
const {buatPantau} = require('../server/pantau.cjs');

function siapkan() {
  const app = muat({});
  app.get('siapkan');
  const data = {app, siap: true, tandai() {}, monster: {state: {}, segarkan() {}, lihat: () => ({ok: true, fase: 'mati'}), pemenangPublik: () => ({ok: true, pemenang: []})}, tertunda: () => false, info: {}, adaSheet: false};
  return {app, rute: buatApi(data, {tanpaTimer: true}).rute};
}
const url = (q = '') => new URL('http://x/api/' + q);
async function login(app, rute) {
  const l = await rute['POST admin'].fn({aksi: 'admin-login', sandi: app.sheets.Admin.rows[1][1]}, '', url());
  return l.body.token;
}
const kirimKata = (rute, i, extra = {}) => rute['POST kata'].fn({aksi: 'kirim', kata: 'maju', karakter: 2, nama: 'Warga Uji' + i, sekolah: 'SMA 1', email: `w${i}@contoh.id`, provinsi: 'Bali', channelClicked: true, consent: true, requestId: crypto.randomUUID(), ...extra}, '10.0.0.' + i, url());

test('pantau: butuh sesi admin', async () => {
  const {rute} = siapkan();
  const j = await rute['POST admin'].fn({aksi: 'admin-primer', token: 'x'.repeat(50), perintah: 'pantau'}, '', url());
  assert.equal(j.kode, 401);
});

test('pantau: warga pembuka "kurangi otomatis" membuat angka publik beku, kiriman baru tercatat', async () => {
  const {app, rute} = siapkan();
  const token = await login(app, rute);
  const adm = (perintah, data) => rute['POST admin'].fn({aksi: 'admin-primer', token, perintah, data}, '', url());
  await adm('monster', {aksi: 'dummy-atur', aktif: true, jumlah: 50, pejuang: 0, kurangi: true});

  const awal = (await rute['GET kata'].fn(null, '', url('kata'))).body;
  for (let i = 1; i <= 3; i++) assert.equal((await kirimKata(rute, i)).body.ok, true);
  assert.equal((await kirimKata(rute, 1)).body.sudah, true, 'email sama = sudah terdaftar');
  assert.equal((await kirimKata(rute, 9, {kata: 'dua kata'})).kode, 400);
  const akhir = (await rute['GET kata'].fn(null, '', url('kata'))).body;
  assert.equal(akhir.total, awal.total, 'total publik tidak bergerak selama warga asli < target pembuka');

  const j = await adm('pantau');
  assert.equal(j.kode, 200); assert.equal(j.cache, 'no-store');
  const d = j.body;
  assert.equal(d.ok, true);
  assert.equal(d.satuKata.baris, 3); assert.equal(d.satuKata.tampil, 3);
  assert.equal(d.satuKata.sepuluhMenit, 3); assert.equal(d.satuKata.perMenit.length, 60);
  assert.equal(d.satuKata.perMenit.reduce((a, b) => a + b, 0), 3);
  assert.equal(d.satuKata.terbaru[0].kata, 'maju');
  assert.ok(!JSON.stringify(d).includes('@contoh.id'), 'email tidak ikut di laporan');
  assert.equal(d.angka.asli, 3); assert.equal(d.angka.dummyTampil, 47); assert.equal(d.angka.totalPublik, 50);
  assert.equal(d.angka.warga, 50 + d.angka.duta);
  assert.equal(d.angka.beku, true);
  assert.match(d.angka.catatan[0].teks, /BEKU/);
  assert.equal(d.kiriman.per.kata.ok, 3); assert.equal(d.kiriman.per.kata.sudah, 1); assert.equal(d.kiriman.per.kata.galat, 1);
  assert.equal(d.kiriman.galatTerbaru[0].galat, 'validation');
  assert.equal(typeof d.server.hidupSejak, 'string');

  await adm('monster', {aksi: 'dummy-atur', aktif: true, jumlah: 50, pejuang: 0, kurangi: false});
  const lepas = (await adm('pantau')).body;
  assert.equal(lepas.angka.beku, false); assert.equal(lepas.angka.totalPublik, 53);
});

test('pantau: hitungan per menit, hari ini, dan provinsi tidak baku', () => {
  const t = Date.parse('2026-12-17T07:30:00Z'); // 14.30 WIB
  const p = buatPantau({now: () => t});
  const wib = (ms) => new Date(ms + 7 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
  const waktuMs = (v) => Date.parse(String(v).replace(' ', 'T') + '+07:00');
  const baris = [['Waktu'], [wib(t - 2 * 86400000), 'a', 'x', 'Bali', 'web', 'YA'], [wib(t - 5 * 3600000), 'b', 'y', 'Bali', 'web', 'TIDAK'],
    [wib(t - 30 * 60000), 'c', 'z', 'Bali', 'web', 'YA'], [wib(t), 'd', 'w', 'Bali', 'duta-1', 'YA'], ['', '', '', '', '', '']];
  const s = p.bedahSatuKata(baris, waktuMs, t);
  assert.equal(s.baris, 4); assert.equal(s.tampil, 3); assert.equal(s.disembunyikan, 1);
  assert.equal(s.hariIni, 3); assert.equal(s.satuJam, 2); assert.equal(s.sepuluhMenit, 1);
  assert.equal(s.perMenit[59], 1); assert.equal(s.perMenit[29], 1);
  assert.equal(s.terakhir, new Date(t).toISOString()); assert.equal(s.terbaru[0].sumber, 'duta-1');
  const pr = p.bedahProvinsi([['A', 'k', 'Bali'], ['B', 'k', 'D.I. Yogyakarta'], ['C', 'k', 'Kot. Semarang'], ['D', 'k', 'D.I. Yogyakarta']]);
  assert.equal(pr.terhitung, 3); assert.equal(pr.baku, 1);
  assert.deepEqual(pr.tidakBaku[0], {nama: 'D.I. Yogyakarta', jumlah: 2});
});
