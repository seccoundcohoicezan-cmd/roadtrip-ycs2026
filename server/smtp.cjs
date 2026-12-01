// Klien SMTP minimal tanpa dependensi (blasting email kode wildcard).
//   SMTP_HOST, SMTP_PORT (465 = TLS langsung; 587/25 = STARTTLS), SMTP_USER, SMTP_PASS, SMTP_FROM ("Nama <alamat>")
//   SMTP_SECURE=none hanya untuk uji lokal (tanpa TLS).
// Satu koneksi dipakai ulang untuk banyak email dan ditutup sendiri setelah 30 detik menganggur.
const net = require('node:net');
const tls = require('node:tls');
const crypto = require('node:crypto');

const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const lipat = (s) => s.replace(/.{1,76}/g, '$&\r\n');
const kepalaUtf8 = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : '=?UTF-8?B?' + b64(s) + '?=');
const alamat = (s) => { const m = String(s || '').match(/<([^>]+)>/); return (m ? m[1] : String(s || '')).trim(); };
// "Nama <a@b>" → nama di-encode agar aman untuk karakter non-ASCII.
function alamatKepala(s) {
  const m = String(s || '').match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  return m && m[1] ? kepalaUtf8(m[1]) + ' <' + m[2] + '>' : alamat(s);
}

// Susun pesan MIME multipart/alternative (teks + HTML), base64 per bagian.
function susunPesan({dari, ke, subjek, html, teks, balasKe, header = {}}) {
  const batas = 'ycs-' + crypto.randomBytes(12).toString('hex');
  const domain = alamat(dari).split('@')[1] || 'localhost';
  const kepala = {
    'From': alamatKepala(dari), 'To': alamat(ke), 'Subject': kepalaUtf8(subjek), 'Date': new Date().toUTCString().replace('GMT', '+0000'),
    'Message-ID': '<' + crypto.randomUUID() + '@' + domain + '>', 'MIME-Version': '1.0',
    ...(balasKe ? {'Reply-To': alamatKepala(balasKe)} : {}), ...header,
    'Content-Type': 'multipart/alternative; boundary="' + batas + '"',
  };
  const bagian = (tipe, isi) => '--' + batas + '\r\nContent-Type: ' + tipe + '; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n' + lipat(b64(isi));
  return Object.entries(kepala).map(([k, v]) => k + ': ' + String(v).replace(/[\r\n]+/g, ' ')).join('\r\n') + '\r\n\r\n'
    + bagian('text/plain', teks || '') + bagian('text/html', html || '') + '--' + batas + '--\r\n';
}

