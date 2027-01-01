// Impor/ekspor Jadwal Live lewat Excel (.xlsx) atau CSV, tanpa library luar.
// Penulis .xlsx: ZIP "stored" + sel inlineStr (semua teks → tidak diubah locale Excel).
// Pembaca .xlsx: ZIP + inflate bawaan browser (DecompressionStream 'deflate-raw').
(function (root) {
  'use strict';
  const PLATFORM = ['YouTube', 'Instagram', 'TikTok', 'Zoom', 'Lainnya'];
  // Admin mengisi jam live dalam WITA; disimpan & ditampilkan di situs dalam WIB (WITA = WIB + 1 jam).
  const KOLOM = ['Judul', 'Mulai (WITA)', 'Selesai (WITA)', 'Link YouTube', 'Link TikTok', 'Link rekaman', 'Link cadangan', 'Tampil', 'Platform lain', 'Link platform lain'];
  const enc = new TextEncoder();

  /* ---------- ZIP ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

  function zip(files) {
    const parts = [], dir = []; let off = 0;
    for (const [nama, isi] of files) {
      const n = enc.encode(nama), d = typeof isi === 'string' ? enc.encode(isi) : isi, crc = crc32(d);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, n.length, true); c.setUint32(42, off, true);
      parts.push(new Uint8Array(h.buffer), n, d); dir.push(new Uint8Array(c.buffer), n);
      off += 30 + n.length + d.length;
    }
    const size = dir.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
    const all = [...parts, ...dir, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((s, x) => s + x.length, 0));
    let p = 0; for (const x of all) { out.set(x, p); p += x.length; }
    return out;
  }

  async function inflateRaw(b) {
    const s = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }

  async function unzip(buf) {
    const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength), dec = new TextDecoder();
    let e = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('bukan_xlsx');
    const n = v.getUint16(e + 10, true), out = {};
    let p = v.getUint32(e + 16, true);
    for (let k = 0; k < n; k++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw new Error('bukan_xlsx');
      const metode = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
      const nama = dec.decode(b.subarray(p + 46, p + 46 + nl));
      const mulai = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), data = b.subarray(mulai, mulai + csize);
      out[nama] = { metode, data };
      p += 46 + nl + xl + cl;
    }
    return {
      async teks(nama) {
        const f = out[nama];
        if (!f) return null;
        if (f.metode === 0) return dec.decode(f.data);
        if (f.metode === 8) return dec.decode(await inflateRaw(f.data));
        throw new Error('bukan_xlsx');
      },
    };
  }

  /* ---------- XLSX ---------- */
  const xe = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const kolHuruf = (i) => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
  const kolIndeks = (ref) => { let n = 0; for (const c of ref.replace(/\d+$/, '')) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
  const unxe = (s) => s.replace(/&(lt|gt|quot|apos|amp|#x[0-9a-f]+|#\d+);/gi, (_, k) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[k.toLowerCase()] ?? String.fromCodePoint(k[1].toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10)));
  const teksT = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)].map((m) => unxe(m[1] || '')).join('');

  function sheetXml(rows, lebar) {
    const cols = lebar ? '<cols>' + lebar.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>' : '';
    const data = rows.map((r, y) => `<row r="${y + 1}">` + r.map((c, x) => `<c r="${kolHuruf(x)}${y + 1}" t="inlineStr"${y === 0 ? ' s="1"' : ''}><is><t xml:space="preserve">${xe(c ?? '')}</t></is></c>`).join('') + '</row>').join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${data}</sheetData></worksheet>`;
  }

  // sheets: [{nama, rows, lebar}] → Uint8Array .xlsx (baris pertama tiap sheet ditebalkan).
  function buatXlsx(sheets) {
    const ns = 'http://schemas.openxmlformats.org/', ct = ns + 'officeDocument/2006/relationships';
    return zip([
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="' + ns + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>'],
      ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${ct}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${ns}spreadsheetml/2006/main" xmlns:r="${ct}"><sheets>` + sheets.map((s, i) => `<sheet name="${xe(s.nama)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}package/2006/relationships">` + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${ct}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${sheets.length + 1}" Type="${ct}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${ns}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
      ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s.rows, s.lebar)]),
    ]);
  }

  // Angka seri tanggal Excel (hari sejak 1899-12-30) → "YYYY-MM-DD HH:MM" (jam dinding, dianggap WIB).
  function dariSeri(n) {
    const ms = Math.round((n - 25569) * 864e5 / 6e4) * 6e4;
    return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
  }

  // Baca sheet pertama (atau sheet bernama `namaSheet`) → array baris (array teks). Sel angka → {seri: n}.
  async function bacaXlsx(buf, namaSheet) {
    const z = await unzip(buf);
    let path = 'xl/worksheets/sheet1.xml';
    const wb = await z.teks('xl/workbook.xml'), rels = await z.teks('xl/_rels/workbook.xml.rels');
    const tagSheet = wb ? [...wb.matchAll(/<sheet\b[^>]*>/g)].map((m) => m[0]) : [];
    const cocok = namaSheet == null ? tagSheet[0] : tagSheet.find((t) => unxe((t.match(/\bname="([^"]*)"/) || [])[1] || '').trim().toLowerCase() === String(namaSheet).trim().toLowerCase());
    if (namaSheet != null && !cocok) throw new Error('sheet_tidak_ada');
    const rid = cocok && (cocok.match(/\br:id="([^"]+)"/) || [])[1];
    if (rid && rels) {
      const rel = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((r) => r.includes(`Id="${rid}"`));
      const t = rel && (rel.match(/Target="([^"]+)"/) || [])[1];
      if (t) path = t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, '');
    }
    const xml = await z.teks(path);
    if (!xml) throw new Error('bukan_xlsx');
    const ssXml = await z.teks('xl/sharedStrings.xml');
    const shared = ssXml ? [...ssXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => teksT(m[1])) : [];
    const rows = [];
    for (const m of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const y = +((m[1].match(/\br="(\d+)"/) || [])[1] || rows.length + 1) - 1, r = [];
      for (const c of (m[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const at = c[1], isi = c[2] || '', ref = (at.match(/\br="([A-Z]+\d+)"/) || [])[1];
        const x = ref ? kolIndeks(ref) : r.length, t = (at.match(/\bt="(\w+)"/) || [])[1] || 'n';
        const val = unxe((isi.match(/<v>([\s\S]*?)<\/v>/) || [])[1] || '');
        let s;
        if (t === 's') s = shared[+val] ?? '';
        else if (t === 'inlineStr') s = teksT(isi);
        else if (t === 'b') s = val === '1' ? 'YA' : 'TIDAK';
        else if (t === 'n' && val !== '') s = { seri: +val };
        else s = val;
        r[x] = s;
      }
      rows[y] = Array.from(r, (s) => s ?? '');
    }
    return Array.from(rows, (r) => r || []);
  }

  /* ---------- Jadwal live ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  // "YYYY-MM-DD HH:MM" digeser n menit (jam dinding, tanpa zona). Teks tak dikenal dikembalikan apa adanya.
  function geserMenit(s, n) {
    const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (!m) return s || '';
    return new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5] + n)).toISOString().slice(0, 16).replace('T', ' ');
  }
  const witaKeWib = (s) => geserMenit(s, -60);
  const wibKeWita = (s) => geserMenit(s, 60);
  const BULAN = { jan: 1, feb: 2, peb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, nop: 11, des: 12, dec: 12 };

  // Teks/angka waktu → "YYYY-MM-DD HH:MM" atau '' bila tidak bisa dibaca. Format Indonesia diutamakan (DD/MM/YYYY).
  function normalWaktu(v) {
    if (v && typeof v === 'object') return v.seri > 1 ? dariSeri(v.seri) : '';
    let s = String(v ?? '').trim().replace(/\s*WI(B|TA)\s*$/i, '').replace(/\s+/g, ' ');
    if (!s) return '';
    if (/^\d+(\.\d+)?$/.test(s) && +s > 1) return dariSeri(+s);
    let y, mo, d, rest;
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T,]+(.*))?$/);
    if (m) { [y, mo, d, rest] = [+m[1], +m[2], +m[3], m[4]]; }
    else if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[ T,]+(.*))?$/))) {
      let a = +m[1], b = +m[2];
      if (b > 12 && a <= 12) [a, b] = [b, a]; // format MM/DD bila jelas
      [y, mo, d, rest] = [+m[3], b, a, m[4]];
    } else if ((m = s.match(/^(\d{1,2}) ([A-Za-z]{3})[A-Za-z]* (\d{4})(?:[ ,]+(.*))?$/)) && BULAN[m[2].toLowerCase()]) {
      [y, mo, d, rest] = [+m[3], BULAN[m[2].toLowerCase()], +m[1], m[4]];
    } else return '';
    let h = 0, mi = 0;
    if (rest) {
      const t = rest.trim().match(/^(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*(AM|PM)?$/i);
      if (!t) return '';
      h = +t[1]; mi = +t[2];
      if (t[3]) { if (h > 12) return ''; h = (h % 12) + (/pm/i.test(t[3]) ? 12 : 0); }
    }
    const dt = new Date(Date.UTC(y, mo - 1, d, h, mi));
    if (mo < 1 || mo > 12 || h > 23 || mi > 59 || dt.getUTCDate() !== d || dt.getUTCMonth() !== mo - 1) return '';
    return `${y}-${pad(mo)}-${pad(d)} ${pad(h)}:${pad(mi)}`;
  }

  const normalPlatform = (s) => PLATFORM.find((p) => p.toLowerCase() === String(s || '').trim().toLowerCase()) || (String(s || '').trim() ? 'Lainnya' : 'YouTube');
  const normalTampil = (s) => (/^(tidak|no|n|false|0|hide|sembunyi)/i.test(String(s ?? '').trim()) ? 'TIDAK' : 'YA');

  /* Satu live = satu "grup" {judul, mulai, selesai, yt, tt, lainPlat, lain, cadangan, tampil}.
     Di Sheet tetap disimpan 1 baris per platform (Judul, Platform, Mulai, Selesai, Link, Link cadangan, Tampil);
     baris berjudul & berjam mulai sama digabung lagi jadi 1 live (1 kartu di situs). */
  const grupKosong = (judul, mulai, selesai, cadangan, tampil) => ({ judul, mulai, selesai, yt: '', tt: '', rekaman: '', lainPlat: '', lain: '', cadangan: cadangan || '', tampil: tampil || 'YA' });
  const REKAMAN = 'Rekaman'; // platform khusus di Sheet: link rekaman (bukan siaran)
  function gabung(rows) {
    const out = [];
    for (const r of rows || []) {
      const judul = String(r[0] || '').trim();
      if (!judul) continue;
      const plat = /^rekaman$/i.test(String(r[1] || '').trim()) ? REKAMAN : normalPlatform(r[1]), mulai = String(r[2] || ''), selesai = String(r[3] || ''), link = String(r[4] || '').trim();
      const slot = plat === REKAMAN ? 'rekaman' : plat === 'YouTube' ? 'yt' : plat === 'TikTok' ? 'tt' : 'lain';
      let g = out.find((x) => x.judul.toLowerCase() === judul.toLowerCase() && x.mulai === mulai && !x[slot]);
      if (!g) { g = grupKosong(judul, mulai, selesai, '', /^TIDAK$/i.test(r[6]) ? 'TIDAK' : 'YA'); out.push(g); }
      if (link) { g[slot] = link; if (slot === 'lain') g.lainPlat = plat; } else if (slot === 'lain' && !g.lainPlat) g.lainPlat = plat;
      if (slot === 'rekaman') continue; // baris rekaman tidak memengaruhi jam selesai / cadangan
      if (selesai > g.selesai) g.selesai = selesai;
      if (!g.cadangan && r[5]) g.cadangan = String(r[5]).trim();
    }
    return out;
  }
  function pecah(grup) {
    const rows = [];
    for (const g of grup) {
      const base = (plat, link) => [g.judul, plat, g.mulai, g.selesai, link, g.cadangan || '', g.tampil === 'TIDAK' ? 'TIDAK' : 'YA'];
      const n = rows.length;
      if (g.yt) rows.push(base('YouTube', g.yt));
      if (g.tt) rows.push(base('TikTok', g.tt));
      if (g.lain || (g.lainPlat && !g.yt && !g.tt)) rows.push(base(g.lainPlat && g.lainPlat !== 'YouTube' && g.lainPlat !== 'TikTok' ? g.lainPlat : 'Lainnya', g.lain));
      if (rows.length === n) rows.push(base('YouTube', '')); // belum ada link → pakai link live utama dari Pengaturan
      if (g.rekaman) rows.push([g.judul, REKAMAN, g.mulai, g.selesai, g.rekaman, '', g.tampil === 'TIDAK' ? 'TIDAK' : 'YA']);
    }
    return rows;
  }

  function jenisKolom(h) {
    if (/^judul|^nama ?acara|^acara|^title/.test(h)) return 'judul';
    if (/cadangan|backup/.test(h)) return 'cadangan';
    if (/rekaman|recording|replay/.test(h)) return 'rekaman';
    if (/youtube|^yt\b/.test(h)) return 'yt';
    if (/tiktok/.test(h)) return 'tt';
    if (/^(link|url|tautan) (platform )?lain/.test(h)) return 'lain';
    if (/^platform/.test(h)) return 'platform';
    if (/^mulai|^start/.test(h)) return 'mulai';
    if (/^selesai|^akhir|^end/.test(h)) return 'selesai';
    if (/^link|^url|^tautan/.test(h)) return 'link';
    if (/^tampil|^show|^aktif/.test(h)) return 'tampil';
    return '';
  }
  const LAMA = ['judul', 'platform', 'mulai', 'selesai', 'link', 'cadangan', 'tampil']; // urutan kolom format lama / tanpa header

  // Baris mentah (dengan header) → {grup: [...], salah: [{no, judul, alasan}]}.
  // Menerima format baru (Link YouTube + Link TikTok dalam 1 baris) maupun format lama (1 baris per platform).
  function jadwalDariTabel(rows) {
    const isi = (c) => (c && typeof c === 'object' ? String(c.seri) : String(c ?? '')).trim();
    rows = rows.filter((r) => r && r.some((c) => isi(c)));
    if (!rows.length) return { grup: [], salah: [] };
    const peta = {};
    rows[0].forEach((h, i) => { const k = jenisKolom(isi(h).toLowerCase()); if (k && !(k in peta)) peta[k] = i; });
    // Zona jam: format lama berjudul "(WIB)" tetap WIB; selain itu (format baru "(WITA)") dianggap WITA.
    // Akhiran "WIB"/"WITA" di sel mengalahkan judul kolom.
    const zonaKolom = (k) => (k in peta && /\bwib\b/i.test(isi(rows[0][peta[k]])) ? 'WIB' : 'WITA');
    let data = rows.slice(1), awal = 2;
    let zona = { mulai: zonaKolom('mulai'), selesai: zonaKolom('selesai') };
    if (!('judul' in peta) || !('mulai' in peta) || !('selesai' in peta)) {
      zona = { mulai: 'WITA', selesai: 'WITA' };
      LAMA.forEach((k, i) => { peta[k] = i; });
      delete peta.yt; delete peta.tt; delete peta.lain;
      if (normalWaktu(rows[0][2])) { data = rows; awal = 1; }
    }
    const lebar = 'yt' in peta || 'tt' in peta;
    const grup = [], salah = [];
    data.forEach((r, i) => {
      const ambil = (k) => (k in peta ? r[peta[k]] ?? '' : ''), teks = (k) => isi(ambil(k));
      const judul = teks('judul').slice(0, 120), no = i + awal;
      if (!judul) { if (r.some((c) => isi(c))) salah.push({ no, judul: '', alasan: 'judul kosong' }); return; }
      const keWib = (k) => {
        const v = ambil(k), t = normalWaktu(v), akhir = (String(typeof v === 'object' ? '' : v).match(/\bWI(B|TA)\s*$/i) || [])[0];
        const z = akhir ? akhir.trim().toUpperCase() : zona[k];
        return t && z === 'WITA' ? witaKeWib(t) : t;
      };
      const mulai = keWib('mulai'), selesai = keWib('selesai');
      const link = { yt: teks('yt'), tt: teks('tt'), rekaman: teks('rekaman'), lain: teks('lain'), link: teks('link'), cadangan: teks('cadangan') };
      let alasan = '';
      if (!mulai) alasan = 'waktu mulai tidak terbaca';
      else if (!selesai) alasan = 'waktu selesai tidak terbaca';
      else if (selesai <= mulai) alasan = 'selesai harus setelah mulai';
      else { const k = Object.keys(link).find((x) => link[x] && !/^https:\/\//i.test(link[x])); if (k) alasan = `link ${{ yt: 'YouTube', tt: 'TikTok', rekaman: 'rekaman', lain: 'platform lain', link: '', cadangan: 'cadangan' }[k]} harus diawali https://`.replace('  ', ' '); }
      if (alasan) { salah.push({ no, judul, alasan }); return; }
      const tampil = normalTampil(teks('tampil'));
      if (lebar) {
        const lainPlat = teks('platform') ? normalPlatform(teks('platform')) : link.lain ? 'Lainnya' : '';
        const g = grupKosong(judul, mulai, selesai, link.cadangan, tampil);
        Object.assign(g, { yt: link.yt, tt: link.tt, rekaman: link.rekaman, lain: link.lain, lainPlat });
        grup.push(g);
      } else {
        const baru = [[judul, /^rekaman$/i.test(teks('platform')) ? REKAMAN : normalPlatform(teks('platform')), mulai, selesai, link.link, link.cadangan, tampil]];
        if (link.rekaman) baru.push([judul, REKAMAN, mulai, selesai, link.rekaman, '', tampil]);
        const sudah = gabung(pecah(grup).concat(baru));
        grup.length = 0; grup.push(...sudah);
      }
    });
    return { grup, salah };
  }

  // Satu baris Excel per live (format baru).
  const keBarisExcel = (g) => [g.judul, wibKeWita(g.mulai), wibKeWita(g.selesai), g.yt, g.tt, g.rekaman || '', g.cadangan, g.tampil === 'TIDAK' ? 'TIDAK' : 'YA', g.lain || (g.lainPlat && g.lainPlat !== 'Lainnya') ? g.lainPlat : '', g.lain];

  function templateXlsx(grup) {
    const contoh = grup && grup.length ? grup.map(keBarisExcel)
      : [['Tips Lolos Penjurian & Persiapan ke Bali', '2026-11-12 20:00', '2026-11-12 21:00', 'https://www.youtube.com/@akun/live', 'https://www.tiktok.com/@akun/live', 'https://www.youtube.com/watch?v=contoh', '', 'YA', '', ''],
        ['Pengumuman 100 Finalis YCS 2026', '2026-11-16 20:00', '2026-11-16 21:30', 'https://www.youtube.com/@akun/live', 'https://www.tiktok.com/@akun/live', '', '', 'YA', '', '']];
    const petunjuk = [
      ['Kolom', 'Wajib?', 'Cara isi'],
      ['Judul', 'Wajib', 'Nama acara live, maks. 120 karakter. 1 baris = 1 live (tampil 1 kartu di situs). Baris dengan judul kosong dilewati.'],
      ['Mulai (WITA)', 'Wajib', 'Isi jam WITA, format 24 jam: 2026-10-22 20:00 (juga diterima 22/10/2026 20:00 atau 22/10/2026 08:00 PM). Di situs tampil dalam WIB (1 jam lebih awal): 20:00 WITA = 19.00 WIB.'],
      ['Selesai (WITA)', 'Wajib', 'Sama seperti Mulai (WITA), dan harus setelah waktu mulai.'],
      ['Link YouTube', 'Disarankan', 'Link siaran YouTube (https://...). Setelah live selesai, tombol "Rekaman" membuka link ini bila Link rekaman kosong.'],
      ['Link TikTok', 'Disarankan', 'Link siaran TikTok (https://...). Saat live berlangsung, kartu menampilkan tombol YouTube dan TikTok.'],
      ['Link rekaman', 'Opsional', 'Link video rekaman setelah live selesai (https://...). Diisi = tombol "Rekaman" di situs membuka link ini. Kosong = memakai Link YouTube.'],
      ['Link cadangan', 'Opsional', 'Dipakai bila live utama bermasalah, harus diawali https://'],
      ['Tampil', 'Opsional', 'YA atau TIDAK. Kosong = YA.'],
      ['Platform lain', 'Opsional', 'Hanya bila ada platform ketiga: Instagram, Zoom, atau Lainnya.'],
      ['Link platform lain', 'Opsional', 'Link untuk Platform lain, harus diawali https://'],
      ['', '', ''],
      ['Catatan', '', 'Jangan ubah baris judul kolom di sheet "Jadwal Live". Bila link YouTube & TikTok kosong, situs memakai link live utama dari Pengaturan. Setelah diimpor, periksa tabel di admin lalu klik "Simpan jadwal".'],
    ];
    return buatXlsx([
      { nama: 'Jadwal Live', rows: [KOLOM, ...contoh], lebar: [40, 18, 18, 40, 40, 40, 30, 8, 14, 30] },
      { nama: 'Petunjuk', rows: petunjuk, lebar: [18, 11, 110] },
    ]);
  }

  const api = { PLATFORM, KOLOM, geserMenit, witaKeWib, wibKeWita, crc32, zip, unzip, buatXlsx, bacaXlsx, normalWaktu, gabung, pecah, jadwalDariTabel, templateXlsx };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.YCS_JADWAL_EXCEL = api;
})(typeof window !== 'undefined' ? window : globalThis);
