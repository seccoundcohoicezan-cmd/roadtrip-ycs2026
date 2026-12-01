// Blasting email kode wildcard (MRKT-97).
//   - Antrean disimpan di tab "Blast Email" (ikut tersimpan ke primer.json & diteruskan ke Google Sheet).
//   - Server mengirim bertahap lewat SMTP (BLAST_PER_MENIT, BLAST_MAKS_HARI), lanjut sendiri setelah restart.
//   - Tombol "Klaim" di email → /api/blast/klik?i=<id> (catat klik) → /klaim/?kode=…&utm_* (kode terisi otomatis).
//   - Gambar 1×1 /api/blast/buka?i=<id> mencatat email dibuka (perkiraan: banyak aplikasi email memblokir gambar).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {jenisGalat} = require('./smtp.cjs');

const K = {antre: 0, kampanye: 1, id: 2, kode: 3, email: 4, nama: 5, status: 6, kirim: 7, ket: 8, buka: 9, wBuka: 10, klik: 11, wKlik: 12};
const LEBAR = 13;
const ST = {antre: 'antre', terkirim: 'terkirim', gagal: 'gagal', batal: 'batal'};
const MAKS_COBA = 3;
// Batas atas yang bisa dipilih admin. Angka nyata dibatasi kuota penyedia SMTP (lihat PRESET di admin).
const BATAS = {perMenit: 3000, maksHari: 1000000, paralel: 20};
const jepit = (v, min, max, bawaan) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? Math.max(min, Math.min(max, n)) : bawaan; };
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const TEMPLATE = {'wildcard-bali': {file: 'wildcard-bali.html', gambar: '/assets/email/wildcard-bali', subjek: '🎟️ {{NAMA}}, Tiket Wildcard YCS 2026 kamu menunggu diklaim!'}};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fmtKode = (k) => (k.length === 8 ? k.slice(0, 4) + '-' + k.slice(4) : k);
const tglWib = (t) => new Date(t + 7 * 3600 * 1000).toISOString().slice(0, 10);

