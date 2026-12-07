// Uji API publik server (server/api.cjs): status HTTP, cache, whitelist field, reveal berbasis jam server, twibbon, admin.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {muat} = require('../server/gas-memori.cjs');
const {buatApi, FORMULIR} = require('../server/api.cjs');

function siapkan(jam = {}) {
  const app = muat(jam);
  app.get('siapkan');
  const data = {app, tandai() {}, monster: {segarkan() {}, lihat: () => ({ok: true, fase: 'mati'}), pemenangPublik: () => ({ok: true, pemenang: []})}, tertunda: () => false, info: {}, adaSheet: false};
  return {app, rute: buatApi(data).rute};
}
const url = (q = '') => new URL('http://x/api/' + q);

test('reveal ditolak 425 sebelum waktu pengumuman (jam server) dan tidak membaca data finalis', async () => {
  const {app, rute} = siapkan({now: Date.now()});
  const asli = app.get;
  const dipanggil = [];
  app.get = (aksi) => { dipanggil.push(aksi); return aksi === 'config' ? {ok: true, pengumuman: new Date(Date.now() + 60000).toISOString()} : asli(aksi); };
  const j = await rute['GET reveal'].fn(null, '1.1.1.1', url('reveal'));
  assert.equal(j.kode, 425); assert.equal(j.body.error, 'belum_waktunya');
  assert.match(j.cache, /s-maxage=\d+/); assert.ok(Number(j.header['Retry-After']) >= 1);
  assert.ok(!dipanggil.includes('reveal'));
});

test('config & kata: cache CDN, tanpa field rahasia', async () => {
  const {rute} = siapkan();
  const c = await rute['GET config'].fn(null, '', url('config'));
  assert.equal(c.kode, 200); assert.match(c.cache, /s-maxage=30/); assert.equal(c.body.now, undefined);
  assert.ok(!JSON.stringify(c.body).includes('YCS-'), 'kode akses Dana Kaget tidak bocor');
  const k = await rute['GET kata'].fn(null, '', url('kata'));
  assert.equal(k.kode, 200); assert.match(k.cache, /s-maxage=60/);
});

test('formulir: aksi tidak dikenal 400, field di luar whitelist dibuang, IP hanya dikirim sebagai hash', async () => {
  const {app, rute} = siapkan();
  let dikirim = null;
  const asli = app.post;
  app.post = (p) => { dikirim = p; return asli(p); };
  assert.equal((await rute['POST kata'].fn({aksi: 'hapus'}, '1.2.3.4', url())).kode, 400);
  await rute['POST kata'].fn({aksi: 'kirim', kata: 'maju', nama: 'Ani', admin: true, token: 'x'}, '1.2.3.4', url());
  assert.equal(dikirim.aksi, 'kata-kirim'); assert.equal(dikirim.admin, undefined); assert.equal(dikirim.token, undefined);
  assert.ok(dikirim.ipHash && dikirim.ipHash.length === 32 && !dikirim.ipHash.includes('1.2.3.4'));
  assert.deepEqual(Object.keys(FORMULIR).sort(), ['dana', 'kata', 'klaim', 'survei']);
});

test('twibbon: validasi 400, gagal simpan 502, sukses 200 dengan requestId', async () => {
  const {app, rute} = siapkan();
  const p = {name: 'Nama Uji', school: 'Sekolah Uji', email: 'uji@example.com', frame: 'squad', requestId: crypto.randomUUID(), channelClicked: true, consent: true};
  assert.equal((await rute['POST twibbon'].fn({...p, email: 'salah'}, '', url())).kode, 400);
  const asli = app.post;
  app.post = () => ({ok: false, error: 'save_failed'});
  assert.equal((await rute['POST twibbon'].fn(p, '', url())).kode, 502);
  app.post = asli;
  const ok = await rute['POST twibbon'].fn(p, '', url());
  assert.equal(ok.kode, 200); assert.equal(ok.body.requestId, p.requestId);
});

test('admin: aksi di luar daftar ditolak, sesi salah 401, login benar mendapat token', async () => {
  const {app, rute} = siapkan();
  assert.equal((await rute['POST admin'].fn({aksi: 'twibbon'}, '', url())).kode, 400);
  assert.equal((await rute['POST admin'].fn({aksi: 'admin-data', token: 'x'.repeat(50)}, '', url())).kode, 401);
  assert.equal((await rute['POST admin'].fn({aksi: 'admin-primer', token: 'x'.repeat(50), perintah: 'status'}, '', url())).kode, 401);
  const l = await rute['POST admin'].fn({aksi: 'admin-login', sandi: app.sheets.Admin.rows[1][1]}, '', url());
  assert.equal(l.kode, 200); assert.ok(l.body.token);
  const s = await rute['POST admin'].fn({aksi: 'admin-primer', token: l.body.token, perintah: 'status'}, '', url());
  assert.equal(s.body.ok, true);
});

