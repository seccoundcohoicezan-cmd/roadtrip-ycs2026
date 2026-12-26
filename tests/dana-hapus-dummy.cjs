// MRKT-139: admin bisa menghapus klaim Dana Kaget (uji coba) + pemenang dummy tampilan di papan beranda.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {muat} = require('../server/gas-memori.cjs');
const {buatApi} = require('../server/api.cjs');
const {buatDanaDummy} = require('../server/dana-dummy.cjs');
const T = (s) => Date.parse(s);
const uuid = () => crypto.randomUUID();

function siapDana(jam) {
  const app = muat(jam);
  app.get('siapkan');
  const sandi = app.sheets.Admin.rows[1][1];
  const {token} = app.post({aksi: 'admin-login', sandi});
  app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {dana_aktif: 'YA'}});
  const {kode} = app.post({aksi: 'admin-dana', sub: 'buat', token, total: '500000', min: '10000', maks: '50000', label: 'Live 25 Des'});
  const warga = (i) => app.post({aksi: 'kata-kirim', kata: 'jujur', karakter: 1, nama: 'Warga Ceria ' + i, sekolah: 'SMA ' + i, provinsi: 'Jawa Tengah', email: `w${i}@mail.com`, channelClicked: true, consent: true, requestId: uuid(), ipHash: 'w' + i});
  const klaim = (i) => app.post({aksi: 'dana-kirim', kontak: `w${i}@mail.com`, kodeAkses: kode, danaNomor: '0812000000' + String(i).padStart(2, '0'), hp: '0857000000' + String(i).padStart(2, '0'), requestId: uuid(), consent: true, perangkat: 'd' + i});
  return {app, token, kode, warga, klaim};
}

test('hapus klaim: baris hilang, sisa dana & jumlah penerima kode kembali, nomor tetap teks', () => {
  const {app, token, kode, warga, klaim} = siapDana({now: T('2026-12-25T19:00:00+07:00')});
  [1, 2, 3].forEach(warga);
  const r = [1, 2, 3].map(klaim);
  assert.ok(r.every((x) => x.ok));
  let d = app.post({aksi: 'admin-dana', token});
  const target = d.klaim.find((k) => k.nama === 'Warga Ceria 2');
  const sebelum = d.kode[0];
  assert.equal(app.post({aksi: 'admin-dana', token, sub: 'hapus', id: 'bukan-uuid'}).error, 'validation');
  assert.equal(app.post({aksi: 'admin-dana', token, sub: 'hapus', id: uuid()}).error, 'validation');
  assert.equal(app.post({aksi: 'admin-dana', sub: 'hapus', id: target.id}).ok, false, 'tanpa sesi admin ditolak');
  assert.equal(app.post({aksi: 'admin-dana', token, sub: 'hapus', id: target.id}).ok, true);
  d = app.post({aksi: 'admin-dana', token});
  assert.deepEqual(d.klaim.map((k) => k.nama).sort(), ['Warga Ceria 1', 'Warga Ceria 3']);
  assert.equal(d.kode[0].terbagi, sebelum.terbagi - target.nominal);
  assert.equal(d.kode[0].penerima, sebelum.penerima - 1);
  const rows = app.sheets['Klaim Dana Kaget'].rows;
  assert.equal(rows.length, 3, 'header + 2 klaim');
  assert.ok(rows.slice(1).every((x) => /^0812/.test(String(x[9]))), 'nomor DANA tetap berawalan 0');
  // Papan publik ikut berubah; orang yang dihapus bisa klaim lagi.
  assert.equal(app.get('dana').putaran[0].penerima, 2);
  assert.equal(klaim(2).ok, true);
  assert.equal(kode.length > 0, true);
});

