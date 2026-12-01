// Uji blasting email kode wildcard (MRKT-97): klien SMTP (server palsu lokal), antrean, kirim, buka/klik, UTM & redirect klaim.
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const {muat} = require('../server/gas-memori.cjs');
const {buatApi} = require('../server/api.cjs');
const {buatSmtp} = require('../server/smtp.cjs');
const {K} = require('../server/blast.cjs');

// Server SMTP palsu: catat pesan, bisa menolak penerima tertentu (550) atau memutus sementara (421).
function smtpPalsu({tolak = [], sementara = []} = {}) {
  const pesan = [], login = [];
  const srv = net.createServer((s) => {
    let buf = '', data = false, isi = '', ke = '';
    s.write('220 palsu ESMTP\r\n');
    s.on('data', (d) => {
      buf += d.toString();
      let i;
      while ((i = buf.indexOf('\r\n')) >= 0) {
        const baris = buf.slice(0, i); buf = buf.slice(i + 2);
        if (data) {
          if (baris === '.') { data = false; pesan.push({ke, isi}); s.write('250 OK antre\r\n'); } else isi += baris.replace(/^\.\./, '.') + '\r\n';
          continue;
        }
        const c = baris.toUpperCase();
        if (c.startsWith('EHLO')) s.write('250-palsu\r\n250-AUTH LOGIN PLAIN\r\n250 8BITMIME\r\n');
        else if (c.startsWith('AUTH PLAIN')) { login.push(Buffer.from(baris.slice(11), 'base64').toString()); s.write('235 OK\r\n'); }
        else if (c.startsWith('MAIL FROM')) s.write('250 OK\r\n');
        else if (c.startsWith('RCPT TO')) {
          ke = baris.match(/<(.*)>/)[1];
          if (tolak.includes(ke)) s.write('550 tidak ada\r\n');
          else if (sementara.includes(ke)) s.write('451 coba lagi\r\n');
          else s.write('250 OK\r\n');
        } else if (c === 'DATA') { data = true; isi = ''; s.write('354 lanjut\r\n'); }
        else if (c === 'RSET') s.write('250 OK\r\n');
        else if (c === 'QUIT') { s.end('221 bye\r\n'); }
        else s.write('500 ?\r\n');
      }
    });
    s.on('error', () => {});
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({port: srv.address().port, pesan, login, tutup: () => new Promise((r) => srv.close(r))})));
}
const dekode = (isi) => {
  const html = isi.split('Content-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n')[1].split('--ycs-')[0];
  return Buffer.from(html.replace(/\r\n/g, ''), 'base64').toString('utf8');
};

async function siapkan(opsiPalsu) {
  const palsu = await smtpPalsu(opsiPalsu);
  const smtp = buatSmtp({host: '127.0.0.1', port: palsu.port, secure: 'none', user: 'blast@stekom.ac.id', pass: 'rahasia', from: 'Panitia YCS 2026 <blast@stekom.ac.id>'});
  const app = muat();
  app.get('siapkan');
  // Kode wildcard: 3 belum klaim, 1 sudah klaim.
  const kode = app.ctx.tab_(app.ss, 'kode');
  kode.rows.push(['AAAA2222', 'ani@contoh.id', 'Ani Lestari', 'belum klaim', '', '', 0, ''], ['BBBB3333', 'budi@contoh.id', 'Budi', 'belum klaim', '', '', 0, ''],
    ['CCCC4444', 'cici@contoh.id', '', 'belum klaim', '', '', 0, ''], ['DDDD5555', 'dodi@contoh.id', 'Dodi', 'sudah klaim', '', '', 0, '']);
  let ditandai = 0;
  const data = {app, tandai() { ditandai++; }, monster: {segarkan() {}}, tertunda: () => false, info: {}, adaSheet: false};
  const api = buatApi(data, {smtp, tanpaTimer: true, situs: 'https://ycs.topstar.id'});
  const login = await api.rute['POST admin'].fn({aksi: 'admin-login', sandi: 'x'}, '');
  assert.equal(login.body.ok, false); // token dibuat langsung di cache (sandi acak ada di tab Admin)
  const token = 't'.repeat(48);
  app.cache.put('adm:' + app.ctx.hash_(token), '1', 600);
  const blast = (d) => api.rute['POST admin'].fn({aksi: 'admin-primer', token, perintah: 'blast', data: d}, '');
  return {palsu, smtp, app, api, blast, ditandai: () => ditandai, baris: () => app.ctx.tab_(app.ss, 'blast').rows.slice(1)};
}

