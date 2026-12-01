// Blasting email kode wildcard (MRKT-97).
//   - Antrean disimpan di tab "Blast Email" (ikut tersimpan ke primer.json & diteruskan ke Google Sheet).
//   - Server mengirim bertahap lewat SMTP (BLAST_PER_MENIT, BLAST_MAKS_HARI), lanjut sendiri setelah restart.
//   - Tombol "Klaim" di email → /api/blast/klik?i=<id> (catat klik) → /klaim/?kode=…&utm_* (kode terisi otomatis).
//   - Gambar 1×1 /api/blast/buka?i=<id> mencatat email dibuka (perkiraan: banyak aplikasi email memblokir gambar).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const K = {antre: 0, kampanye: 1, id: 2, kode: 3, email: 4, nama: 5, status: 6, kirim: 7, ket: 8, buka: 9, wBuka: 10, klik: 11, wKlik: 12};
const LEBAR = 13;
const ST = {antre: 'antre', terkirim: 'terkirim', gagal: 'gagal', batal: 'batal'};
const MAKS_COBA = 3;
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const TEMPLATE = {'wildcard-bali': {file: 'wildcard-bali.html', gambar: '/assets/email/wildcard-bali', subjek: 'Kode Wildcard YCS 2026 untukmu, {{NAMA}}'}};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fmtKode = (k) => (k.length === 8 ? k.slice(0, 4) + '-' + k.slice(4) : k);
const tglWib = (t) => new Date(t + 7 * 3600 * 1000).toISOString().slice(0, 10);