test('dana dummy: nominal dalam rentang, muncul bertahap, digabung ke papan & ticker tanpa menyentuh data asli', () => {
  let t = T('2026-12-26T10:00:00+07:00');
  const st = {};
  const dd = buatDanaDummy({state: () => st, now: () => t});
  assert.equal(dd.gabung({ok: true, putaran: [], terbaru: []}).putaran.length, 0, 'nonaktif = tidak berubah');
  const r = dd.admin({aksi: 'dana-dummy-simpan', aktif: true, jumlah: 20, min: 30000, maks: 150000, sebar: 120});
  assert.equal(r.ok, true); assert.equal(r.daftar.length, 20);
  assert.ok(r.daftar.every((x) => x.rp >= 30000 && x.rp <= 150000 && x.rp % 1000 === 0));
  assert.ok(r.tampil > 0 && r.tampil < 20, 'sebagian sudah tampil, sisanya bertahap: ' + r.tampil);
  assert.equal(dd.admin({aksi: 'dana-dummy-simpan', aktif: true, jumlah: 5, min: 50000, maks: 40000, sebar: 0}).error, 'nominal_tidak_valid');
  const asli = {ok: true, putaran: [{label: 'Live 25 Des', terbagi: 30000, penerima: 2, habis: false, pemenang: [{n: 'Ani B.', p: 'Bali', rp: 20000}, {n: 'Budi C.', p: 'Bali', rp: 10000}]}],
    terbaru: [{n: 'Ani B.', p: 'Bali', rp: 20000, t: '2026-12-26T09:59:00+07:00'}]};
  const salinan = JSON.stringify(asli);
  const g = dd.gabung(asli);
  assert.equal(JSON.stringify(asli), salinan, 'respons asli tidak dimutasi');
  const p0 = g.putaran[0];
  assert.equal(p0.penerima, 2 + r.tampil);
  assert.ok(p0.pemenang.length <= 10 && p0.pemenang[0].rp >= 30000, 'dummy bernominal besar di atas papan');
  assert.ok(g.terbaru.length <= 8 && g.terbaru.some((x) => x.n === 'Ani B.'));
  for (let i = 1; i < g.terbaru.length; i++) assert.ok(Date.parse(g.terbaru[i - 1].t) >= Date.parse(g.terbaru[i].t), 'ticker urut terbaru');
  t += 3 * 3600e3;
  assert.equal(dd.gabung(asli).putaran[0].penerima, 22, 'setelah waktu sebaran semua tampil');
  // Tanpa putaran asli → papan "Dana Kaget" dibuat dari dummy.
  assert.equal(dd.gabung({ok: true, putaran: [], terbaru: []}).putaran[0].label, 'Dana Kaget');
  // Acak ulang mengganti daftar; mati = disembunyikan.
  const a = JSON.stringify(dd.admin({aksi: 'dana-dummy-lihat'}).daftar.map((x) => x.n));
  assert.notEqual(JSON.stringify(dd.admin({aksi: 'dana-dummy-simpan', aktif: true, jumlah: 20, min: 30000, maks: 150000, sebar: 120, acakUlang: true}).daftar.map((x) => x.n)), a);
  dd.admin({aksi: 'dana-dummy-simpan', aktif: false, jumlah: 20, min: 30000, maks: 150000, sebar: 120});
  assert.equal(dd.gabung(asli), asli);
});

test('API: GET dana memuat dummy; admin-primer dana-dummy butuh sesi admin', async () => {
  const {app, token} = siapDana({now: Date.now()});
  const data = {app, tandai() {}, monster: {state: {}, segarkan() {}, lihat: () => ({ok: true, fase: 'mati'}), pemenangPublik: () => ({ok: true, pemenang: []})}, tertunda: () => false, info: {}, adaSheet: false};
  const {rute} = buatApi(data, {tanpaTimer: true});
  const u = new URL('http://x/api/dana');
  assert.equal((await rute['POST admin'].fn({aksi: 'admin-primer', token: 'x'.repeat(40), perintah: 'dana-dummy', data: {aksi: 'dana-dummy-lihat'}}, '')).body.error, 'sesi_habis');
  const s = await rute['POST admin'].fn({aksi: 'admin-primer', token, perintah: 'dana-dummy', data: {aksi: 'dana-dummy-simpan', aktif: true, jumlah: 10, min: 30000, maks: 150000, sebar: 0}}, '');
  assert.equal(s.body.ok, true); assert.equal(s.body.tampil, 10);
  const g = await rute['GET dana'].fn(null, '', u);
  assert.equal(g.body.putaran[0].penerima, 10);
  assert.ok(g.body.terbaru.length === 8 && g.body.terbaru.every((x) => x.rp >= 30000));
  assert.equal(app.sheets['Klaim Dana Kaget'].rows.length <= 1, true, 'dummy tidak masuk Sheet');
  assert.equal(data.monster.state.danaDummy.jumlah, 10, 'konfigurasi tersimpan di state server');
});