test('susun & kirim lewat SMTP: AUTH, subjek UTF-8, multipart, dot-stuffing', async () => {
  const palsu = await smtpPalsu();
  const smtp = buatSmtp({host: '127.0.0.1', port: palsu.port, secure: 'none', user: 'u@x.id', pass: 'p', from: 'Panitia YCS <u@x.id>'});
  await smtp.kirim({ke: 'a@b.id', subjek: 'Halo 💙 Ani', html: '<p>hai</p>\n.baris titik', teks: '.titik di awal'});
  await smtp.kirim({ke: 'c@d.id', subjek: 'Kedua', html: '<p>2</p>', teks: '2'});
  smtp.tutup();
  assert.equal(palsu.pesan.length, 2);
  assert.equal(palsu.login.length, 1, 'satu koneksi dipakai ulang untuk dua email');
  assert.equal(palsu.login[0], '\0u@x.id\0p');
  const isi = palsu.pesan[0].isi;
  assert.match(isi, /Subject: =\?UTF-8\?B\?/);
  assert.match(isi, /multipart\/alternative/);
  assert.match(dekode(isi), /\.baris titik/);
  await palsu.tutup();
});

test('blast: antre hanya kode belum klaim, kirim berurutan, tidak ganda saat dimulai ulang', async () => {
  const t = await siapkan();
  const st = await t.blast({aksi: 'status'});
  assert.equal(st.body.ok, true); assert.equal(st.body.smtp.siap, true); assert.equal(st.body.kodeBelumKlaim, 3);
  assert.equal((await t.blast({aksi: 'mulai', kampanye: 'Salah Nama!'})).kode, 400);
  const m = await t.blast({aksi: 'mulai', kampanye: 'wildcard_bali', subjek: 'Kode wildcard untukmu, {{NAMA}}'});
  assert.equal(m.body.ok, true); assert.equal(m.body.ditambah, 3); assert.equal(m.body.dilewatiKlaim, 1);
  assert.ok(t.ditandai() > 0, 'perubahan ditandai agar tersimpan & diteruskan ke Sheet');
  for (let i = 0; i < 3; i++) assert.equal((await t.api.blast.langkah()).dikirim, 1);
  assert.equal((await t.api.blast.langkah()).selesai, true);
  assert.equal(t.palsu.pesan.length, 3);
  assert.deepEqual(t.baris().map((r) => r[K.status]), ['terkirim', 'terkirim', 'terkirim']);
  // Mulai ulang kampanye yang sama: tidak ada email ganda.
  const lagi = await t.blast({aksi: 'mulai', kampanye: 'wildcard_bali'});
  assert.equal(lagi.body.ditambah, 0);
  const s = (await t.blast({aksi: 'status'})).body.kampanye.find((x) => x.kampanye === 'wildcard_bali');
  assert.equal(s.terkirim, 3);
  t.smtp.tutup(); await t.palsu.tutup();
});

test('isi email: nama, kode XXXX-XXXX, gambar https, link klaim terlacak, piksel buka', async () => {
  const t = await siapkan();
  await t.blast({aksi: 'mulai', kampanye: 'wildcard_bali', subjek: 'Kode untukmu, {{NAMA}}'});
  await t.api.blast.langkah();
  const isi = t.palsu.pesan[0].isi, html = dekode(isi);
  const id = t.baris()[0][K.id];
  assert.match(isi, /To: ani@contoh\.id/);
  assert.match(isi, /Subject: Kode untukmu, Ani Lestari\r\n/);
  assert.match(html, /Halo Ani Lestari,/);
  assert.match(html, /AAAA-2222/);
  assert.ok(!/\{\{[A-Z_]+\}\}/.test(html) && !html.includes('[URL_FOLDER_GAMBAR]'), 'semua placeholder terisi');
  assert.match(html, /src="https:\/\/ycs\.topstar\.id\/assets\/email\/wildcard-bali\/ycs-hero\.jpg"/);
  assert.ok(html.includes('href="https://ycs.topstar.id/api/blast/klik?i=' + id + '"'));
  assert.ok(html.includes('https://ycs.topstar.id/api/blast/buka?i=' + id));
  assert.match(isi, /List-Unsubscribe: <mailto:unsubscribe@stekom\.ac\.id/);
  t.smtp.tutup(); await t.palsu.tutup();
});