test('daftar festival dengan nomor WhatsApp (tanpa email): valid, 1 nomor = 1 warga, bisa masuk Lawan Monster', async () => {
  const {app, rute} = siapkan();
  const kirim = (extra) => rute['POST kata'].fn({aksi: 'kirim', kata: 'maju', karakter: 2, nama: 'Raka Pratama', sekolah: 'SMA 1', provinsi: 'Bali', channelClicked: true, consent: true, requestId: crypto.randomUUID(), ...extra}, '9.9.9.9', url());
  assert.equal((await kirim({wa: '12345'})).kode, 400, 'nomor tidak valid & tanpa email ditolak');
  const a = await kirim({wa: '0812-3456-7890'});
  assert.equal(a.kode, 200); assert.equal(a.body.ok, true);
  const b = await kirim({wa: '+62 812 3456 7890'});
  assert.equal(b.body.sudah, true, 'nomor yang sama (format lain) = warga yang sama');
  const baris = app.sheets['Satu Kata'].rows.at(-1);
  assert.equal(String(baris[11]), '6281234567890'); assert.equal(baris[8], '');
  const {buatMonster} = require('../server/monster.cjs');
  const m = buatMonster(app, {rahasia: 'r'.repeat(40)});
  const masuk = m.masuk({perangkat: 'dev-wa-aaaaaaaaaaaaa', wa: '081234567890'}, '1.1.1.1');
  assert.equal(masuk.ok, true); assert.equal(masuk.nama, 'Raka P.');
});

test('gambar pop-up: unggah lewat admin-primer, dilayani biner dengan cache sesuai versi', async () => {
  const {app, rute} = siapkan();
  const {token} = app.post({aksi: 'admin-login', sandi: app.sheets.Admin.rows[1][1]});
  const kosong = await rute['GET popup-gambar'].fn(null, '', url('popup-gambar'));
  assert.equal(kosong.kode, 404);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const tolak = await rute['POST admin'].fn({aksi: 'admin-primer', token: 'x'.repeat(40), perintah: 'popup-gambar', data: {gambar: 'data:image/png;base64,' + png.toString('base64')}}, '');
  assert.equal(tolak.body.error, 'sesi_habis');
  const salah = await rute['POST admin'].fn({aksi: 'admin-primer', token, perintah: 'popup-gambar', data: {gambar: 'data:image/svg+xml;base64,PHN2Zz4='}}, '');
  assert.equal(salah.body.error, 'gambar_tidak_valid');
  const ok = await rute['POST admin'].fn({aksi: 'admin-primer', token, perintah: 'popup-gambar', data: {gambar: 'data:image/png;base64,' + png.toString('base64')}}, '');
  assert.equal(ok.body.ok, true);
  assert.match(ok.body.url, /^\/api\/popup-gambar\?v=[\w-]+$/);
  const g = await rute['GET popup-gambar'].fn(null, '', new URL('http://x' + ok.body.url));
  assert.equal(g.kode, 200); assert.equal(g.header['Content-Type'], 'image/png');
  assert.ok(Buffer.compare(g.mentah, png) === 0);
  assert.match(g.cache, /immutable/);
  const lama = await rute['GET popup-gambar'].fn(null, '', url('popup-gambar?v=lama'));
  assert.doesNotMatch(lama.cache, /immutable/);
  // URL hasil unggah lolos validasi pengaturan
  assert.equal(app.post({aksi: 'admin-simpan-pengaturan', token, nilai: {popup_aktif: 'YA', popup_gambar: ok.body.url}}).ok, true);
  assert.equal(app.get('config').popup.gambar, ok.body.url);
});

