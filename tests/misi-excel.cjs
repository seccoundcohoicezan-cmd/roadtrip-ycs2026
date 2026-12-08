// Uji impor/ekspor Excel Misi Pejuang (assets/js/misi-excel.js) — MRKT-120.
const test = require('node:test');
const assert = require('node:assert/strict');
const JX = require('../assets/js/jadwal-excel.js');
const MX = require('../assets/js/misi-excel.js');

test('template → baca ulang: contoh misi bawaan + sosial, tanpa galat', async () => {
  const rows = await JX.bacaXlsx(MX.templateXlsx([]));
  assert.deepEqual(rows[0], MX.KOLOM);
  const {misi, salah} = MX.misiDariTabel(rows);
  assert.deepEqual(salah, []);
  assert.deepEqual(misi.slice(0, 4).map((m) => m.jenis), ['latihan', 'ingat', 'gabung', 'bagi']);
  assert.ok(misi.filter((m) => m.jenis === 'link').length >= 5);
  assert.ok(misi.some((m) => /komen/i.test(m.judul)) && misi.some((m) => /follow/i.test(m.judul)));
});

test('template berisi misi saat ini', async () => {
  const kini = [{judul: 'Follow IG', sub: '@ycs', jenis: 'link', link: 'https://instagram.com/ycs'}, {judul: 'Latihan', sub: '', jenis: 'latihan', link: ''}];
  const {misi} = MX.misiDariTabel(await JX.bacaXlsx(MX.templateXlsx(kini)));
  assert.deepEqual(misi, kini);
});

test('jenis: kode, label, kata kunci; validasi link; baris kosong dilewati', () => {
  const {misi, salah} = MX.misiDariTabel([
    ['Judul', 'Keterangan', 'Jenis', 'Link'],
    ['Komen postingan', 'Tulis semangatmu', 'komen', 'https://instagram.com/p/1'],
    ['Subscribe', '', 'Buka link', 'https://youtube.com/@x'],
    ['Latihan', '', 'Selesaikan latihan', 'https://diabaikan.id'],
    ['Ingatkan live', '', 'pengingat', ''],
    ['', '', '', ''],
    ['Tanpa link', '', 'link', ''],
    ['Jenis aneh', '', 'terbang', 'https://x.id'],
    ['', 'tanpa judul', 'link', 'https://x.id'],
    ['Link http', '', 'follow', 'http://x.id'],
  ]);
  assert.deepEqual(misi.map((m) => [m.judul, m.jenis, m.link]), [
    ['Komen postingan', 'link', 'https://instagram.com/p/1'], ['Subscribe', 'link', 'https://youtube.com/@x'], ['Latihan', 'latihan', ''], ['Ingatkan live', 'ingat', ''],
  ]);
  assert.deepEqual(salah.map((x) => x.no), [7, 8, 9, 10]);
});

test('maks 50 misi', () => {
  const rows = [MX.KOLOM, ...Array.from({length: 60}, (_, i) => ['Misi ' + i, '', 'link', 'https://ycs.id/' + i])];
  const {misi, salah} = MX.misiDariTabel(rows);
  assert.equal(misi.length, 50); assert.match(salah[0].alasan, /maks\. 50/);
});