test('tracking: buka → GIF, klik → 302 ke /klaim/ dengan kode + UTM, email di fragmen; statistik ikut', async () => {
  const t = await siapkan();
  await t.blast({aksi: 'mulai', kampanye: 'wildcard_bali'});
  await t.api.blast.langkah(); await t.api.blast.langkah();
  const [a, b] = t.baris();
  const g = await t.api.rute['GET blast/buka'].fn(null, '', new URL('http://x/api/blast/buka?i=' + a[K.id]));
  assert.equal(g.kode, 200); assert.equal(g.header['Content-Type'], 'image/gif'); assert.match(g.cache, /no-store/);
  const k = await t.api.rute['GET blast/klik'].fn(null, '', new URL('http://x/api/blast/klik?i=' + b[K.id]));
  assert.equal(k.kode, 302);
  const tujuan = new URL(k.header.Location);
  assert.equal(tujuan.origin + tujuan.pathname, 'https://ycs.topstar.id/klaim/');
  assert.equal(tujuan.searchParams.get('kode'), 'BBBB3333');
  assert.equal(tujuan.searchParams.get('utm_source'), 'email');
  assert.equal(tujuan.searchParams.get('utm_medium'), 'blast');
  assert.equal(tujuan.searchParams.get('utm_campaign'), 'wildcard_bali');
  assert.equal(tujuan.hash, '#email=budi%40contoh.id');
  assert.equal(t.baris()[0][K.buka], 1); assert.equal(t.baris()[1][K.klik], 1); assert.equal(t.baris()[1][K.buka], 1, 'klik = pasti dibuka');
  // ID tidak dikenal → tetap diarahkan ke halaman klaim tanpa kode.
  const x = await t.api.rute['GET blast/klik'].fn(null, '', new URL('http://x/api/blast/klik?i=palsu123456'));
  assert.equal(x.kode, 302); assert.equal(new URL(x.header.Location).searchParams.get('kode'), null);
  // Klaim kode BBBB3333 lewat API publik → terhitung "sudah klaim" di statistik kampanye.
  t.app.ctx.tab_(t.app.ss, 'kode').rows[2][3] = 'sudah klaim';
  const s = (await t.blast({aksi: 'status'})).body.kampanye[0];
  assert.deepEqual([s.terkirim, s.dibuka, s.diklik, s.diklaim, s.antre], [2, 2, 1, 1, 1]);
  t.smtp.tutup(); await t.palsu.tutup();
});

test('galat: 550 langsung gagal, 451 dicoba ulang lalu gagal; kirim ulang & batal', async () => {
  const t = await siapkan({tolak: ['ani@contoh.id'], sementara: ['budi@contoh.id']});
  await t.blast({aksi: 'mulai', kampanye: 'wb'});
  await t.api.blast.langkah(); // ani → 550
  assert.equal(t.baris()[0][K.status], 'gagal');
  for (let i = 0; i < 3; i++) await t.api.blast.langkah(); // budi 451 ×3
  assert.equal(t.baris()[1][K.status], 'gagal');
  assert.equal(t.baris()[2][K.status], 'antre');
  const st = (await t.blast({aksi: 'status'})).body;
  assert.equal(st.gagalTerakhir.length, 2);
  const u = await t.blast({aksi: 'ulang-gagal', kampanye: 'wb'});
  assert.equal(u.body.diulang, 2);
  const b = await t.blast({aksi: 'batal', kampanye: 'wb'});
  assert.equal(b.body.dibatalkan, 3); assert.equal(b.body.aktif, null);
  t.smtp.tutup(); await t.palsu.tutup();
});

test('jeda menghentikan pengiriman; batas harian dihormati; kode yang keburu diklaim tidak dikirimi', async () => {
  const t = await siapkan();
  await t.blast({aksi: 'mulai', kampanye: 'wb'});
  await t.blast({aksi: 'jeda'});
  assert.equal((await t.api.blast.langkah()).dikirim, 0);
  await t.blast({aksi: 'mulai', kampanye: 'wb'});
  t.app.ctx.tab_(t.app.ss, 'kode').rows[1][3] = 'sudah klaim'; // Ani klaim sendiri sebelum email terkirim
  await t.api.blast.langkah();
  assert.equal(t.baris()[0][K.status], 'batal');
  t.app.props.set('blast_hari', JSON.stringify({tgl: new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10), n: 1500}));
  assert.equal((await t.api.blast.langkah()).batasHarian, true);
  assert.equal(t.palsu.pesan.length, 0);
  t.smtp.tutup(); await t.palsu.tutup();
});

test('tanpa SMTP: status tampil, mulai ditolak dengan pesan jelas; pratinjau tetap bisa', async () => {
  const app = muat(); app.get('siapkan');
  const data = {app, tandai() {}, monster: {segarkan() {}}, tertunda: () => false, info: {}, adaSheet: false};
  const api = buatApi(data, {smtp: buatSmtp({}), tanpaTimer: true});
  const token = 'u'.repeat(48); app.cache.put('adm:' + app.ctx.hash_(token), '1', 600);
  const b = (d) => api.rute['POST admin'].fn({aksi: 'admin-primer', token, perintah: 'blast', data: d}, '');
  assert.equal((await b({aksi: 'status'})).body.smtp.siap, false);
  assert.equal((await b({aksi: 'mulai', kampanye: 'wb'})).body.error, 'smtp_belum_diatur');
  const p = await b({aksi: 'pratinjau'});
  assert.equal(p.body.ok, true); assert.match(p.body.html, /Klaim Benefit/); assert.match(p.body.html, /\/klaim\/\?kode=/);
  // Tanpa sesi admin → ditolak.
  assert.equal((await api.rute['POST admin'].fn({aksi: 'admin-primer', token: 'v'.repeat(48), perintah: 'blast', data: {aksi: 'status'}}, '')).body.error, 'sesi_habis');
});
