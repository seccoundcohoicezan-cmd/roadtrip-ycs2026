// Uji masuk dari HP lain dengan kode email (MRKT-120): kode dikirim ke email terdaftar, diverifikasi sekali pakai.
const test = require('node:test');
const assert = require('node:assert/strict');
const {muat} = require('../server/gas-memori.cjs');
const {buatApi} = require('../server/api.cjs');

function siapkan() {
  const jam = {now: Date.parse('2026-12-09T10:00:00+07:00')};
  const app = muat(jam);
  app.get('siapkan');
  app.sheets['Satu Kata'].rows.push(['2026-12-01 10:00', 'k-1', 'maju', 'Jawa Tengah', 'web', 'YA', 'Fauzan Rahman', 'SMA 1', 'fauzan@mail.com', 'Ya', 3]);
  const terkirim = [];
  let siap = true;
  const smtp = {siap: () => siap, kirim: async (m) => { terkirim.push(m); }, info: () => ({})};
  const data = {app, tandai() {}, monster: {segarkan() {}, lihat: () => ({ok: true, fase: 'mati'}), state: {}}, tertunda: () => false, info: {}, adaSheet: false};
  const {rute} = buatApi(data, {smtp, tanpaTimer: true, now: () => jam.now});
  const masuk = (p, ip = '1.1.1.1') => rute['POST masuk'].fn(p, ip);
  const kodeTerakhir = () => (terkirim[terkirim.length - 1].teks.match(/\b(\d{6})\b/) || [])[1];
  return {jam, masuk, terkirim, kodeTerakhir, matikan: () => { siap = false; }};
}

test('email terdaftar: kode dikirim, kode benar memulihkan identitas & karakter; sekali pakai', async () => {
  const {masuk, terkirim, kodeTerakhir} = siapkan();
  let j = await masuk({aksi: 'kode', email: ' Fauzan@Mail.com '});
  assert.equal(j.kode, 200); assert.equal(j.body.terkirim, true);
  assert.equal(terkirim.length, 1); assert.equal(terkirim[0].ke, 'fauzan@mail.com');
  const kode = kodeTerakhir();
  assert.match(kode, /^\d{6}$/); assert.ok(terkirim[0].html.includes(kode));
  assert.ok(!JSON.stringify(j.body).includes(kode), 'kode tidak pernah dikirim balik ke browser');
  const salah = kode === '000000' ? '111111' : '000000';
  j = await masuk({aksi: 'cek', email: 'fauzan@mail.com', kode: salah});
  assert.equal(j.body.error, 'kode_salah'); assert.equal(j.body.sisa, 4);
  j = await masuk({aksi: 'cek', email: 'fauzan@mail.com', kode});
  assert.equal(j.kode, 200); assert.equal(j.body.terdaftar, true);
  assert.equal(j.body.identitas.nama, 'Fauzan Rahman'); assert.equal(j.body.identitas.email, 'fauzan@mail.com');
  assert.equal(j.body.entri.k, 'maju'); assert.ok(j.body.entri.m);
  j = await masuk({aksi: 'cek', email: 'fauzan@mail.com', kode});
  assert.equal(j.body.error, 'kode_kedaluwarsa', 'kode hanya bisa dipakai sekali');
});

test('email belum terdaftar: tidak ada email dikirim; kirim ulang dibatasi; kode kedaluwarsa 10 menit; 5x salah = hangus', async () => {
  const {jam, masuk, terkirim, kodeTerakhir} = siapkan();
  let j = await masuk({aksi: 'kode', email: 'orang@lain.com'});
  assert.equal(j.body.terdaftar, false); assert.equal(terkirim.length, 0);
  assert.equal((await masuk({aksi: 'kode', email: 'bukan-email'})).body.error, 'validation');
  await masuk({aksi: 'kode', email: 'fauzan@mail.com'});
  j = await masuk({aksi: 'kode', email: 'fauzan@mail.com'});
  assert.equal(j.kode, 429); assert.equal(j.body.error, 'tunggu');
  jam.now += 11 * 60e3;
  j = await masuk({aksi: 'cek', email: 'fauzan@mail.com', kode: kodeTerakhir()});
  assert.equal(j.body.error, 'kode_kedaluwarsa');
  await masuk({aksi: 'kode', email: 'fauzan@mail.com'});
  const benar = kodeTerakhir(), salah = benar === '000000' ? '111111' : '000000';
  for (let i = 0; i < 4; i++) assert.equal((await masuk({aksi: 'cek', email: 'fauzan@mail.com', kode: salah})).body.error, 'kode_salah');
  assert.equal((await masuk({aksi: 'cek', email: 'fauzan@mail.com', kode: salah})).body.error, 'kode_kedaluwarsa');
  assert.equal((await masuk({aksi: 'cek', email: 'fauzan@mail.com', kode: benar})).body.error, 'kode_kedaluwarsa', 'setelah 5x salah, kode benar pun tidak berlaku');
  // maks 5 kiriman per email per jam
  for (let i = 0; i < 3; i++) { jam.now += 61e3; assert.equal((await masuk({aksi: 'kode', email: 'fauzan@mail.com'})).body.terkirim, true); }
  jam.now += 61e3;
  assert.equal((await masuk({aksi: 'kode', email: 'fauzan@mail.com'})).body.error, 'terlalu_banyak');
});

test('SMTP belum diatur → email_mati (503)', async () => {
  const {masuk, matikan} = siapkan();
  matikan();
  const j = await masuk({aksi: 'kode', email: 'fauzan@mail.com'});
  assert.equal(j.kode, 503); assert.equal(j.body.error, 'email_mati');
});