function buatBlast(o) {
  const app = o.app;
  const ubah = o.ubah || (() => {});
  const now = o.now || (() => Date.now());
  const situs = String(o.situs || 'https://ycs.topstar.id').replace(/\/+$/, '');
  // Bawaan dari env; admin bisa mengubah lewat panel (disimpan di props 'blast_atur').
  const bawaan = {perMenit: jepit(o.perMenit, 1, BATAS.perMenit, 60), maksHari: jepit(o.maksHari, 1, BATAS.maksHari, 2000), paralel: jepit(o.paralel, 1, BATAS.paralel, 5)};
  const smtp = o.smtp;
  const tmplCache = {};
  const terbang = new Set(); // ID yang sedang dikirim (tidak diambil dua kali)
  let timer = 0, kredit = 0, tickTerakhir = 0;
  let indeks = {rows: null, n: 0, map: new Map()};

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
  function atur() {
    let a = {};
    try { a = JSON.parse(props().get('blast_atur') || '{}'); } catch (_) {}
    return {perMenit: jepit(a.perMenit, 1, BATAS.perMenit, bawaan.perMenit), maksHari: jepit(a.maksHari, 1, BATAS.maksHari, bawaan.maksHari), paralel: jepit(a.paralel, 1, BATAS.paralel, bawaan.paralel)};
  }
  // Indeks ID → baris (dibangun ulang bila tab berubah panjang/diganti) agar buka/klik tetap cepat di puluhan ribu baris.
  function cariId(id) {
    if (!id || !/^[A-Za-z0-9_-]{8,40}$/.test(id)) return null;
    const rows = barisBlast();
    if (indeks.rows !== rows || indeks.n !== rows.length) { const map = new Map(); rows.forEach((r, i) => { if (i > 0 && r[K.id]) map.set(r[K.id], r); }); indeks = {rows, n: rows.length, map}; }
    const r = indeks.map.get(id);
    return r && r[K.id] === id ? r : null;
  }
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
    const teks = `Halo ${nama},\n\nTerima kasih telah mengikuti seleksi Youth Character Summit 2026. Kamu mendapat kode wildcard:\n\n    ${fmtKode(r[K.kode])}\n\nKlaim tiket wildcard-mu sekarang (cuma 1 menit, kode sudah terisi otomatis):\n${link}\n\nKode hanya berlaku untuk email ini (${r[K.email]}).\n\nSalam,\nPanitia YCS 2026 — Universitas STEKOM\n\nBerhenti berlangganan: balas email ini dengan subjek "Unsubscribe".`;
    return {ke: r[K.email], subjek, html, teks, header: {'List-Unsubscribe': '<mailto:unsubscribe@stekom.ac.id?subject=Unsubscribe>'}};
  }

  /* ---------- antrean ---------- */
  function antrekan(kampanye) {
    const rows = barisBlast();
    const sudah = new Set(rows.filter((r, i) => i > 0 && r[K.kampanye] === kampanye && (r[K.status] === ST.antre || r[K.status] === ST.terkirim || r[K.status] === ST.gagal)).map((r) => String(r[K.email]).toLowerCase()));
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
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subjek)) return null; // subjek terisi alamat email (autofill browser) → tolak
    return {kampanye, subjek: subjek || TEMPLATE[tmpl].subjek, template: tmpl};
  }
  function mulai(d) {
    const a = validasi(d);
    if (!a) return {ok: false, error: 'validation'};
    if (!smtp || !smtp.siap()) return {ok: false, error: 'smtp_belum_diatur'};
    const h = antrekan(a.kampanye);
    props().set('blast_aktif', JSON.stringify({...a, mulai: new Date(now()).toISOString()}));
    props().set('blast_subjek', a.subjek);
    log('blast mulai', `${a.kampanye}: +${h.ditambah} antre`);
    ubah();
    jalankan();
    return {ok: true, ...h, ...status(a.kampanye)};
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
  // Kirim satu baris; hasil ditulis ke baris (dicari ulang lewat ID: tab bisa diganti saat menunggu SMTP).
  async function kirimBaris(r, a) {
    const id = r[K.id];
    terbang.add(id);
    try {
      await smtp.kirim(render(r, a));
      const x = cariId(id);
      if (x) { x[K.status] = ST.terkirim; x[K.kirim] = teksWib(now()); x[K.ket] = ''; }
      tambahHari();
      return 1;
    } catch (e) {
      const x = cariId(id);
      if (x) {
        const coba = (Number(String(x[K.ket]).match(/^coba (\d+)/)?.[1]) || 0) + 1;
        const permanen = e.kode >= 500 && e.kode < 600;
        x[K.ket] = (permanen || coba >= MAKS_COBA ? '' : 'coba ' + coba + ': ') + String(e.message || e).slice(0, 180);
        if (permanen || coba >= MAKS_COBA) x[K.status] = ST.gagal;
      }
      return 0;
    } finally {
      terbang.delete(id);
      ubah();
    }
  }
  // Satu gelombang: ambil hingga n email antre (dibatasi koneksi paralel & sisa kuota harian), kirim bersamaan.
  async function langkah(n = 1) {
    if (!app() || (o.siap && !o.siap()) || !smtp || !smtp.siap()) return {dikirim: 0};
    const a = aktif();
    if (!a) return {dikirim: 0};
    const at = atur();
    const sisaHari = at.maksHari - hariIni() - terbang.size;
    if (sisaHari <= 0) return {dikirim: 0, batasHarian: true};
    const ambil = Math.min(n, at.paralel - terbang.size, sisaHari);
    if (ambil <= 0) return {dikirim: 0};
    const kode = statusKode();
    const pilih = [];
    let adaAntre = false, berubah = false;
    for (const r of barisBlast()) {
      if (pilih.length >= ambil) break;
      if (r[K.kampanye] !== a.kampanye || r[K.status] !== ST.antre) continue;
      adaAntre = true;
      if (terbang.has(r[K.id])) continue;
      const st = kode[r[K.kode]];
      if (st === undefined || (st && st !== 'belum klaim')) { r[K.status] = ST.batal; r[K.ket] = st ? 'kode ' + st : 'kode tidak ada lagi'; berubah = true; continue; }
      pilih.push(r);
    }
    if (berubah) ubah();
    if (!adaAntre && !terbang.size) { props().delete('blast_aktif'); log('blast selesai', a.kampanye); ubah(); return {dikirim: 0, selesai: true}; }
    const hasil = await Promise.all(pilih.map((r) => kirimBaris(r, a)));
    return {dikirim: hasil.reduce((x, y) => x + y, 0)};
  }
  // Detak tiap 200 ms: kredit bertambah perMenit/60 per detik (token bucket) → kecepatan rata-rata sesuai pengaturan;
  // slot koneksi yang selesai langsung diisi lagi di detak berikutnya.
  function detak() {
    const t = now(), at = atur();
    if (smtp.atur) smtp.atur(at.paralel);
    const dt = tickTerakhir ? Math.min(5, (t - tickTerakhir) / 1000) : 1;
    tickTerakhir = t;
    kredit = Math.min(Math.max(1, at.perMenit / 60), kredit + dt * at.perMenit / 60);
    const n = Math.min(Math.floor(kredit), at.paralel - terbang.size);
    if (n < 1) return;
    kredit -= n;
    langkah(n).catch((e) => console.error('blast:', e.message));
  }
  function jalankan() {
    if (timer || o.tanpaTimer) return;
    timer = setInterval(detak, 200);
    timer.unref && timer.unref();
  }
  function simpanAtur(d) {
    const at = atur();
    const baru = {perMenit: jepit(d.perMenit, 1, BATAS.perMenit, at.perMenit), maksHari: jepit(d.maksHari, 1, BATAS.maksHari, at.maksHari), paralel: jepit(d.paralel, 1, BATAS.paralel, at.paralel)};
    props().set('blast_atur', JSON.stringify(baru));
    if (smtp && smtp.atur) smtp.atur(baru.paralel);
    log('blast atur batas', `${baru.perMenit}/menit, ${baru.maksHari}/hari, ${baru.paralel} koneksi`);
    ubah();
    return {ok: true, ...status()};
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
  // Kode belum klaim yang emailnya belum antre/terkirim di kampanye ini = akan dikirimi saat "Mulai blasting".
  function siapDikirim(kampanye) {
    const sudah = new Set(barisBlast().filter((r, i) => i > 0 && r[K.kampanye] === kampanye && (r[K.status] === ST.antre || r[K.status] === ST.terkirim || r[K.status] === ST.gagal)).map((r) => String(r[K.email]).toLowerCase()));
    return barisKode().filter((r, i) => i > 0 && r[0] && r[1] && (!r[3] || String(r[3]).trim().toLowerCase() === 'belum klaim') && !sudah.has(String(r[1]).trim().toLowerCase())).length;
  }
  // Tabel status per penerima (panel admin): filter, cari, halaman.
  function daftar(d) {
    const kampanye = String(d.kampanye || '').trim().toLowerCase();
    const filter = String(d.filter || 'semua'), cari = String(d.cari || '').trim().toLowerCase().slice(0, 80);
    const dari = Math.max(0, Math.floor(Number(d.dari)) || 0), n = Math.max(1, Math.min(200, Math.floor(Number(d.n)) || 50));
    const kode = statusKode();
    let isi;
    if (filter === 'belum') {
      const sudah = new Set(barisBlast().filter((r, i) => i > 0 && r[K.kampanye] === kampanye && (r[K.status] === ST.antre || r[K.status] === ST.terkirim || r[K.status] === ST.gagal)).map((r) => String(r[K.email]).toLowerCase()));
      isi = barisKode().filter((r, i) => i > 0 && r[0] && r[1] && !sudah.has(String(r[1]).trim().toLowerCase()))
        .map((r) => ({nama: String(r[2] || ''), email: String(r[1]).trim().toLowerCase(), kode: String(r[0]).toUpperCase(), status: 'belum dikirim', klaim: String(r[3] || 'belum klaim').toLowerCase(), waktuKirim: '', dibuka: 0, diklik: 0, ket: ''}));
    } else {
      isi = barisBlast().filter((r, i) => i > 0 && (!kampanye || r[K.kampanye] === kampanye)).map((r) => ({
        nama: String(r[K.nama] || ''), email: r[K.email], kode: r[K.kode], status: r[K.status], klaim: kode[r[K.kode]] || '', waktuKirim: r[K.kirim] ? String(r[K.kirim]) : '',
        dibuka: Number(r[K.buka]) || 0, waktuBuka: r[K.wBuka] ? String(r[K.wBuka]) : '', diklik: Number(r[K.klik]) || 0, waktuKlik: r[K.wKlik] ? String(r[K.wKlik]) : '', ket: String(r[K.ket] || '')}));
      const f = {antre: (x) => x.status === ST.antre, terkirim: (x) => x.status === ST.terkirim, gagal: (x) => x.status === ST.gagal, batal: (x) => x.status === ST.batal,
        dibuka: (x) => x.dibuka > 0, diklik: (x) => x.diklik > 0, klaim: (x) => x.klaim === 'sudah klaim'}[filter];
      if (f) isi = isi.filter(f);
      isi.reverse(); // terbaru di atas
    }
    if (cari) isi = isi.filter((x) => (x.nama + ' ' + x.email + ' ' + x.kode).toLowerCase().includes(cari));
    return {ok: true, total: isi.length, baris: isi.slice(dari, dari + n), berikutnya: dari + n < isi.length ? dari + n : null};
  }
  function status(kampanyeLihat) {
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
    const at = atur();
    const sisaAntre = Object.values(per).reduce((x, k) => x + (aktif() && k.kampanye === aktif().kampanye ? k.antre : 0), 0);
    const kampLihat = String(kampanyeLihat || (aktif() && aktif().kampanye) || 'wildcard_bali').trim().toLowerCase();
    const totalKode = barisKode().filter((r, i) => i > 0 && r[0]).length;
    return {aktif: aktif(), smtp: smtp ? smtp.info() : {siap: false}, hariIni: hariIni(), ...at, batas: BATAS, terbang: terbang.size, kodeBelumKlaim: belum,
      totalKode, siapDikirim: siapDikirim(kampLihat), kampanyeLihat: kampLihat,
      perkiraanMenit: sisaAntre ? Math.ceil(sisaAntre / at.perMenit) : 0,
      kampanye: Object.values(per), gagalTerakhir, templates: Object.keys(TEMPLATE),
      subjek: props().get('blast_subjek') || TEMPLATE['wildcard-bali'].subjek};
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
    try { await smtp.kirim({...m, ke: email, subjek: '[TES] ' + m.subjek}); } catch (e) { return {ok: false, error: jenisGalat(e), detail: String(e.message || e).slice(0, 200), smtp: smtp.info()}; }
    log('blast email uji', email);
    return {ok: true};
  }
  async function admin(d) {
    const aksi = d && d.aksi;
    if (aksi === 'status') return {ok: true, ...status(d.kampanye)};
    if (aksi === 'daftar') return daftar(d);
    if (aksi === 'mulai') return mulai(d);
    if (aksi === 'jeda') return jeda();
    if (aksi === 'atur') return simpanAtur(d);
    if (aksi === 'batal') return batal(d);
    if (aksi === 'ulang-gagal') return ulangGagal(d);
    if (aksi === 'pratinjau') return pratinjau(d);
    if (aksi === 'tes') return tes(d);
    if (aksi === 'cek-smtp') {
      if (!smtp || !smtp.siap()) return {ok: false, error: 'smtp_belum_diatur'};
      if (smtp.passContoh && smtp.passContoh()) return {ok: false, error: 'smtp_pass_contoh', smtp: smtp.info()};
      const r = smtp.cek ? await smtp.cek() : {ok: true};
      if (r.ok) log('blast cek smtp', 'berhasil, port ' + r.port);
      return {...r, smtp: smtp.info()};
    }
    return {ok: false, error: 'validation'};
  }

  // Timer selalu jalan bila SMTP siap: blasting yang aktif sebelum restart otomatis berlanjut.
  if (o.mulaiTimer) jalankan();
  return {admin, langkah, detak, buka, klik, status, render, linkKlaim, jalankan, GIF, get timer() { return !!timer; }};
}

// Konfigurasi dari env (server/index.cjs). Tanpa SMTP_HOST, fitur tetap tampil di admin dengan status "belum diatur".
// Nilai env dirapikan: spasi/CR di tepi dan tanda kutip pembungkus ("..." atau '...') dibuang.
// Editor env Dokploy menyimpan kutip & spasi apa adanya → password jadi salah dan Mailgun membalas 535.
const bersihEnv = (v) => { const t = String(v == null ? '' : v).replace(/^\uFEFF/, '').trim(); const m = t.match(/^(["'])([\s\S]*)\1$/); return (m ? m[2] : t).trim(); };
function smtpDariEnv(e = process.env) {
  const {buatPool} = require('./smtp.cjs');
  const g = (k) => bersihEnv(e[k]);
  return buatPool({host: g('SMTP_HOST'), port: g('SMTP_PORT'), user: g('SMTP_USER'), pass: g('SMTP_PASS'), from: g('SMTP_FROM') || g('SMTP_USER'), replyTo: g('SMTP_REPLY_TO'),
    secure: g('SMTP_SECURE') === 'none' ? 'none' : g('SMTP_SECURE') || undefined}, jepit(g('BLAST_PARALEL'), 1, BATAS.paralel, 5));
}

module.exports = {buatBlast, smtpDariEnv, bersihEnv, K, ST, BATAS};
