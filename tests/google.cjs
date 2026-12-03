// Login Google (MRKT-105): verifikasi ID token (server/google.cjs) + endpoint POST /api/google & gabung festival via Google.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {muat} = require('../server/gas-memori.cjs');
const {buatApi} = require('../server/api.cjs');
const {buatGoogle} = require('../server/google.cjs');

const CID = 'uji-123.apps.googleusercontent.com';
const {publicKey, privateKey} = crypto.generateKeyPairSync('rsa', {modulusLength: 2048});
const lain = crypto.generateKeyPairSync('rsa', {modulusLength: 2048});
const jwk = {...publicKey.export({format: 'jwk'}), kid: 'k1', alg: 'RS256', use: 'sig'};
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(isi = {}, o = {}) {
  const t = Math.floor(Date.now() / 1000);
  const h = b64({alg: 'RS256', kid: o.kid || 'k1', typ: 'JWT'});
  const p = b64({iss: 'https://accounts.google.com', aud: CID, sub: '1', email: 'Ani.Lestari@gmail.com', email_verified: true, name: 'Ani Lestari', picture: 'https://lh3.googleusercontent.com/a/x', iat: t, exp: t + 3600, ...isi});
  const sig = crypto.sign('RSA-SHA256', Buffer.from(h + '.' + p), o.kunci || privateKey).toString('base64url');
  return h + '.' + p + '.' + sig;
}
let ambil = 0;
const g = (o = {}) => buatGoogle({clientId: CID, ambilJwks: async () => { ambil++; return {keys: [jwk], maxAge: 3600}; }, ...o});

test('verifikasi: token sah diterima, email dinormalkan, JWKS di-cache', async () => {
  ambil = 0;
  const v = g();
  const r = await v.verifikasi(token());
  assert.deepEqual(r, {ok: true, email: 'ani.lestari@gmail.com', nama: 'Ani Lestari', foto: 'https://lh3.googleusercontent.com/a/x'});
  await v.verifikasi(token());
  assert.equal(ambil, 1);
});

test('verifikasi: tanda tangan palsu, aud/iss salah, kedaluwarsa, email belum verifikasi ditolak', async () => {
  const v = g();
  const t = Math.floor(Date.now() / 1000);
  assert.equal((await v.verifikasi(token({}, {kunci: lain.privateKey}))).error, 'google_tidak_sah');
  assert.equal((await v.verifikasi(token({aud: 'lain.apps.googleusercontent.com'}))).error, 'google_tidak_sah');
  assert.equal((await v.verifikasi(token({iss: 'https://evil.example'}))).error, 'google_tidak_sah');
  assert.equal((await v.verifikasi(token({exp: t - 600}))).error, 'google_tidak_sah');
  assert.equal((await v.verifikasi(token({}, {kid: 'tidak-ada'}))).error, 'google_tidak_sah');
  assert.equal((await v.verifikasi(token({email_verified: false}))).error, 'google_email_belum_verifikasi');
  assert.equal((await v.verifikasi('abc')).error, 'google_tidak_sah');
  assert.equal((await v.verifikasi(token().replace(/\.[^.]+\./, '.' + b64({aud: CID, iss: 'accounts.google.com', exp: t + 99, email: 'x@y.id', email_verified: true}) + '.'))).error, 'google_tidak_sah');
});

test('verifikasi: tanpa GOOGLE_CLIENT_ID fitur mati', async () => {
  assert.equal((await g({clientId: ''}).verifikasi(token())).error, 'google_mati');
});

function siapkan() {
  const app = muat();
  app.get('siapkan');
  const data = {app, tandai() {}, monster: {segarkan() {}, lihat: () => ({ok: true, fase: 'mati'}), pemenangPublik: () => ({ok: true, pemenang: []})}, tertunda: () => false, info: {}, adaSheet: false};
  return {app, rute: buatApi(data, {google: g()}).rute};
}
const url = new URL('http://x/api/google');
const kirimKata = (rute, extra) => rute['POST kata'].fn({aksi: 'kirim', kata: 'maju', karakter: 3, nama: 'Ani Lestari', sekolah: 'SMAN 1 Semarang', provinsi: 'Jawa Tengah', channelClicked: true, consent: true, requestId: crypto.randomUUID(), perangkat: 'p'.repeat(20), ...extra}, '1.2.3.4', url);

test('config memuat Client ID Google (publik) untuk tombol login', async () => {
  const {rute} = siapkan();
  assert.equal((await rute['GET config'].fn(null, '', url)).body.google, CID);
});

test('POST google: belum warga → nama & email untuk form; gabung via Google memakai email dari token', async () => {
  const {rute} = siapkan();
  const a = await rute['POST google'].fn({credential: token()}, '', url);
  assert.equal(a.kode, 200);
  assert.deepEqual([a.body.terdaftar, a.body.email, a.body.nama], [false, 'ani.lestari@gmail.com', 'Ani Lestari']);
  // email isian diabaikan: yang dipakai email terverifikasi Google
  const k = await kirimKata(rute, {email: 'palsu@contoh.id', google: token()});
  assert.equal(k.kode, 200, JSON.stringify(k.body));
  const b = await rute['POST google'].fn({credential: token()}, '', url);
  assert.equal(b.body.terdaftar, true);
  assert.deepEqual(b.body.entri, {n: 'Ani L.', k: 'maju', p: 'Jawa Tengah', m: 3});
  assert.deepEqual(b.body.identitas, {nama: 'Ani Lestari', sekolah: 'SMAN 1 Semarang', provinsi: 'Jawa Tengah', email: 'ani.lestari@gmail.com', wa: ''});
  assert.equal((await rute['POST google'].fn({credential: token({email: 'palsu@contoh.id'})}, '', url)).body.terdaftar, false);
});

test('POST google: warga lama (daftar manual dengan email sama) langsung masuk; token salah 401', async () => {
  const {rute} = siapkan();
  assert.equal((await kirimKata(rute, {email: 'ani.lestari@gmail.com'})).kode, 200);
  const b = await rute['POST google'].fn({credential: token()}, '', url);
  assert.equal(b.body.terdaftar, true);
  assert.equal(b.body.entri.k, 'maju');
  const x = await rute['POST google'].fn({credential: token({}, {kunci: lain.privateKey})}, '', url);
  assert.equal(x.kode, 401);
  const y = await kirimKata(rute, {google: token({}, {kunci: lain.privateKey})});
  assert.equal(y.kode, 401);
});
