// MRKT-139: kolom "Link rekaman" di Jadwal Live — disimpan sebagai baris platform "Rekaman" di Sheet,
// ditempel ke live-nya di config publik, dan tidak pernah muncul sebagai live sendiri.
const test = require('node:test');
const assert = require('node:assert/strict');
const JX = require('../assets/js/jadwal-excel.js');
const {muat} = require('./_mock-gas.cjs');
const T = (s) => Date.parse(s);

const G = (judul, mulai, selesai, extra = {}) => ({judul, mulai, selesai, yt: '', tt: '', rekaman: '', lainPlat: '', lain: '', cadangan: '', tampil: 'YA', ...extra});

test('pecah ↔ gabung: link rekaman jadi baris "Rekaman" dan kembali utuh', () => {
  const g = [G('Sunset', '2026-12-25 15:00', '2026-12-25 17:00', {yt: 'https://yt/live', tt: 'https://tt', rekaman: 'https://yt/rec', cadangan: 'https://cad'}),
    G('Hanya rekaman', '2026-12-26 08:00', '2026-12-26 09:00', {rekaman: 'https://yt/rec2'})];
  const rows = JX.pecah(g);
  assert.deepEqual(rows.map((r) => [r[0], r[1], r[4], r[5]]), [
    ['Sunset', 'YouTube', 'https://yt/live', 'https://cad'], ['Sunset', 'TikTok', 'https://tt', 'https://cad'], ['Sunset', 'Rekaman', 'https://yt/rec', ''],
    ['Hanya rekaman', 'YouTube', '', ''], ['Hanya rekaman', 'Rekaman', 'https://yt/rec2', ''],
  ]);
  assert.deepEqual(JX.gabung(rows), g);
});

test('Excel: kolom Link rekaman dibaca & ditulis; template bolak-balik', async () => {
  const {grup, salah} = JX.jadwalDariTabel([JX.KOLOM, ['A', '2026-12-25 17:00', '2026-12-25 19:00', 'https://yt', '', 'https://rec'], ['B', '2026-12-25 17:00', '2026-12-25 19:00', '', '', 'http://x']]);
  assert.equal(grup[0].rekaman, 'https://rec');
  assert.deepEqual(salah.map((x) => x.alasan), ['link rekaman harus diawali https://']);
  const g = [G('A', '2026-12-25 16:00', '2026-12-25 18:00', {yt: 'https://yt', rekaman: 'https://rec'})];
  assert.deepEqual(JX.jadwalDariTabel(await JX.bacaXlsx(JX.templateXlsx(g))).grup, g);
  // Format lama (1 baris per platform) dengan platform "Rekaman".
  const lama = JX.jadwalDariTabel([['Judul', 'Platform', 'Mulai (WIB)', 'Selesai (WIB)', 'Link'], ['A', 'YouTube', '2026-12-25 16:00', '2026-12-25 18:00', 'https://yt'], ['A', 'rekaman', '2026-12-25 16:00', '2026-12-25 18:00', 'https://rec']]);
  assert.deepEqual(lama.grup, g);
});

test('config publik: rekaman menempel ke live-nya, baris Rekaman tidak jadi live sendiri', () => {
  const app = muat({now: T('2026-12-25T10:00:00+07:00')});
  app.get('siapkan');
  const sandi = app.sheets.Admin.rows[1][1];
  const {token} = app.post({aksi: 'admin-login', sandi});
  const baris = JX.pecah([
    G('Sunset', '2026-12-25 16:00', '2026-12-25 18:00', {yt: 'https://yt/live', tt: 'https://tt', rekaman: 'https://yt/rec', cadangan: 'https://cad'}),
    G('Musik', '2026-12-25 20:00', '2026-12-25 21:30', {yt: 'https://yt/musik'}),
  ]);
  assert.equal(app.post({aksi: 'admin-simpan-live', token, baris}).ok, true);
  const live = app.get('config').live;
  assert.deepEqual(live.map((l) => [l.judul, l.platform, l.link, l.rekaman || '']), [
    ['Sunset', 'YouTube', 'https://yt/live', 'https://yt/rec'], ['Sunset', 'TikTok', 'https://tt', 'https://yt/rec'], ['Musik', 'YouTube', 'https://yt/musik', ''],
  ]);
  // Admin membaca kembali baris mentah → tabel tetap punya link rekaman.
  const data = app.post({aksi: 'admin-data', token});
  assert.equal(JX.gabung(data.live)[0].rekaman, 'https://yt/rec');
});
