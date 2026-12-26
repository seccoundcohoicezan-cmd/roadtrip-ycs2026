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

const G = (judul, mulai, selesai, yt, tt, extra = {}) => ({judul, mulai, selesai, yt, tt, rekaman: '', lainPlat: '', lain: '', cadangan: '', tampil: 'YA', ...extra});

test('format baru: 1 baris = 1 live dengan link YouTube + TikTok; validasi per baris', () => {
  const {grup, salah} = JX.jadwalDariTabel([
    JX.KOLOM,
    ['Live A', '22/10/2026 19:00', '22/10/2026 20:00', 'https://youtube.com/a', 'https://tiktok.com/a', '', ''],
    ['Live B', '2026-11-12 19:00', '2026-11-12 18:00', '', '', '', 'YA'],
    ['Live C', '2026-11-16 19:00', '2026-11-16 20:30', 'http://x', '', '', ''],
    ['', '', '', '', '', '', ''],
    ['Live D', {seri: 46317.75}, {seri: 46317.8125}, '', 'https://tiktok.com/d', '', 'https://b.id', 'tidak', 'Instagram', 'https://ig.com/d'],
  ]);
  assert.deepEqual(grup, [
    // Kolom format baru = WITA → disimpan WIB (1 jam lebih awal).
    G('Live A', '2026-10-22 18:00', '2026-10-22 19:00', 'https://youtube.com/a', 'https://tiktok.com/a'),
    G('Live D', '2026-10-22 17:00', '2026-10-22 18:30', '', 'https://tiktok.com/d', {lainPlat: 'Instagram', lain: 'https://ig.com/d', cadangan: 'https://b.id', tampil: 'TIDAK'}),
  ]);
  assert.deepEqual(salah.map((x) => [x.no, x.alasan]), [[3, 'selesai harus setelah mulai'], [4, 'link YouTube harus diawali https://']]);
});

test('pecah ↔ gabung: 1 live = 1 baris per platform di Sheet, digabung lagi tanpa dobel', () => {
  const g = [G('Pengumuman', '2026-11-16 19:00', '2026-11-16 20:30', 'https://yt', 'https://tt'), G('Tanpa link', '2026-11-17 19:00', '2026-11-17 20:00', '', '')];
  const rows = JX.pecah(g);
  assert.deepEqual(rows.map((r) => [r[0], r[1], r[4]]), [['Pengumuman', 'YouTube', 'https://yt'], ['Pengumuman', 'TikTok', 'https://tt'], ['Tanpa link', 'YouTube', '']]);
  assert.deepEqual(JX.gabung(rows), g);
  // Format lama (1 baris per platform) di Excel → tetap jadi 1 live.
  const lama = JX.jadwalDariTabel([['Judul', 'Platform', 'Mulai (WIB)', 'Selesai (WIB)', 'Link', 'Link cadangan', 'Tampil'], ...rows]);
  assert.deepEqual(lama.grup, g);
  // Judul sama di jam berbeda tetap 2 live.
  assert.equal(JX.gabung([['A', 'YouTube', '2026-01-01 10:00', '2026-01-01 11:00', 'https://1'], ['A', 'YouTube', '2026-01-02 10:00', '2026-01-02 11:00', 'https://2']]).length, 2);
});

test('jam live: input WITA disimpan WIB (MRKT-139)', () => {
  assert.equal(JX.witaKeWib('2026-12-25 16:40'), '2026-12-25 15:40');
  assert.equal(JX.witaKeWib('2026-01-01 00:30'), '2025-12-31 23:30'); // lewat tengah malam & tahun
  assert.equal(JX.wibKeWita('2026-02-28 23:15'), '2026-03-01 00:15');
  assert.equal(JX.wibKeWita(JX.witaKeWib('2026-12-25 08:00')), '2026-12-25 08:00');
  assert.equal(JX.witaKeWib(''), '');
  assert.deepEqual(JX.KOLOM.slice(1, 3), ['Mulai (WITA)', 'Selesai (WITA)']);
  // Akhiran di sel mengalahkan judul kolom; judul kolom "(WIB)" (format lama) tidak digeser.
  const baru = JX.jadwalDariTabel([JX.KOLOM, ['A', '2026-12-25 17:00', '2026-12-25 19:00 WIB', '', '']]).grup[0];
  assert.deepEqual([baru.mulai, baru.selesai], ['2026-12-25 16:00', '2026-12-25 19:00']);
  const lama = JX.jadwalDariTabel([['Judul', 'Mulai (WIB)', 'Selesai (WIB)', 'Link YouTube'], ['A', '2026-12-25 16:00', '2026-12-25 18:00 WITA', '']]).grup[0];
  assert.deepEqual([lama.mulai, lama.selesai], ['2026-12-25 16:00', '2026-12-25 17:00']);
});

test('templateXlsx → bacaXlsx bolak-balik (stored)', async () => {
  const grup = [G('Kenalan & <YCS> "Squad"', '2026-10-22 19:00', '2026-10-22 20:00', 'https://a.id/?x=1&y=2', 'https://t.id')];
  const rows = await JX.bacaXlsx(JX.templateXlsx(grup));
  assert.deepEqual(rows[0], JX.KOLOM);
  assert.deepEqual(rows[1].slice(1, 3), ['2026-10-22 20:00', '2026-10-22 21:00']); // Excel berisi jam WITA
  assert.deepEqual(JX.jadwalDariTabel(rows).grup, grup);
  const contoh = JX.jadwalDariTabel(await JX.bacaXlsx(JX.templateXlsx([])));
  assert.equal(contoh.grup.length, 2); assert.equal(contoh.salah.length, 0);
  assert.ok(contoh.grup.every((g) => g.yt && g.tt));
});

test('bacaXlsx: file Excel asli (deflate, sharedStrings, sel angka tanggal)', async () => {
  const ss = '<sst><si><t>Judul</t></si><si><t>Mulai (WIB)</t></si><si><t>Selesai (WIB)</t></si><si><r><t>Live </t></r><r><t>Excel</t></r></si></sst>';
  const sheet = '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c><c r="D1" t="s"><v>2</v></c></row>'
    + '<row r="3"><c r="A3" t="s"><v>3</v></c><c r="C3" s="2"><v>46317.791666666664</v></c><c r="D3"><v>46317.833333333336</v></c></row></sheetData></worksheet>';
  const wb = '<workbook xmlns:r="x"><sheets><sheet name="Data" sheetId="1" r:id="rId7"/></sheets></workbook>';
  const rels = '<Relationships><Relationship Id="rId7" Type="t" Target="worksheets/data.xml"/></Relationships>';
  const stored = JX.zip([['xl/workbook.xml', wb], ['xl/_rels/workbook.xml.rels', rels], ['xl/sharedStrings.xml', ss], ['xl/worksheets/data.xml', sheet]]);
  const rows = await JX.bacaXlsx(rezipDeflate(stored));
  assert.deepEqual(JX.jadwalDariTabel(rows).grup, [G('Live Excel', '2026-10-22 19:00', '2026-10-22 20:00', '', '')]);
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