test('popup-tampil: alamat tetap gambar pop-up (LCP) — Drive diambil sekali & disimpan, mati → 404', async () => {
  const {buatPopupTampil} = require('../server/popup-tampil.cjs');
  const ID = 'https://lh3.googleusercontent.com/d/1Zaean0Wv85UW2H6keEcFoYON3suwhui9';
  let cfg = {ok: true, popup: {aktif: true, gambar: ID + '=w800-rw'}};
  let t = 1000;
  const diminta = [];
  let gagal = false;
  const ambil = async (u) => {
    diminta.push(u);
    if (gagal) throw new Error('jaringan');
    return {ok: true, headers: new Map([['content-type', 'image/webp']]), arrayBuffer: async () => new TextEncoder().encode('webp:' + u).buffer};
  };
  const unggahan = {ambil: () => ({v: 'abc', mime: 'image/png', buf: Buffer.from('png')})};
  const fn = buatPopupTampil({config: () => cfg, gambar: unggahan, ambil, jam: () => t});

  const [a, b] = await Promise.all([fn(null, '', url('popup-tampil?w=640')), fn(null, '', url('popup-tampil?w=640'))]);
  assert.equal(a.kode, 200); assert.equal(a.header['Content-Type'], 'image/webp');
  assert.equal(a.mentah.toString(), 'webp:' + ID + '=w640-rw-l75');
  assert.match(a.cache, /max-age=60/);
  assert.equal(b.mentah.toString(), a.mentah.toString());
  assert.deepEqual(diminta, [ID + '=w640-rw-l75']); // dua permintaan bersamaan → satu unduhan

  const besar = await fn(null, '', url('popup-tampil?w=9999')); // lebar tak dikenal → 800
  assert.equal(besar.mentah.toString(), 'webp:' + ID + '=w800-rw-l75');
  const hp = await fn(null, '', url('popup-tampil?w=480')); // HP (MRKT-118)
  assert.equal(hp.mentah.toString(), 'webp:' + ID + '=w480-rw-l75');

  // Drive gagal setelah kedaluwarsa → salinan lama tetap dilayani
  t += 11 * 60 * 1000; gagal = true;
  const lama = await fn(null, '', url('popup-tampil?w=640'));
  assert.equal(lama.kode, 200); assert.equal(lama.mentah.toString(), a.mentah.toString());

  cfg = {ok: true, popup: {aktif: true, gambar: '/api/popup-gambar?v=abc'}};
  const u = await fn(null, '', url('popup-tampil?w=640'));
  assert.equal(u.kode, 200); assert.equal(u.header['Content-Type'], 'image/png');

  cfg = {ok: true, popup: {aktif: true, gambar: 'https://contoh.id/a.webp'}};
  const r = await fn(null, '', url('popup-tampil'));
  assert.equal(r.kode, 302); assert.equal(r.header.Location, 'https://contoh.id/a.webp');

  cfg = {ok: true, popup: {aktif: false}};
  assert.equal((await fn(null, '', url('popup-tampil'))).kode, 404);
  cfg = {ok: true, popup: {aktif: true, gambar: 'javascript:alert(1)'}};
  assert.equal((await fn(null, '', url('popup-tampil'))).kode, 404);

  // Drive gagal tanpa salinan → 502 (img onerror menyembunyikan gambar, pop-up tetap tampil)
  cfg = {ok: true, popup: {aktif: true, gambar: 'https://lh3.googleusercontent.com/d/2Zaean0Wv85UW2H6keEcFoYON3suwhui9=w800-rw'}};
  assert.equal((await fn(null, '', url('popup-tampil'))).kode, 502);
});

test('popup-tampil terdaftar di rute API & mengikuti pengaturan admin', async () => {
  const {rute} = siapkan();
  const j = await rute['GET popup-tampil'].fn(null, '', url('popup-tampil?w=640'));
  assert.equal(j.kode, 404); // pop-up bawaan mati
});

test('CORS: daftar ALLOWED_ORIGINS + pola wildcard https://*.stekom.ac.id, domain lain ditolak', async () => {
  const {buatHttp} = require('../server/http.cjs');
  const {app} = siapkan();
  const data = {app, siap: true, tandai() {}, tertunda: () => 0, info: {}, monster: {segarkan() {}, lihat: () => ({ok: true, fase: 'tidak_ada'}), pemenangPublik: () => ({ok: true, pemenang: []})}};
  const server = buatHttp(data, {origins: 'https://ycs.topstar.id,https://roadtrip-ycs2026.vercel.app,https://*.stekom.ac.id', log: () => {}});
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const acao = async (origin) => (await fetch(`http://127.0.0.1:${port}/api/now`, {headers: {Origin: origin}})).headers.get('access-control-allow-origin');
  try {
    assert.equal(await acao('https://roadtrip-ycs2026.vercel.app'), 'https://roadtrip-ycs2026.vercel.app');
    assert.equal(await acao('https://ycs.stekom.ac.id'), 'https://ycs.stekom.ac.id');
    assert.equal(await acao('https://ycs.topstar.id'), 'https://ycs.topstar.id');
    assert.equal(await acao('https://ycs.topstar.id.jahat.com'), null);
    assert.equal(await acao('https://jahat.example.com'), null);
    assert.equal(await acao('https://stekom.ac.id.jahat.com'), null);
    assert.equal(await acao('http://ycs.stekom.ac.id'), null, 'hanya https');
  } finally { server.close(); }
});