function buatBlast(o) {
  const app = o.app;
  const ubah = o.ubah || (() => {});
  const now = o.now || (() => Date.now());
  const situs = String(o.situs || 'https://ycs.topstar.id').replace(/\/+$/, '');
  const perMenit = Math.max(1, Math.min(120, Number(o.perMenit) || 20));
  const maksHari = Math.max(1, Number(o.maksHari) || 1500);
  const smtp = o.smtp;
  const tmplCache = {};
  let sedang = false, timer = 0;

  const ctx = () => app().ctx;
  const teksWib = (t) => ctx().teksWib_(t);
  const log = (a, d) => { try { ctx().logAdmin_(a, d); } catch (_) {} };
  const tab = (k) => ctx().tab_(app().ss, k);
  const barisBlast = () => tab('blast').rows; // rows[0] = kepala kolom
  const barisKode = () => tab('kode').rows;
  const props = () => app().props;
  const aktif = () => { try { return JSON.parse(props().get('blast_aktif') || 'null'); } catch (_) { return null; } };
  const hariIni = () => { let h = {}; try { h = JSON.parse(props().get('blast_hari') || '{}'); } catch (_) {} return h.tgl === tglWib(now()) ? h.n || 0 : 0; };
  const tambahHari = () => props().set('blast_hari', JSON.stringify({tgl: tglWib(now()), n: hariIni() + 1}));
  const cariId = (id) => (id && /^[A-Za-z0-9_-]{8,40}$/.test(id) ? barisBlast().find((r, i) => i > 0 && r[K.id] === id) : null);
  const statusKode = () => { const m = {}; barisKode().forEach((r, i) => { if (i > 0 && r[0]) m[String(r[0]).toUpperCase()] = String(r[3] || '').trim().toLowerCase(); }); return m; };

  function template(nama) {
    const t = TEMPLATE[nama];
    if (!t) return null;
    if (!tmplCache[nama]) tmplCache[nama] = fs.readFileSync(path.join(__dirname, 'email', t.file), 'utf8');
    return {...t, html: tmplCache[nama]};
  }
  function linkKlaim(kode, email, kampanye) {
    const q = new URLSearchParams({kode, utm_source: 'email', utm_medium: 'blast', utm_campaign: kampanye || 'wildcard', utm_content: 'tombol_klaim'});
    // Email di fragmen (#) tidak ikut terkirim ke server, log, atau Referer.
    return situs + '/klaim/?' + q + (email ? '#email=' + encodeURIComponent(email) : '');
  }
  // Isi template untuk satu penerima. lacak=false → link langsung (email uji/pratinjau).
  function render(r, a, lacak = true) {
    const t = template(a.template || 'wildcard-bali');
    const nama = String(r[K.nama] || '').trim() || 'Sobat YCS';
    const link = lacak ? situs + '/api/blast/klik?i=' + r[K.id] : linkKlaim(r[K.kode], r[K.email], a.kampanye);
    const piksel = lacak ? '<img src="' + situs + '/api/blast/buka?i=' + r[K.id] + '" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;">' : '';
    const html = t.html.split('{{URL_GAMBAR}}').join(situs + t.gambar).split('{{NAMA}}').join(esc(nama)).split('{{KODE}}').join(esc(fmtKode(r[K.kode])))
      .split('{{LINK_KLAIM}}').join(esc(link)).replace('</body>', piksel + '</body>');
    const subjek = String(a.subjek || t.subjek).split('{{NAMA}}').join(nama).split('{{KODE}}').join(fmtKode(r[K.kode]));
    const teks = `Halo ${nama},\n\nTerima kasih telah mengikuti seleksi Youth Character Summit 2026. Kamu mendapat kode wildcard:\n\n    ${fmtKode(r[K.kode])}\n\nKlaim benefitmu di:\n${link}\n\nKode hanya berlaku untuk email ini (${r[K.email]}).\n\nSalam,\nPanitia YCS 2026 — Universitas STEKOM\n\nBerhenti berlangganan: balas email ini dengan subjek "Unsubscribe".`;
    return {ke: r[K.email], subjek, html, teks, header: {'List-Unsubscribe': '<mailto:unsubscribe@stekom.ac.id?subject=Unsubscribe>'}};
  }

  /* ---------- antrean ---------- */
  function antrekan(kampanye) {
    const rows = barisBlast();
    const sudah = new Set(rows.filter((r, i) => i > 0 && r[K.kampanye] === kampanye && (r[K.status] === ST.antre || r[K.status] === ST.terkirim)).map((r) => String(r[K.email]).toLowerCase()));
    let ditambah = 0, klaim = 0;
    const waktu = teksWib(now());
    barisKode().forEach((r, i) => {
      if (i === 0 || !r[0]) return;
      const email = String(r[1] || '').trim().toLowerCase(), st = String(r[3] || '').trim().toLowerCase();
      if (!email || sudah.has(email)) return;
      if (st && st !== 'belum klaim') { klaim++; return; } // sudah klaim / hangus tidak dikirimi
      sudah.add(email);
      rows.push([waktu, kampanye, crypto.randomBytes(9).toString('base64url'), String(r[0]).toUpperCase(), email, String(r[2] || ''), ST.antre, '', '', 0, '', 0, '']);
      ditambah++;
    });
    return {ditambah, dilewatiKlaim: klaim};
  }
  function validasi(d) {
    const kampanye = String(d.kampanye || '').trim().toLowerCase();
    const subjek = String(d.subjek || '').trim();
    const tmpl = String(d.template || 'wildcard-bali');
    if (!/^[a-z0-9_-]{2,40}$/.test(kampanye) || subjek.length > 150 || !TEMPLATE[tmpl]) return null;
    return {kampanye, subjek: subjek || TEMPLATE[tmpl].subjek, template: tmpl};
  }
  function mulai(d) {
    const a = validasi(d);
    if (!a) return {ok: false, error: 'validation'};
    if (!smtp || !smtp.siap()) return {ok: false, error: 'smtp_belum_diatur'};
    const h = antrekan(a.kampanye);
    props().set('blast_aktif', JSON.stringify({...a, mulai: new Date(now()).toISOString()}));
    log('blast mulai', `${a.kampanye}: +${h.ditambah} antre`);
    ubah();
    jalankan();
    return {ok: true, ...h, ...status()};
  }
  function jeda() {
    const a = aktif();
    props().delete('blast_aktif');
    if (a) log('blast dijeda', a.kampanye);
    ubah();
    return {ok: true, ...status()};
  }
  function batal(d) {
    const kampanye = String((d && d.kampanye) || '').trim().toLowerCase();
    let n = 0;
    barisBlast().forEach((r, i) => { if (i > 0 && r[K.status] === ST.antre && (!kampanye || r[K.kampanye] === kampanye)) { r[K.status] = ST.batal; r[K.ket] = 'dibatalkan admin'; n++; } });
    const a = aktif();
    if (a && (!kampanye || a.kampanye === kampanye)) props().delete('blast_aktif');
    log('blast antrean dibatalkan', `${kampanye || 'semua'}: ${n}`);
    ubah();
    return {ok: true, dibatalkan: n, ...status()};
  }
  // Kirim ulang yang gagal: status gagal → antre (percobaan dihitung dari nol).
  function ulangGagal(d) {
    const kampanye = String((d && d.kampanye) || '').trim().toLowerCase();
    let n = 0;
    barisBlast().forEach((r, i) => { if (i > 0 && r[K.status] === ST.gagal && (!kampanye || r[K.kampanye] === kampanye)) { r[K.status] = ST.antre; r[K.ket] = ''; n++; } });
    ubah();
    return {ok: true, diulang: n, ...status()};
  }

  /* ---------- pengiriman ---------- */
  async function langkah() {
    if (sedang || !app() || (o.siap && !o.siap()) || !smtp || !smtp.siap()) return {dikirim: 0};
    const a = aktif();
    if (!a) return {dikirim: 0};
    if (hariIni() >= maksHari) return {dikirim: 0, batasHarian: true};
    const kode = statusKode();
    const r = barisBlast().find((x, i) => i > 0 && x[K.kampanye] === a.kampanye && x[K.status] === ST.antre);
    if (!r) { props().delete('blast_aktif'); log('blast selesai', a.kampanye); ubah(); return {dikirim: 0, selesai: true}; }
    const st = kode[r[K.kode]];
    if (st === undefined || (st && st !== 'belum klaim')) { r[K.status] = ST.batal; r[K.ket] = st ? 'kode ' + st : 'kode tidak ada lagi'; ubah(); return {dikirim: 0}; }
    sedang = true;
    const id = r[K.id];
    try {
      const m = render(r, a);
      await smtp.kirim(m);
      const x = cariId(id);
      if (x) { x[K.status] = ST.terkirim; x[K.kirim] = teksWib(now()); x[K.ket] = ''; }
      tambahHari();
      return {dikirim: 1};
    } catch (e) {
      const x = cariId(id);
      if (x) {
        const coba = (Number(String(x[K.ket]).match(/^coba (\d+)/)?.[1]) || 0) + 1;
        const permanen = e.kode >= 500 && e.kode < 600;
        x[K.ket] = (permanen || coba >= MAKS_COBA ? '' : 'coba ' + coba + ': ') + String(e.message || e).slice(0, 180);
        if (permanen || coba >= MAKS_COBA) x[K.status] = ST.gagal;
      }
      return {dikirim: 0, galat: String(e.message || e)};
    } finally {
      sedang = false;
      ubah();
    }
  }
  function jalankan() {
    if (timer || o.tanpaTimer) return;
    timer = setInterval(() => { langkah().catch((e) => console.error('blast:', e.message)); }, Math.round(60000 / perMenit));
    timer.unref && timer.unref();
  }

  /* ---------- pelacakan ---------- */
  function buka(id) {
    const r = cariId(id);
    if (r) { r[K.buka] = (Number(r[K.buka]) || 0) + 1; if (!r[K.wBuka]) r[K.wBuka] = teksWib(now()); ubah(); }
    return GIF;
  }
  function klik(id) {
    const r = cariId(id);
    if (!r) return situs + '/klaim/?' + new URLSearchParams({utm_source: 'email', utm_medium: 'blast', utm_content: 'tombol_klaim'});
    r[K.klik] = (Number(r[K.klik]) || 0) + 1;
    if (!r[K.wKlik]) r[K.wKlik] = teksWib(now());
    if (!Number(r[K.buka])) { r[K.buka] = 1; r[K.wBuka] = r[K.wKlik]; } // gambar diblokir tapi link diklik = pasti dibuka
    ubah();
    return linkKlaim(r[K.kode], r[K.email], r[K.kampanye]);
  }

  /* ---------- admin ---------- */
  function status() {
    const kode = statusKode();
    const per = {};
    barisBlast().forEach((r, i) => {
      if (i === 0 || !r[K.kampanye]) return;
      const s = per[r[K.kampanye]] = per[r[K.kampanye]] || {kampanye: r[K.kampanye], antre: 0, terkirim: 0, gagal: 0, batal: 0, dibuka: 0, diklik: 0, diklaim: 0};
      if (s[r[K.status]] !== undefined) s[r[K.status]]++;
      if (r[K.status] === ST.terkirim) {
        if (Number(r[K.buka]) > 0) s.dibuka++;
        if (Number(r[K.klik]) > 0) s.diklik++;
        if (kode[r[K.kode]] === 'sudah klaim') s.diklaim++;
      }
    });
    const gagalTerakhir = barisBlast().filter((r, i) => i > 0 && r[K.status] === ST.gagal).slice(-5).map((r) => ({email: r[K.email], ket: r[K.ket]}));
    const belum = barisKode().filter((r, i) => i > 0 && r[0] && (!r[3] || String(r[3]).trim().toLowerCase() === 'belum klaim')).length;
    return {aktif: aktif(), smtp: smtp ? smtp.info() : {siap: false}, hariIni: hariIni(), maksHari, perMenit, kodeBelumKlaim: belum,
      kampanye: Object.values(per), gagalTerakhir, templates: Object.keys(TEMPLATE)};
  }
  function contoh(d) {
    const r = barisKode().find((x, i) => i > 0 && x[0]) || ['YCS2026A', '', 'Peserta Uji'];
    return ['', '', 'contoh', String(r[0]).toUpperCase(), String(d.email || r[1] || 'contoh@email.com'), String(r[2] || 'Peserta Uji'), '', '', '', 0, '', 0, ''];
  }
  function pratinjau(d) {
    const a = validasi({...d, kampanye: d.kampanye || 'pratinjau'});
    if (!a) return {ok: false, error: 'validation'};
    const m = render(contoh(d), a, false);
    return {ok: true, subjek: m.subjek, html: m.html, ke: m.ke};
  }
  async function tes(d) {
    const email = String(d.email || '').trim().toLowerCase();
    const a = validasi({...d, kampanye: d.kampanye || 'tes'});
    if (!a || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) return {ok: false, error: 'validation'};
    if (!smtp || !smtp.siap()) return {ok: false, error: 'smtp_belum_diatur'};
    const m = render(contoh({email}), a, false);
    try { await smtp.kirim({...m, ke: email, subjek: '[TES] ' + m.subjek}); } catch (e) { return {ok: false, error: 'smtp_gagal', detail: String(e.message || e).slice(0, 200)}; }
    log('blast email uji', email);
    return {ok: true};
  }
  async function admin(d) {
    const aksi = d && d.aksi;
    if (aksi === 'status') return {ok: true, ...status()};
    if (aksi === 'mulai') return mulai(d);
    if (aksi === 'jeda') return jeda();
    if (aksi === 'batal') return batal(d);
    if (aksi === 'ulang-gagal') return ulangGagal(d);
    if (aksi === 'pratinjau') return pratinjau(d);
    if (aksi === 'tes') return tes(d);
    return {ok: false, error: 'validation'};
  }

  // Timer selalu jalan bila SMTP siap: blasting yang aktif sebelum restart otomatis berlanjut.
  if (o.mulaiTimer) jalankan();
  return {admin, langkah, buka, klik, status, render, linkKlaim, jalankan, GIF, get timer() { return !!timer; }};
}

// Konfigurasi dari env (server/index.cjs). Tanpa SMTP_HOST, fitur tetap tampil di admin dengan status "belum diatur".
function smtpDariEnv(e = process.env) {
  const {buatSmtp} = require('./smtp.cjs');
  return buatSmtp({host: e.SMTP_HOST, port: e.SMTP_PORT, user: e.SMTP_USER, pass: e.SMTP_PASS, from: e.SMTP_FROM || e.SMTP_USER, replyTo: e.SMTP_REPLY_TO,
    secure: e.SMTP_SECURE === 'none' ? 'none' : e.SMTP_SECURE || undefined});
}

module.exports = {buatBlast, smtpDariEnv, K, ST};