function buatSmtp(cfg = {}) {
  const port = Number(cfg.port) || 465;
  const aman = cfg.secure || (port === 465 ? 'tls' : 'starttls');
  const batasWaktu = cfg.timeout || 30000;
  let sesi = null; // {sock, baca} yang sudah login
  let antre = Promise.resolve();
  let diam = 0;

  const siap = () => !!(cfg.host && cfg.from && (!cfg.user || cfg.pass));

  // Pembaca balasan SMTP baris demi baris (mendukung balasan multi-baris "250-...").
  function pembaca(sock) {
    let buf = '', tunggu = null, galat = null;
    const balasan = [];
    const coba = () => {
      if (!tunggu) return;
      if (galat) { const t = tunggu; tunggu = null; t.gagal(galat); return; }
      const baris = buf.split('\r\n');
      for (let i = 0; i < baris.length - 1; i++) {
        balasan.push(baris[i]);
        if (/^\d{3} /.test(baris[i]) || /^\d{3}$/.test(baris[i])) {
          buf = baris.slice(i + 1).join('\r\n');
          const isi = balasan.splice(0);
          const t = tunggu; tunggu = null;
          t.ok({kode: Number(isi[isi.length - 1].slice(0, 3)), teks: isi.join('\n')});
          return;
        }
      }
      balasan.length = 0; // belum ada baris akhir: buf dibaca ulang utuh saat data berikutnya datang
    };
    const pasang = (s) => {
      s.on('data', (d) => { buf += d.toString('utf8'); coba(); });
      s.on('error', (e) => { galat = e; coba(); });
      s.on('close', () => { galat = galat || new Error('koneksi SMTP tertutup'); coba(); });
    };
    pasang(sock);
    return {
      pasang,
      tunggu: () => new Promise((ok, gagal) => {
        const t = setTimeout(() => { tunggu = null; gagal(new Error('SMTP timeout')); }, batasWaktu);
        tunggu = {ok: (x) => { clearTimeout(t); ok(x); }, gagal: (e) => { clearTimeout(t); gagal(e); }};
        coba();
      }),
    };
  }

  async function perintah(s, baris, harap) {
    if (baris != null) s.sock.write(baris + '\r\n');
    const r = await s.baca.tunggu();
    if (!harap.includes(r.kode)) throw Object.assign(new Error('SMTP ' + r.teks.split('\n').pop()), {kode: r.kode, sementara: r.kode >= 400 && r.kode < 500});
    return r;
  }

  async function sambung() {
    const sock = await new Promise((ok, gagal) => {
      const s = aman === 'tls' ? tls.connect({host: cfg.host, port, servername: cfg.host}) : net.connect({host: cfg.host, port});
      s.setTimeout(batasWaktu, () => s.destroy(new Error('SMTP timeout')));
      s.once(aman === 'tls' ? 'secureConnect' : 'connect', () => ok(s));
      s.once('error', gagal);
    });
    const s = {sock, baca: pembaca(sock)};
    const nama = cfg.helo || 'ycs.topstar.id';
    await perintah(s, null, [220]);
    let ehlo = await perintah(s, 'EHLO ' + nama, [250]);
    if (aman === 'starttls') {
      if (!/STARTTLS/i.test(ehlo.teks)) throw new Error('server SMTP tidak mendukung STARTTLS');
      await perintah(s, 'STARTTLS', [220]);
      s.sock.removeAllListeners('data'); s.sock.removeAllListeners('error'); s.sock.removeAllListeners('close');
      s.sock = await new Promise((ok, gagal) => { const t = tls.connect({socket: sock, servername: cfg.host}, () => ok(t)); t.once('error', gagal); });
      s.baca = pembaca(s.sock);
      ehlo = await perintah(s, 'EHLO ' + nama, [250]);
    }
    if (cfg.user) {
      if (/AUTH[^\n]*PLAIN/i.test(ehlo.teks)) await perintah(s, 'AUTH PLAIN ' + Buffer.from('\0' + cfg.user + '\0' + cfg.pass).toString('base64'), [235]);
      else { await perintah(s, 'AUTH LOGIN', [334]); await perintah(s, b64(cfg.user), [334]); await perintah(s, b64(cfg.pass), [235]); }
    }
    s.sock.on('close', () => { if (sesi === s) sesi = null; });
    return s;
  }

  function tutup() {
    clearTimeout(diam);
    const s = sesi; sesi = null;
    if (s) { try { s.sock.end('QUIT\r\n'); } catch (_) {} }
  }

  async function kirimSatu(m) {
    if (!sesi) sesi = await sambung();
    const s = sesi;
    try {
      await perintah(s, 'MAIL FROM:<' + alamat(cfg.from) + '>', [250]);
      await perintah(s, 'RCPT TO:<' + alamat(m.ke) + '>', [250, 251]);
      await perintah(s, 'DATA', [354]);
      const isi = susunPesan({dari: cfg.from, balasKe: cfg.replyTo, ...m}).replace(/\r\n\./g, '\r\n..');
      const r = await perintah(s, isi + '.', [250]);
      return {ok: true, balasan: r.teks.slice(0, 200)};
    } catch (e) {
      // Penerima ditolak (5xx pada RCPT) tidak merusak sesi; selain itu sambung ulang di kiriman berikutnya.
      if (e.kode >= 500 && e.kode < 600 && sesi === s) { try { await perintah(s, 'RSET', [250]); } catch (_) { tutup(); } } else tutup();
      throw e;
    } finally {
      clearTimeout(diam);
      diam = setTimeout(tutup, 30000); diam.unref && diam.unref();
    }
  }

  // Satu per satu (antre) agar perintah SMTP tidak bertumpuk di satu koneksi.
  function kirim(m) {
    const p = antre.then(() => kirimSatu(m));
    antre = p.catch(() => {});
    return p;
  }

  return {kirim, tutup, siap, info: () => ({siap: siap(), host: cfg.host || '', dari: cfg.from || ''})};
}

// Kumpulan koneksi SMTP untuk blasting massal: tiap koneksi mengirim berurutan, beberapa koneksi berjalan bersamaan.
// atur(n) mengubah jumlah koneksi saat berjalan (koneksi lebih akan ditutup setelah kiriman terakhirnya).
function buatPool(cfg = {}, n = 1) {
  const klien = [];
  const sibuk = new Map();
  function atur(jml) {
    jml = Math.max(1, Math.floor(Number(jml)) || 1);
    while (klien.length < jml) { const k = buatSmtp(cfg); klien.push(k); sibuk.set(k, 0); }
    while (klien.length > jml) { const k = klien.pop(); if (!sibuk.get(k)) { k.tutup(); sibuk.delete(k); } }
  }
  atur(n);
  async function kirim(m) {
    const k = klien.reduce((a, b) => (sibuk.get(b) < sibuk.get(a) ? b : a));
    sibuk.set(k, sibuk.get(k) + 1);
    try { return await k.kirim(m); } finally {
      sibuk.set(k, sibuk.get(k) - 1);
      if (!klien.includes(k) && !sibuk.get(k)) { k.tutup(); sibuk.delete(k); }
    }
  }
  const siap = () => klien[0].siap();
  return {kirim, atur, siap, tutup: () => klien.forEach((k) => k.tutup()), info: () => ({...klien[0].info(), koneksi: klien.length})};
}

module.exports = {buatSmtp, buatPool, susunPesan};
