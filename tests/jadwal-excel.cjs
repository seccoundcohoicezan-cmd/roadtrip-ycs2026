// Uji impor/ekspor Excel Jadwal Live (assets/js/jadwal-excel.js) — MRKT-110.
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const JX = require('../assets/js/jadwal-excel.js');

test('normalWaktu: format umum Excel/Indonesia', () => {
  const kasus = {
    '2026-10-22 19:00': '2026-10-22 19:00', '2026/10/22 19.00': '2026-10-22 19:00', '22/10/2026 19:00': '2026-10-22 19:00',
    '22-10-2026 07:00 PM': '2026-10-22 19:00', '10/22/2026 07:00 PM': '2026-10-22 19:00', '22 Okt 2026 19:00 WIB': '2026-10-22 19:00',
    '2026-10-22T19:00': '2026-10-22 19:00', '46317.791666666664': '2026-10-22 19:00', '31/02/2026 10:00': '', 'besok': '', '': '', '2026-10-22 25:00': '',
  };
  for (const [a, b] of Object.entries(kasus)) assert.equal(JX.normalWaktu(a), b, a);
  assert.equal(JX.normalWaktu({seri: 46317.791666666664}), '2026-10-22 19:00');
});

test('jadwalDariTabel: header fleksibel, validasi, default', () => {
  const {baris, salah} = JX.jadwalDariTabel([
    ['Judul', 'Platform', 'Mulai (WIB)', 'Selesai (WIB)', 'Link', 'Link cadangan', 'Tampil'],
    ['Live A', 'instagram', '22/10/2026 19:00', '22/10/2026 20:00', 'https://instagram.com/x', '', ''],
    ['Live B', 'Facebook', '2026-11-12 19:00', '2026-11-12 18:00', '', '', 'YA'],
    ['Live C', '', '2026-11-16 19:00', '2026-11-16 20:30', 'http://x', '', ''],
    ['', '', '', '', '', '', ''],
    ['Live D', 'Zoom', {seri: 46317.75}, {seri: 46317.8125}, '', 'https://b.id', 'tidak'],
  ]);
  assert.deepEqual(baris, [
    ['Live A', 'Instagram', '2026-10-22 19:00', '2026-10-22 20:00', 'https://instagram.com/x', '', 'YA'],
    ['Live D', 'Zoom', '2026-10-22 18:00', '2026-10-22 19:30', '', 'https://b.id', 'TIDAK'],
  ]);
  assert.deepEqual(salah.map((x) => [x.no, x.alasan]), [[3, 'selesai harus setelah mulai'], [4, 'link harus diawali https://']]);
  // Urutan kolom diacak + tanpa header dikenali → posisi default.
  const acak = JX.jadwalDariTabel([['Tampil', 'Link cadangan', 'Link', 'Selesai', 'Mulai', 'Judul'], ['YA', '', 'https://a.id', '2026-01-01 11:00', '2026-01-01 10:00', 'X']]);
  assert.deepEqual(acak.baris, [['X', 'YouTube', '2026-01-01 10:00', '2026-01-01 11:00', 'https://a.id', '', 'YA']]);
  const tanpaHeader = JX.jadwalDariTabel([['X', 'TikTok', '2026-01-01 10:00', '2026-01-01 11:00']]);
  assert.equal(tanpaHeader.baris.length, 1);
});

test('templateXlsx → bacaXlsx bolak-balik (stored)', async () => {
  const jadwal = [['Kenalan & <YCS> "Squad"', 'Instagram', '2026-10-22 19:00', '2026-10-22 20:00', 'https://a.id/?x=1&y=2', '', 'YA']];
  const rows = await JX.bacaXlsx(JX.templateXlsx(jadwal));
  assert.deepEqual(rows[0], JX.KOLOM);
  assert.deepEqual(JX.jadwalDariTabel(rows).baris, jadwal);
  const contoh = JX.jadwalDariTabel(await JX.bacaXlsx(JX.templateXlsx([])));
  assert.equal(contoh.baris.length, 2); assert.equal(contoh.salah.length, 0);
});

test('bacaXlsx: file Excel asli (deflate, sharedStrings, sel angka tanggal)', async () => {
  // Rakit xlsx ala Excel: entri terkompresi deflate + sharedStrings + tanggal sebagai angka seri.
  const ss = '<sst><si><t>Judul</t></si><si><t>Mulai (WIB)</t></si><si><t>Selesai (WIB)</t></si><si><r><t>Live </t></r><r><t>Excel</t></r></si></sst>';
  const sheet = '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c><c r="D1" t="s"><v>2</v></c></row>'
    + '<row r="3"><c r="A3" t="s"><v>3</v></c><c r="C3" s="2"><v>46317.791666666664</v></c><c r="D3"><v>46317.833333333336</v></c></row></sheetData></worksheet>';
  const wb = '<workbook xmlns:r="x"><sheets><sheet name="Data" sheetId="1" r:id="rId7"/></sheets></workbook>';
  const rels = '<Relationships><Relationship Id="rId7" Type="t" Target="worksheets/data.xml"/></Relationships>';
  const stored = JX.zip([['xl/workbook.xml', wb], ['xl/_rels/workbook.xml.rels', rels], ['xl/sharedStrings.xml', ss], ['xl/worksheets/data.xml', sheet]]);
  // Ubah entri jadi deflate: tulis ulang zip manual dengan metode 8.
  const deflated = rezipDeflate(stored);
  const rows = await JX.bacaXlsx(deflated);
  const {baris} = JX.jadwalDariTabel(rows);
  assert.deepEqual(baris, [['Live Excel', 'YouTube', '2026-10-22 19:00', '2026-10-22 20:00', '', '', 'YA']]);
});

test('bacaXlsx menolak file bukan xlsx', async () => {
  await assert.rejects(JX.bacaXlsx(new TextEncoder().encode('bukan zip')));
});

function rezipDeflate(buf) {
  const v = new DataView(buf.buffer), files = [];
  let p = 0;
  while (v.getUint32(p, true) === 0x04034b50) {
    const size = v.getUint32(p + 18, true), nl = v.getUint16(p + 26, true);
    files.push([Buffer.from(buf.subarray(p + 30, p + 30 + nl)), Buffer.from(buf.subarray(p + 30 + nl, p + 30 + nl + size))]);
    p += 30 + nl + size;
  }
  const parts = [], dir = []; let off = 0;
  for (const [n, d] of files) {
    const c = zlib.deflateRawSync(d), crc = JX.crc32(d);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(crc, 14); h.writeUInt32LE(c.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(n.length, 26);
    const e = Buffer.alloc(46); e.writeUInt32LE(0x02014b50, 0); e.writeUInt16LE(20, 4); e.writeUInt16LE(20, 6); e.writeUInt16LE(8, 10); e.writeUInt32LE(crc, 16); e.writeUInt32LE(c.length, 20); e.writeUInt32LE(d.length, 24); e.writeUInt16LE(n.length, 28); e.writeUInt32LE(off, 42);
    parts.push(h, n, c); dir.push(e, n); off += 30 + n.length + c.length;
  }
  const cd = Buffer.concat(dir), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...parts, cd, end]));
}
