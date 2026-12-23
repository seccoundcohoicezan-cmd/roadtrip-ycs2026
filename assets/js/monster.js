/* Lawan Monster — event kolaboratif di panggung Festival Satu Kata.
   Tanpa library: satu <canvas> overlay + elemen HUD. Animasi hanya berjalan saat event tampil di layar.
   Alur tap: ketuk warga → tenaga turun dari langit ke warga → mengalir ke bar bersama.
   Tap dikumpulkan lalu dikirim per batch (interval dari server). Bila offline, antrean disimpan di
   localStorage dan dikirim ulang dengan seq yang sama (server menolak duplikat → tidak terhitung dua kali). */
(() => {
  'use strict';
  const nf = new Intl.NumberFormat('id-ID');
  const UJI = /[?&]uji-monster=/.test(location.search);
  const KUNCI_TOKEN = UJI ? 'ycs_mon_tok_uji' : 'ycs_mon_tok', KUNCI_ANTRE = UJI ? 'ycs_mon_antre_uji' : 'ycs_mon_antre';
  const MAKS_ANTRE = 150;      // batas tap tersimpan di klien (server tetap membatasi 10 tap/detik)
  const MAKS_PARTIKEL = 70;    // batas partikel agar HP kelas bawah tetap lancar
  const simpan = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const baca = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const mudah = (t) => 1 - Math.pow(1 - t, 3);
  const jam = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); const m = Math.floor(s / 60); return (m >= 60 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };

  function pasang(opsi) {
    const stage = opsi.stage, fest = opsi.festApi, now = opsi.now || Date.now;
    const endpoint = opsi.endpoint || '/api/monster';
    // Mode uji monster (dibuka admin): ?uji-monster=KODE → event terpisah, hanya terlihat oleh pembawa link,
    // tidak wajib membuka festival dan tidak mengikat perangkat. Token & antrean disimpan terpisah.
    const uji = (new URLSearchParams(location.search).get('uji-monster') || '').replace(/[^\w-]/g, '').slice(0, 20) || null;
    const bolehTap = () => !!uji || opsi.bolehTap();
    const gerakMinim = matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---------- DOM ---------- */
    const el = document.createElement('div');
    el.className = 'mon';
    el.hidden = true;
    el.innerHTML = `
      <canvas class="mon__kanvas" aria-hidden="true"></canvas>
      <div class="mon__tangkap" role="button" tabindex="0" aria-label="Ketuk untuk mengirim tenaga ke monster"></div>
      <div class="mon__hud" aria-live="polite">
        <div class="mon__baris"><span class="badge badge--live">Live</span><strong class="mon__nama"></strong><span class="mon__lvl"></span><span class="mon__pemain"></span></div>
        <div class="mon__bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="Tenaga bersama"><i></i><b></b></div>
        <div class="mon__baris mon__baris--kecil"><span class="mon__angka"></span><span class="mon__saya"></span></div>
        <div class="mon__nyawa" hidden><span>Warga hidup</span><div class="mon__nbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="Warga hidup"><i></i></div><b class="mon__npersen"></b></div>
      </div>
      <p class="mon__awas" hidden></p>
      <button type="button" class="mon__hindar" hidden><svg aria-hidden="true" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="14" cy="4.5" r="2"/><path d="m8 21 3-6 3 2v5M6 11l3-3 4 1 3 4 3 1M11 15l1-5"/></g></svg>HINDAR</button>
      <div class="mon__tiket" hidden><small>Tiket kamu</small><strong></strong><span></span></div>
      <div class="mon__tas" hidden role="group" aria-label="Potion kamu"><span class="mon__tas-judul">Potion</span></div>
      <p class="mon__ajak"></p>
      <div class="mon__pesan" hidden><h3></h3><p></p><a class="btn btn--live btn--sm" target="_blank" rel="noopener" hidden><svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="M8 5.5v13l11-6.5Z"/></svg>Tonton live</a><button type="button" class="btn btn--soft btn--sm mon__bagi">Ajak teman</button><button type="button" class="btn btn--soft btn--sm mon__tutup">Kembali ke festival</button></div>`;
    stage.append(el);
    const kanvas = el.querySelector('.mon__kanvas'), ctx = kanvas.getContext('2d');
    const tangkap = el.querySelector('.mon__tangkap'), hud = el.querySelector('.mon__hud');
    const $ = (s) => el.querySelector(s);
    const pesan = $('.mon__pesan');

    // Banner di luar panggung: mengajak pengunjung yang sedang di bagian lain halaman.
    const banner = document.createElement('a');
    banner.className = 'mon-banner';
    banner.href = '#satu-kata';
    banner.hidden = true;
    document.body.append(banner);
    let panggungTerlihat = false;
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { panggungTerlihat = e.isIntersecting; aturBanner(); if (panggungTerlihat) mulaiGambar(); }, { threshold: 0.25 }).observe(stage);

    /* ---------- Aset (dimuat hanya saat event ada) ---------- */
    const aset = {};
    function muatAset(wujud) {
      if (wujud !== 'raja_batu' || aset.lari) return;
      const img = (src) => { const i = new Image(); i.decoding = 'async'; i.src = src; return i; };
      aset.lari = img('/assets/img/monster/raja-lari.webp');     // 10 frame horizontal
      aset.runtuh = img('/assets/img/monster/raja-runtuh.webp'); // 9 frame horizontal
      aset.api = img('/assets/img/monster/raja-api.webp');       // 16 frame efek api dari GIF serangan panitia (tanpa latar)
      aset.lari.addEventListener('load', () => { aset.topeng = topeng(aset.lari, 10); });
    }
    // Topeng alfa sprite (per piksel) agar hanya TUBUH monster yang bisa dipukul, bukan kotak di sekitarnya.
    function topeng(gbr, n) {
      try {
        const c = document.createElement('canvas'); c.width = gbr.naturalWidth; c.height = gbr.naturalHeight;
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(gbr, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data, a = new Uint8Array(c.width * c.height);
        for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
        return { a, w: c.width, h: c.height, fw: c.width / n };
      } catch (e) { return null; }
    }
    let gambarTerakhir = null; // {i, x, y, w, h, balik} sprite Raja Batu yang terakhir digambar
    let poseApi = { dx: 0, dy: 0 }, tubuhUlang = null, jurusAktif = null, ujungRig = null;
    function kenaTubuh(px, py) {
      const g = gambarTerakhir, m = aset.topeng;
      if (!g || !m) return null; // belum siap → pakai kotak lama
      if (g.pose && (g.pose.rot || g.pose.dx)) { const q = g.pose, ax = px - g.pivX - q.dx, ay = py - g.pivY - q.dy, c = Math.cos(-q.rot), sn = Math.sin(-q.rot); px = g.pivX + (ax * c - ay * sn) / q.sx; py = g.pivY + (ax * sn + ay * c) / q.sy; }
      const r = Math.max(6, g.w * 0.035); // toleransi jari kecil di tepi tubuh
      for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
        let u = (px + dx - g.x) / g.w; const v = (py + dy - g.y) / g.h;
        if (g.balik) u = 1 - u;
        if (u < 0 || u > 1 || v < 0 || v > 1) continue;
        const sx = Math.floor(g.i * m.fw + u * (m.fw - 1)), sy = Math.floor(v * (m.h - 1));
        if (m.a[sy * m.w + sx] > 90) return true;
      }
      return false;
    }
    // Bola cahaya dirender sekali lalu dipakai ulang (lebih murah daripada gradient per frame).
    const bola = document.createElement('canvas');
    bola.width = bola.height = 48;
    { const b = bola.getContext('2d'); const g = b.createRadialGradient(24, 24, 0, 24, 24, 24);
      g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.25, 'rgba(255,224,102,.95)'); g.addColorStop(0.6, 'rgba(255,170,40,.35)'); g.addColorStop(1, 'rgba(255,170,40,0)');
      b.fillStyle = g; b.fillRect(0, 0, 48, 48); }

    /* ---------- State ---------- */
    let st = null;            // status terakhir dari server
    let tampilTenaga = 0;     // nilai bar yang dianimasikan
    let W = 0, H = 0, dpr = 1, raf = 0, tLalu = 0;
    const partikel = [];      // {x0,y0,x1,y1,x2,y2,t0,d1,d2,poin,diri}
    const teks = [];          // angka "+2" melayang
    let pukul = 0;            // waktu terakhir monster terkena tenaga (untuk efek kedip)
    let tumbuh = { dari: 1, ke: 1, t0: 0 };
    let akhir = null;         // animasi kemenangan {t0}
    let levelLama = 0, idLama = '', ditutup = '';
    let token = baca(KUNCI_TOKEN);
    // Animasi hati pecah di tengah panggung tiap nyawa karaktermu berkurang (sekali per penurunan, dari sumber mana pun).
    let hpAnim = null;
    function hatiBerkurang(hp, maks, meteor) {
      if (hp == null) return;
      if (hpAnim != null && hp < hpAnim && window.YCSRajaRig) window.YCSRajaRig.hatiPecah(stage, Math.max(0, hp), maks || (st && st.hpMaks) || 5, meteor ? 'nyawa · kena meteor' : 'nyawa');
      hpAnim = hp;
    }
    /* ---------- Suara pertempuran (assets/js/game-suara.js) ---------- */
    // Efek jurus dijadwalkan pada jam audio begitu jurus mulai tampil → bunyi tepat di detik benturan animasi,
    // tidak bergantung pada kelancaran frame. Meteor: siul saat mulai jatuh, ledakan saat menghantam (posisi kiri/kanan ikut).
    const SU = () => window.YCSSuara;
    let suaraKe = 0;
    function suaraJurus(ps) {
      const S = SU();
      if (!S || !aktif || ps == null || suaraKe === aktif.ke) return;
      suaraKe = aktif.ke;
      const D = aktif.D / 1000, dtk = (p) => (p - ps) * D; // detik dari sekarang menuju progres p
      if (ps < LEPAS) S.kumpulApi(0, dtk(LEPAS));
      if (aktif.jenis === 'meteor') {
        const tancap = LEPAS + 0.07 * (1 - LEPAS);
        if (dtk(tancap) >= 0) S.benturan('meteor', dtk(tancap));
        if (!hujan) return;
        const a0 = LEPAS * 0.75, sk = 1 - a0, JATUH = 0.13; // pemetaan sama dengan gambarHujanMeteor / RIG.gambarHujan
        hujan.daftar.forEach((m, i) => {
          const pan = (m.tx / Math.max(1, W)) * 2 - 1, kena = dtk(a0 + sk * m.tl), jatuh = dtk(a0 + sk * (m.tl - JATUH));
          if (kena < 0) return;
          if (jatuh >= 0 && i % 2 === 0) S.siulMeteor(jatuh, kena - jatuh, pan, Math.min(1.2, m.r));
          S.ledakan(kena, 0.45 + 0.45 * m.r, pan);
        });
        return;
      }
      const kontak = LEPAS + 0.12 * (1 - LEPAS); // rig: 0–0,12 fase serang = meledak maju sampai kontak
      if (dtk(kontak) < 0) return;
      S.ayun(Math.max(0, dtk(LEPAS) - 0.05), Math.max(0.06, dtk(kontak) - Math.max(0, dtk(LEPAS) - 0.05)), aktif.jenis === 'tebas');
      S.benturan(aktif.jenis, dtk(kontak));
      if (aktif.jenis === 'hentak' || aktif.jenis === 'tusuk') S.ledakan(dtk(LEPAS), 0.7, 0);
    }
    // Musik latar: menyala selama pertempuran, berhenti saat selesai; makin intens saat bos sekarat / jurus mendekat.
    function suaraFase() {
      tulisTas();
      const S = SU(); if (!S) return;
      if (st && st.fase === 'tanding' && !akhir) { if (!S.ingin) S.musikMulai('perang'); } // saat latihan dibuka, musik latihan dibiarkan
      else if (S.ingin === 'perang') S.musikBerhenti(2);
    }
    // Combo tap (candu): ketukan beruntun (jeda < 700 ms) menaikkan nada & angka; kelipatan 10 = perayaan kecil.
    let combo = 0, tCombo = 0, comboTampil = null;
    /* ---------- Potion (equipment dari Misi Pejuang; jumlah & efek dicatat server) ---------- */
    const POT = window.YCSPotion;
    let bekal = null, potGetar = 0;
    const efekPot = [];
    const adaIdentitas = () => { const i = (opsi.identitas && opsi.identitas()) || {}; return !!(i.email || i.wa || uji); };
    function setBekal(b) {
      if (!b) return;
      bekal = b; tulisTas();
      opsi.saatBekal && opsi.saatBekal(b);
    }
    // Misi yang selesai di HP dikirim ke server (klaim otomatis) → server menghitung peti & sisa potion.
    async function syncBekal() {
      if (!adaIdentitas() || blokir) return null;
      try {
        await pastikanToken();
        // Semua misi yang selesai di HP (urut waktu); server mencatat yang baru sampai batas 5 per hari.
        const m = baca('ycs_misi') || {};
        const misi = Object.keys(m).filter((k) => typeof m[k] === 'number' && m[k] > 1e12).sort((a, b) => m[a] - m[b]);
        const d = await minta({ aksi: 'misi', token, misi, uji });
        if (d && d.ok) {
          setBekal(d.bekal);
          if (d.ditolak && d.ditolak.length && opsi.saatMisiDitolak) opsi.saatMisiDitolak(d.ditolak);
          return d;
        }
      } catch (e) { /* coba lagi nanti */ }
      return null;
    }
    function tulisTas() {
      const tas = $('.mon__tas');
      if (!POT) { tas.hidden = true; return; }
      if (!tas.querySelector('.mon__pot')) tas.insertAdjacentHTML('beforeend', POT.URUT.map((j) => `<button type="button" class="mon__pot mon__pot--${j}" data-pot="${j}">${POT.ikon(j)}<b>0</b><small>${POT.DATA[j].nama}</small></button>`).join(''));
      POT.URUT.forEach((j) => {
        const n = bekal && bekal.sisa ? bekal.sisa[j] || 0 : 0, b = tas.querySelector(`[data-pot="${j}"]`);
        b.querySelector('b').textContent = n; b.classList.toggle('is-kosong', !n);
        b.setAttribute('aria-label', `${POT.DATA[j].nama}: ${n} tersisa, setara ${POT.DATA[j].tap} tap`);
      });
      tas.hidden = !(st && st.fase === 'tanding' && !akhir);
    }
    function mulaiEfekPotion(jenis, pts) {
      const t0 = performance.now(), g = geometri();
      efekPot.push({ jenis, t0, seed: Math.floor(Math.random() * 1000) });
      if (SU()) SU().potion(jenis);
      const kena = POT.KENA[jenis], bagi = Math.round(pts / kena.length);
      kena.forEach((ms, i) => setTimeout(() => {
        pukul = performance.now();
        teks.push({ s: '-' + nf.format(i === kena.length - 1 ? pts - bagi * (kena.length - 1) : bagi), x: g.x + (Math.random() - 0.5) * g.lebar * 0.5, y: g.atas + g.tinggi * (0.2 + Math.random() * 0.4), t0: performance.now(), warna: POT.DATA[jenis].warna, besar: 1.8 });
      }, ms));
      teks.push({ s: POT.DATA[jenis].teks, x: W / 2, y: H * 0.26, t0: t0 + 100, warna: POT.DATA[jenis].warna, besar: 2.6 });
      mulaiGambar();
    }
    let potJalan = false;
    async function pakaiPotion(jenis) {
      if (!st || st.fase !== 'tanding' || akhir) { tampilAjak('Potion dipakai saat Raja Batu muncul.', 2200); return; }
      if (!bolehTap()) { opsi.saatTerkunci && opsi.saatTerkunci(); return; }
      if (karakterMati) { tampilAjak('Karaktermu sudah tumbang di event ini.', 2200); return; }
      if (!bekal || !bekal.sisa || !bekal.sisa[jenis]) { tampilAjak('Potion habis! Selesaikan 5 Misi Pejuang di lobi untuk dapat 1 potion.', 3800); opsi.saatButuhPotion && opsi.saatButuhPotion(); return; }
      if (potJalan) return;
      potJalan = true;
      const rid = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      bekal.sisa[jenis]--; tulisTas(); // langsung terasa; dikembalikan bila server menolak
      const perkiraan = POT.DATA[jenis].tap * poin();
      mulaiEfekPotion(jenis, perkiraan);
      try {
        await pastikanToken();
        let d = null;
        for (let i = 0; i < 3 && !d; i++) { try { d = await minta({ aksi: 'potion', token, jenis, rid, e: st.id, uji }); } catch (e) { if (i === 2) throw e; } }
        if (d.ok) {
          if (d.bekal) setBekal(d.bekal);
          if (d.saya) sayaPoin = d.saya;
          if (d.tiket && d.tiket !== tiketSaya) { tiketSaya = d.tiket; opsi.saatTiket && opsi.saatTiket(d.tiket, st); }
          if (d.status) terapkan(d.status);
          if (!d.dup) tampilAjak(`${POT.DATA[jenis].nama} kena! +${nf.format(d.pts || perkiraan)} tenaga untukmu.`, 2400);
        } else {
          if (d.bekal) setBekal(d.bekal); else { bekal.sisa[jenis]++; tulisTas(); }
          tampilAjak(d.error === 'potion_habis' ? 'Potion habis. Kerjakan Misi Pejuang untuk dapat lagi.' : 'Potion belum bisa dipakai sekarang.', 2600);
        }
      } catch (e) { bekal.sisa[jenis]++; tulisTas(); tampilAjak('Koneksi gagal, potion tidak terpakai. Coba lagi.', 2600); }
      finally { potJalan = false; }
    }
    let perisaiKe = 0; // nomor jurus meteor yang kamu tahan dengan PERISAI
    let tiketSaya = null, blokir = null, karakterMati = false, hindarKe = 0, hpSaya = null, aku_sasaran = false; // karakter milik pemain: tumbang = tidak bisa menyerang // blokir: {error, nama} bila aturan 1 perangkat = 1 peserta menolak

    // Identitas perangkat: acak sekali, disimpan di localStorage + cookie (dipakai bersama halaman lain).
    function idPerangkat() {
      let id = null;
      try { id = localStorage.getItem('ycs_perangkat'); } catch (e) {}
      if (!id) { const m = document.cookie.match(/(?:^|; )ycs_perangkat=([\w-]{16,64})/); id = m && m[1]; }
      if (!id) id = crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
      try { localStorage.setItem('ycs_perangkat', id); } catch (e) {}
      document.cookie = 'ycs_perangkat=' + id + '; max-age=34560000; path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
      return id;
    }
    // Sidik jari ringan (bukan pelacak): hanya untuk menandai tiket dari perangkat yang tampak sama agar ditinjau panitia.
    async function sidik() {
      try {
        const c = document.createElement('canvas'); c.width = 120; c.height = 30;
        const x = c.getContext('2d'); x.font = '16px sans-serif'; x.fillStyle = '#f60'; x.fillText('YCS-2026 ✓', 2, 20);
        const bahan = [navigator.userAgent, navigator.language, Intl.DateTimeFormat().resolvedOptions().timeZone, screen.width + 'x' + screen.height + '@' + devicePixelRatio,
          navigator.hardwareConcurrency, navigator.deviceMemory, navigator.platform, c.toDataURL().slice(-64)].join('|');
        const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(bahan));
        return Array.from(new Uint8Array(h).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
      } catch (e) { return ''; }
    }
    const PESAN_BLOKIR = {
      perangkat_dipakai: (d) => `Perangkat ini sudah terdaftar atas nama ${d.nama || 'peserta lain'}. 1 perangkat hanya untuk 1 peserta.`,
      email_perangkat_lain: () => 'Emailmu sudah dipakai ikut dari perangkat lain. 1 peserta hanya dari 1 perangkat. Hubungi panitia bila ganti HP.',
      uji_berakhir: () => 'Link uji ini sudah tidak berlaku. Minta link baru ke admin.',
      belum_festival: () => 'Datamu belum tercatat di festival. Kirim satu kata dulu, lalu ikut melawan.',
      tanpa_identitas: () => 'Isi ulang data festival (nama, sekolah, email) di bawah untuk ikut melawan.',
    };
    let antre = baca(KUNCI_ANTRE) || { e: '', n: 0, kirim: null, seq: 0 };
    let timerPoll = 0, timerKirim = 0, sedangKirim = false, gagalBeruntun = 0;

    function ukur() {
      const w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      dpr = RES ? RES.dpr : Math.min(2, window.devicePixelRatio || 1);
      W = w; H = h;
      kanvas.width = Math.round(w * dpr); kanvas.height = Math.round(h * dpr);
      posBar = null;
    }
    // Resolusi kanvas adaptif bersama festival (assets/js/festival.js): turun otomatis bila HP tidak kuat.
    const RES = window.YCSResolusi;
    if (RES) RES.dengar(ukur);
    new ResizeObserver(ukur).observe(stage);
    // Batas bawah HUD → variabel CSS: peringatan jurus & tombol layar penuh ditata tepat di bawahnya (tidak menumpuk).
    new ResizeObserver(() => { posBar = null; if (hud.offsetHeight) stage.style.setProperty('--mon-hud-b', (hud.offsetTop + hud.offsetHeight + 8) + 'px'); }).observe(hud);

    const levelIdx = () => Math.max(0, Math.min((st.levelMaks || 1) - 1, (st.level || 1) - 1));
    const target = () => (st && st.target ? st.target[levelIdx()] : 1);
    const poin = () => (st && st.poin ? st.poin[levelIdx()] : 1);
    const pending = () => antre.n + (antre.kirim ? antre.kirim.n : 0);

    // Posisi monster: tengah plaza, kaki di sekitar 80% lantai. Tinggi mengikuti skala level.
    // Monster berkeliling plaza: posisi ternormalisasi (x 0..1 lebar, y 0..1 kedalaman lantai).
    const jalan = { x: 0.5, y: 0.6, tx: 0.5, ty: 0.6, arah: 1, jeda: 0.8, bergerak: false };
    const sinarJurus = [];   // pancaran jurus: {t0, x0, y0, x1, y1}
    const konfeti = [];
    let jurusDitembak = 0, jurusSinkron = 0, prediksi = null; // prediksi: {ke, nyawa} sampai server mengonfirmasi jurus
    const AWAL_JURUS = 1300; // telegraf (ms) sebelum jurus
    // Animasi jurus (digambar sendiri di kanvas, durasi dari admin: monster_jurus_anim).
    // p 0..LEPAS = mengumpulkan api, LEPAS = ledakan tepat di waktu jurus (pancaran keluar), sesudahnya gelombang api.
    const LEPAS = 0.55;
    const serangMs = () => (st && st.jurusAnimMs) || 1600;
    // Jenis jurus berikutnya dari server (pola sama di semua HP); meteor = jurus area dengan durasi lebih panjang.
    const jenisBerikut = () => (st && st.jurusJenis) || (window.YCSRajaRig ? window.YCSRajaRig.DAFTAR[((st && st.jurusKe) || 0) % 3] : 'tusuk');
    const durasiJurus = (jenis) => (jenis === 'meteor' ? Math.max(3000, serangMs() * 1.8) : serangMs());
    // Jurus yang sedang tampil dikunci (waktu, jenis, durasi) sampai animasinya selesai, sehingga status baru dari server
    // (jurusBerikut sudah maju) tidak memotong gerakan di tengah jalan.
    let aktif = null; // {T, jenis, D, ke}
    function progresSerang() {
      if (akhir && akhir.jenis === 'monster') { const D = serangMs(), u = (performance.now() - akhir.t0) / D; return u >= 0 && u < 1 ? u : null; }
      const t = now();
      if (aktif) { const p = (aktif.D * LEPAS - (aktif.T - t)) / aktif.D; if (p >= 0 && p < 1) return p; aktif = null; }
      const s = sisaJurus();
      if (s === Infinity) return null;
      const jenis = jenisBerikut(), D = durasiJurus(jenis);
      if (s <= D * LEPAS && s > -D * (1 - LEPAS)) { aktif = { T: st.jurusBerikut, jenis, D, ke: (st.jurusKe || 0) + 1 }; mulaiHujan(); return (D * LEPAS - s) / D; }
      return null;
    }
    // Meteor deterministik per jurus (benih = waktu jurus) + beberapa meteor diarahkan ke warga yang terlihat & karaktermu.
    let hujan = null;
    function mulaiHujan() {
      hujan = null;
      if (!aktif || aktif.jenis !== 'meteor' || !window.YCSRajaRig || gerakMinim) return;
      const l = fest && fest.lantai ? fest.lantai() : { y0: H * 0.4, y1: H * 0.97 };
      const khusus = [];
      if (fest && fest.saya && fest.saya.layar && !fest.saya.mati) khusus.push([fest.saya.layar.x, fest.saya.layar.kaki]);
      ((fest && fest.tampil) || []).filter((w) => w.layar && !w.mati && w !== fest.saya).slice(0, 6).forEach((w) => khusus.push([w.layar.x, w.layar.kaki]));
      hujan = { daftar: window.YCSRajaRig.hujan(aktif.T, W < 520 ? 26 : 36, { x0: W * 0.03, x1: W * 0.97, y0: l.y0 + (l.y1 - l.y0) * 0.15, y1: l.y1 }, khusus), getar: 0 };
    }
    // Getaran layar sesaat setelah ledakan.
    function getarLayar() {
      const p = progresSerang();
      if (p == null || gerakMinim || p < LEPAS) return 0;
      if (aktif && aktif.jenis === 'meteor') return hujan ? hujan.getar * 5 : 0;
      if (p > LEPAS + 0.18) return 0;
      return (1 - (p - LEPAS) / 0.18) * 7;
    }
    const sisaJurus = () => (st && st.fase === 'tanding' && st.jurus && st.jurusBerikut ? st.jurusBerikut - now() : Infinity);
    function gerakMonster(dt) {
      jalan.bergerak = false;
      if (!st || gerakMinim || !dt) return;
      if (akhir && akhir.jenis === 'kabur') { jalan.arah = jalan.x < 0.5 ? -1 : 1; jalan.x += jalan.arah * dt * 0.5; jalan.bergerak = true; return; }
      if (akhir || st.fase !== 'tanding' || progresSerang() != null) return;
      if (jenisBerikut() === 'meteor' && sisaJurus() < 2600) return; // diam bersiap menancapkan trisula
      // Kejar sasaran jurus berikutnya: berdiri di samping warga sasaran terdekat yang masih berdiri.
      const kejar = sasaranTerdekat();
      if (kejar) {
        jalan.tx = Math.min(0.85, Math.max(0.15, kejar.x + (kejar.x > jalan.x ? -0.07 : 0.07)));
        jalan.ty = Math.min(0.9, Math.max(0.45, kejar.y));
        jalan.jeda = 0;
      } else if (jalan.jeda > 0) { jalan.jeda -= dt; return; }
      const dx = jalan.tx - jalan.x, dy = jalan.ty - jalan.y, d = Math.hypot(dx, dy);
      if (d < 0.01) { if (kejar) return; jalan.tx = 0.24 + Math.random() * 0.52; jalan.ty = 0.6 + Math.random() * 0.24; jalan.jeda = 0.3 + Math.random() * 1.3; jalan.v = 0; return; }
      // kecepatan naik-turun halus (ease) menuju target, melambat saat hampir sampai
      const maks = (kejar ? 0.13 : 0.075) * (1 + 0.2 * levelIdx());
      jalan.v = (jalan.v || 0) + (Math.min(maks, d * 1.6) - (jalan.v || 0)) * Math.min(1, dt * 3);
      const v = jalan.v * dt;
      jalan.x += dx / d * Math.min(v, d); jalan.y += dy / d * Math.min(v, d) * 0.6;
      if (Math.abs(dx) > 0.004) jalan.arah = dx < 0 ? -1 : 1;
      jalan.bergerak = true;
    }
    // Warga sasaran (dari server) yang paling dekat dengan monster.
    let sasaranWarga = [];
    function sasaranTerdekat() {
      let pilih = null, jarak = Infinity;
      for (const w of sasaranWarga) {
        if (!w || w.mati) continue;
        const d = Math.abs(w.x - jalan.x) + Math.abs(w.y - jalan.y) * 0.6;
        if (d < jarak) { jarak = d; pilih = w; }
      }
      return pilih;
    }
    function terapkanSasaran() {
      if (!fest || !fest.cariNK) return;
      const ada = (n, k) => fest.cariNK(n, k) || (fest.pastikan && n ? fest.pastikan({ n, k, p: '', m: 0 }) : null);
      sasaranWarga = (st && st.fase === 'tanding' && st.jurusTarget || []).map(([n, k]) => ada(n, k)).filter(Boolean);
      fest.setSasaran(sasaranWarga);
      aku_sasaran = !!(fest.saya && sasaranWarga.includes(fest.saya));
    }
    function geometri() {
      const l = fest && fest.lantai ? fest.lantai() : { y0: H * 0.35, y1: H * 0.97 };
      const skala = st && st.skala ? st.skala[levelIdx()] : 1;
      const tt = Math.min(1, (performance.now() - tumbuh.t0) / 900);
      const s = tumbuh.dari + (tumbuh.ke - tumbuh.dari) * mudah(tt);
      const dalam = 0.88 + 0.5 * (jalan.y - 0.6); // makin dekat penonton makin besar
      const besar = akhir && akhir.jenis === 'monster' ? 1 + 0.2 * Math.min(1, (performance.now() - akhir.t0) / 900) : 1;
      const tinggi = Math.min(H * 0.82, H * 0.3 * (tumbuh.t0 ? s : skala) * (W < 520 ? 1.15 : 1) * dalam * besar);
      const kaki = l.y0 + (l.y1 - l.y0) * jalan.y;
      return { x: W * jalan.x, kaki, tinggi, atas: kaki - tinggi, lebar: tinggi * (st && st.wujud === 'lucu' ? 1.05 : 0.8) };
    }
    // Titik tujuan aliran tenaga di bar (koordinat panggung). Posisi bar relatif terhadap panggung disimpan dan hanya
    // diukur ulang saat ukuran berubah: getBoundingClientRect tiap frame memaksa layout ulang (penyebab patah-patah).
    let posBar = null;
    function titikBar() {
      if (!posBar || !posBar.w) {
        const r = hud.getBoundingClientRect(), s = stage.getBoundingClientRect(), bar = $('.mon__bar').getBoundingClientRect();
        posBar = { x: bar.left - s.left, w: bar.width, y: bar.top - s.top + bar.height / 2 || r.bottom - s.top };
      }
      const frac = Math.min(1, tampilTenaga / Math.max(1, target()));
      return { x: posBar.x + posBar.w * Math.max(0.04, frac), y: posBar.y };
    }

    /* ---------- Gambar ---------- */
    function gambarMonsterLucu(g, t, kedip, mati) {
      // Monster kartun bulat bernuansa Bali: badan emas, kain poleng, mahkota kecil, mata besar, pipi merah.
      const { x, kaki, tinggi } = g;
      const r = tinggi * 0.42, cy = kaki - r * 1.05 - Math.sin(t / 380) * r * 0.04;
      ctx.save();
      ctx.translate(x, cy);
      if (mati) { ctx.globalAlpha = 1 - mati; ctx.scale(1 - mati * 0.9, 1 - mati * 0.9); ctx.rotate(mati * 2); }
      // bayangan
      ctx.fillStyle = 'rgba(80,50,20,.18)';
      ctx.beginPath(); ctx.ellipse(0, r * 1.05, r * 0.9, r * 0.18, 0, 0, Math.PI * 2); ctx.fill();
      // kaki
      ctx.fillStyle = '#E2A03B';
      [-0.45, 0.45].forEach((k) => { ctx.beginPath(); ctx.ellipse(r * k, r * 0.92, r * 0.24, r * 0.16, 0, 0, Math.PI * 2); ctx.fill(); });
      // badan
      const gb = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 1.1);
      gb.addColorStop(0, '#FFE58A'); gb.addColorStop(1, '#F2A93B');
      ctx.fillStyle = gb;
      ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.95, 0, 0, Math.PI * 2); ctx.fill();
      // kain poleng (kotak hitam-putih)
      ctx.save();
      ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.95, 0, 0, Math.PI * 2); ctx.clip();
      const kot = r * 0.18;
      for (let i = -6; i < 6; i++) for (let j = 0; j < 3; j++) { ctx.fillStyle = (i + j) % 2 ? '#2B2B2B' : '#FFFFFF'; ctx.fillRect(i * kot, r * 0.42 + j * kot, kot, kot); }
      ctx.fillStyle = '#D7263D'; ctx.fillRect(-r, r * 0.34, r * 2, r * 0.1);
      ctx.restore();
      // tangan melambai
      ctx.strokeStyle = '#E2A03B'; ctx.lineWidth = r * 0.16; ctx.lineCap = 'round';
      const lam = Math.sin(t / 220) * 0.4;
      ctx.beginPath(); ctx.moveTo(-r * 0.9, 0); ctx.lineTo(-r * 1.25, -r * (0.3 + lam)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 0.9, 0); ctx.lineTo(r * 1.25, -r * (0.3 - lam)); ctx.stroke();
      // mahkota kecil
      ctx.fillStyle = '#FFC93C'; ctx.strokeStyle = '#B7791F'; ctx.lineWidth = r * 0.03;
      ctx.beginPath(); ctx.moveTo(-r * 0.4, -r * 0.82);
      [-0.25, -0.1, 0.1, 0.25, 0.4].forEach((k, i) => ctx.lineTo(r * k, -r * (i % 2 ? 0.82 : 1.15)));
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#D7263D'; ctx.beginPath(); ctx.arc(0, -r * 0.95, r * 0.06, 0, Math.PI * 2); ctx.fill();
      // mata besar
      const kedipMata = (Math.floor(t / 2600) % 3 === 0 && (t % 2600) < 140) ? 0.15 : 1;
      [-0.35, 0.35].forEach((k) => {
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(r * k, -r * 0.25, r * 0.22, r * 0.24 * kedipMata, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2B1A10'; ctx.beginPath(); ctx.ellipse(r * k + r * 0.03, -r * 0.22, r * 0.11, r * 0.13 * kedipMata, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(r * k + r * 0.07, -r * 0.28, r * 0.04, 0, Math.PI * 2); ctx.fill();
      });
      // pipi & mulut tersenyum (lidah kecil)
      ctx.fillStyle = 'rgba(255,107,107,.55)';
      [-0.6, 0.6].forEach((k) => { ctx.beginPath(); ctx.ellipse(r * k, r * 0.02, r * 0.12, r * 0.08, 0, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = '#7A2E1F'; ctx.beginPath(); ctx.arc(0, r * 0.05, r * 0.2, 0, Math.PI); ctx.fill();
      ctx.fillStyle = '#FF7B9C'; ctx.beginPath(); ctx.ellipse(0, r * 0.18, r * 0.09, r * 0.06, 0, 0, Math.PI * 2); ctx.fill();
      // kedip putih saat terkena tenaga
      if (kedip > 0) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = `rgba(255,255,255,${kedip * 0.6})`; ctx.fillRect(-r * 1.4, -r * 1.3, r * 2.8, r * 2.6); }
      ctx.restore();
    }
    function gambarRajaBatu(g, t, kedip, mati) {
      const lari = aset.lari, runtuh = aset.runtuh;
      const ps = mati == null ? progresSerang() : null;
      const sumber = mati != null && runtuh && runtuh.complete ? runtuh : lari;
      if (!sumber || !sumber.complete || !sumber.naturalWidth) return gambarMonsterLucu(g, t, kedip, mati);
      const n = sumber === runtuh ? 9 : 10;
      const fw = sumber.naturalWidth / n, fh = sumber.naturalHeight;
      const i = sumber === runtuh ? Math.min(n - 1, Math.floor((mati || 0) * n)) : ps != null ? (ps < LEPAS ? 0 : ps < LEPAS + 0.25 ? 4 : 5) : Math.floor(t / (jalan.bergerak ? 170 : 520)) % n;
      // saat jurus: monster terangkat & membesar sedikit (mengumpulkan tenaga), lalu menghentak saat ledakan
      const angkat = ps == null ? 0 : ps < LEPAS ? ps / LEPAS : Math.max(0, 1 - (ps - LEPAS) / 0.2);
      const h = g.tinggi * (1 + 0.07 * angkat), w = h * fw / fh;
      const siaga = sisaJurus() < AWAL_JURUS || (akhir && akhir.jenis === 'monster');
      const goyang = kedip > 0 || siaga ? Math.sin(t / 18) * h * (siaga ? 0.02 : 0.012) : 0;
      ctx.save();
      ctx.fillStyle = 'rgba(60,40,20,.2)';
      ctx.beginPath(); ctx.ellipse(g.x, g.kaki, w * 0.42, h * 0.06, 0, 0, Math.PI * 2); ctx.fill();
      if (siaga) gambarAura(g, t);
      // Gerak tubuh selaras efek api: ancang-ancang (tegak, condong ke belakang, jongkok, gemetar) → terjang ke depan → pulih.
      const pz = { rot: 0, sx: 1, sy: 1, dx: 0, dy: 0 };
      if (ps != null && !gerakMinim) {
        const keluar = (u) => 1 - Math.pow(1 - u, 3), arahP = jalan.arah < 0 ? -1 : 1;
        if (ps < LEPAS) { const u = ps / LEPAS, e = keluar(u); pz.rot = -0.24 * e; pz.sy = 1 - 0.12 * e; pz.sx = 1 + 0.07 * e; pz.dx = -w * 0.12 * e + Math.sin(t / 22) * w * (0.006 + 0.022 * u); pz.dy = Math.cos(t / 27) * h * 0.01 * u; }
        else { const u = (ps - LEPAS) / (1 - LEPAS), m = u < 0.16 ? keluar(u / 0.16) : u < 0.3 ? 1 : Math.max(0, 1 - (u - 0.3) / 0.7) ** 2; pz.rot = 0.3 * m; pz.sx = 1 + 0.1 * m; pz.sy = 1 + 0.14 * m; pz.dx = w * 0.34 * m; pz.dy = h * 0.04 * m; }
        pz.rot *= arahP; pz.dx *= arahP;
        ctx.translate(g.x + pz.dx, g.kaki + pz.dy); ctx.rotate(pz.rot); ctx.scale(pz.sx, pz.sy); ctx.translate(-g.x, -g.kaki);
      }
      const RIG = window.YCSRajaRig;
      if (ps == null) jurusAktif = null;
      if (ps != null && !gerakMinim && RIG && lari.complete) {
        // Jurus memakai rig (badan melengkung + lengan berputar). Jenis jurus berganti tiap jurus (sama untuk semua pemain).
        if (!aset.rig) aset.rig = RIG.bangun(lari);
        jurusAktif = aktif ? aktif.jenis : jurusAktif || jenisBerikut();
        if (aset.rig) {
          ctx.restore(); ctx.save();
          const awal = ps < LEPAS, P = RIG.pose(jurusAktif, awal ? 'awal' : 'serang', awal ? ps / LEPAS : (ps - LEPAS) / (1 - LEPAS), t);
          const o = { x: g.x - w / 2, y: g.kaki - h, w, h, balik: jalan.arah < 0 };
          ujungRig = RIG.gambar(ctx, aset.rig, o, P, t);
          tubuhUlang = { rig: true, o, P, t };
          gambarTerakhir = { i: 0, x: o.x, y: o.y, w, h, balik: o.balik, pivX: g.x, pivY: g.kaki, pose: { rot: 0, sx: P.skala, sy: P.skala, dx: 0, dy: -P.angkat * h } };
          poseApi = { dx: 0, dy: 0 };
          ctx.restore();
          return;
        }
      }
      ctx.translate(g.x, 0); ctx.scale(jalan.arah < 0 && mati == null ? -1 : 1, 1); ctx.translate(-g.x, 0);
      if (mati != null && mati > 0.85) ctx.globalAlpha = Math.max(0, 1 - (mati - 0.85) / 0.15);
      ctx.drawImage(sumber, i * fw, 0, fw, fh, g.x - w / 2 + goyang, g.kaki - h - g.tinggi * 0.04 * angkat, w, h);
      tubuhUlang = ps != null && sumber === lari ? { m: ctx.getTransform(), i, fw, fh, x: g.x - w / 2 + goyang, y: g.kaki - h - g.tinggi * 0.04 * angkat, w, h } : null;
      gambarTerakhir = sumber === lari ? { i, x: g.x - w / 2 + goyang, y: g.kaki - h - g.tinggi * 0.04 * angkat, w, h, balik: jalan.arah < 0, pivX: g.x, pivY: g.kaki, pose: pz } : null;
      poseApi = pz;
      if (kedip > 0) { // kedip terang tipis di atas sprite
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = kedip * 0.35;
        ctx.drawImage(sumber, i * fw, 0, fw, fh, g.x - w / 2 + goyang, g.kaki - h, w, h);
      }
      ctx.restore();
    }

    // Jurus api buatan sendiri (tanpa sprite, tanpa kotak): bola api berputar masuk ke dada monster → ledakan
    // → gelombang kejut di tanah + dua sabetan api melengkung ke kiri & kanan + percikan bara.
    function acakJurus(ke) { let x = (ke * 9301 + 49297) % 233280; return () => (x = (x * 9301 + 49297) % 233280) / 233280; }
    function gambarJurusEfek(g, p) {
      // Efek api hasil adaptasi GIF serangan panitia: tubuh monster tetap utuh, api mengelilinginya (tanpa kotak).
      const A = aset.api;
      if (st && st.wujud !== 'lucu' && A && A.complete && A.naturalWidth) {
        const n = 16, fw = A.naturalWidth / n, fh = A.naturalHeight;
        const met = aktif && aktif.jenis === 'meteor';
        const pq = p < LEPAS ? p / LEPAS : met ? Math.min(1, (p - LEPAS) / (1 - LEPAS) / 0.35) : (p - LEPAS) / (1 - LEPAS);
        const kf = p < LEPAS ? Math.min(7.99, pq * 8) : 8 + Math.min(7.99, pq * 8), k = Math.floor(kf), kfr = kf - k;
        const lebar = g.tinggi * (met ? 1.8 : 2.1), tinggi = lebar * fh / fw;
        const cx = g.x, cy = met ? g.kaki - g.tinggi * 0.2 : g.kaki - g.tinggi * 0.5;
        if (met && p >= LEPAS && ujungRig) gambarRune(ujungRig, g, (p - LEPAS) / (1 - LEPAS));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = p > 0.92 ? Math.max(0, (1 - p) / 0.08) : 1;
        ctx.translate(poseApi.dx * 1.4, poseApi.dy); // api ikut terlempar ke arah terjangan
        if (jalan.arah < 0) { ctx.translate(cx, 0); ctx.scale(-1, 1); ctx.translate(-cx, 0); }
        if (k >= 8 && k <= 11) ctx.globalAlpha *= tubuhUlang && tubuhUlang.rig ? 0.5 : 0.7;
        if (met) ctx.globalAlpha *= p < LEPAS ? 0.4 : 0.7;
        const a0 = ctx.globalAlpha; // dua frame berurutan di-crossfade → api mengalir halus
        ctx.globalAlpha = a0 * (1 - kfr); ctx.drawImage(A, Math.min(n - 1, k) * fw, 0, fw, fh, cx - lebar / 2, cy - tinggi * 0.56, lebar, tinggi);
        if (k < n - 1) { ctx.globalAlpha = a0 * kfr; ctx.drawImage(A, (k + 1) * fw, 0, fw, fh, cx - lebar / 2, cy - tinggi * 0.56, lebar, tinggi); }
        ctx.restore();
        // tubuh digambar ulang di atas api agar gerakan menyerang tetap terbaca
        if (tubuhUlang && tubuhUlang.rig) { /* rig: api cukup diredupkan, tidak digambar ulang (hemat CPU di HP) */ } else if (tubuhUlang && aset.lari && aset.lari.complete) { const q = tubuhUlang; ctx.save(); ctx.setTransform(q.m); ctx.globalAlpha = k >= 8 ? 0.85 : 0.6; ctx.drawImage(aset.lari, q.i * q.fw, 0, q.fw, q.fh, q.x, q.y, q.w, q.h); ctx.restore(); }
        return;
      }
      const dada = { x: g.x, y: g.kaki - g.tinggi * 0.55 };
      const r = acakJurus((st && st.jurusKe) || 1);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (p < LEPAS) {
        const k = p / LEPAS;
        // inti api di dada membesar
        const ri = g.tinggi * (0.06 + 0.16 * k);
        const gi = ctx.createRadialGradient(dada.x, dada.y, 0, dada.x, dada.y, ri * 2.2);
        gi.addColorStop(0, 'rgba(255,255,220,.95)'); gi.addColorStop(0.35, 'rgba(255,170,40,.75)'); gi.addColorStop(1, 'rgba(255,60,20,0)');
        ctx.fillStyle = gi; ctx.beginPath(); ctx.arc(dada.x, dada.y, ri * 2.2, 0, Math.PI * 2); ctx.fill();
        // 14 bola api berputar spiral menuju inti
        for (let i = 0; i < 14; i++) {
          const fase = (k * 1.25 + i / 14) % 1, rad = g.tinggi * (1.05 - 0.95 * fase);
          const sud = i * 2.4 + k * 9 + fase * 4;
          const x = dada.x + Math.cos(sud) * rad, y = dada.y + Math.sin(sud) * rad * 0.55;
          const uk = 6 + 16 * fase;
          ctx.globalAlpha = 0.35 + 0.65 * fase;
          ctx.drawImage(bola, x - uk / 2, y - uk / 2, uk, uk);
        }
      } else {
        const k = (p - LEPAS) / (1 - LEPAS), e = 1 - Math.pow(1 - k, 3);
        // kilatan ledakan
        if (k < 0.45) {
          const rf = g.tinggi * (0.3 + 1.4 * (k / 0.45));
          const gf = ctx.createRadialGradient(dada.x, dada.y, 0, dada.x, dada.y, rf);
          gf.addColorStop(0, `rgba(255,255,235,${0.95 * (1 - k / 0.45)})`); gf.addColorStop(0.5, `rgba(255,150,40,${0.6 * (1 - k / 0.45)})`); gf.addColorStop(1, 'rgba(255,60,20,0)');
          ctx.globalAlpha = 1; ctx.fillStyle = gf; ctx.beginPath(); ctx.arc(dada.x, dada.y, rf, 0, Math.PI * 2); ctx.fill();
        }
        // dua gelombang kejut elips di tanah
        [0, 0.18].forEach((tunda) => {
          const kk = Math.max(0, (k - tunda) / (1 - tunda));
          if (kk <= 0) return;
          const rx = g.tinggi * (0.25 + 2.4 * (1 - Math.pow(1 - kk, 2)));
          ctx.globalAlpha = 0.85 * (1 - kk);
          ctx.strokeStyle = 'rgba(255,170,60,1)'; ctx.lineWidth = 10 * (1 - kk) + 2;
          ctx.beginPath(); ctx.ellipse(g.x, g.kaki, rx, rx * 0.2, 0, 0, Math.PI * 2); ctx.stroke();
        });
        // sabetan api melengkung ke kiri & kanan (bulan sabit tebal → tipis)
        [-1, 1].forEach((arah) => {
          const pjg = Math.PI * 0.75 * e, R = g.tinggi * (0.45 + 1.1 * e);
          const awal = arah < 0 ? Math.PI * 1.05 : -Math.PI * 0.05;
          for (let lap = 0; lap < 3; lap++) {
            ctx.globalAlpha = (1 - k * 0.85) * (0.9 - lap * 0.22);
            ctx.strokeStyle = lap === 0 ? '#FFF2B0' : lap === 1 ? '#FFB43C' : '#FF5A1E';
            ctx.lineWidth = (30 - lap * 8) * (1 - k * 0.6);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.ellipse(dada.x, dada.y + g.tinggi * 0.15, R * (1 + lap * 0.06), R * 0.42, 0, arah < 0 ? awal : awal - pjg, arah < 0 ? awal + pjg : awal, false);
            ctx.stroke();
          }
        });
        // percikan bara beterbangan dengan gravitasi
        for (let i = 0; i < 26; i++) {
          const sud = r() * Math.PI * 2, v = g.tinggi * (0.6 + r() * 1.6);
          const x = dada.x + Math.cos(sud) * v * e, y = dada.y + Math.sin(sud) * v * e * 0.6 + g.tinggi * 0.9 * k * k;
          const uk = (4 + r() * 8) * (1 - k);
          ctx.globalAlpha = 1 - k;
          ctx.drawImage(bola, x - uk / 2, y - uk / 2, uk, uk);
        }
      }
      ctx.restore();
    }
    // Lingkaran rune api di titik trisula tertancap (Hujan Meteor).
    function gambarRune([px, py], g, u) {
      const k = u < 0.07 ? u / 0.07 : u < 0.86 ? 1 : Math.max(0, 1 - (u - 0.86) / 0.14), r = g.tinggi * (0.3 + 0.2 * Math.min(1, u / 0.2));
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(px, py); ctx.scale(1, 0.28);
      ctx.globalAlpha = 0.85 * k; ctx.strokeStyle = 'rgb(255,120,40)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, 6.283); ctx.stroke();
      const tt = performance.now();
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + tt / 900; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72); ctx.lineTo(Math.cos(a + 2.1) * r * 0.72, Math.sin(a + 2.1) * r * 0.72); ctx.stroke(); }
      ctx.restore();
    }
    // Hujan meteor + kubah perisai di atas karaktermu (bila kamu menekan PERISAI untuk jurus ini).
    function gambarHujanMeteor(p, t) {
      if (!hujan || !aktif || aktif.jenis !== 'meteor') return;
      const RIG = window.YCSRajaRig, u = p < LEPAS ? -1 : (p - LEPAS) / (1 - LEPAS);
      // Meteor mulai turun sedikit sebelum detik jurus (u dipetakan agar hantaman pertama ≈ detik jurus)
      const uu = (p - LEPAS * 0.75) / (1 - LEPAS * 0.75);
      if (p >= LEPAS * 0.5) { const lg = Math.min(1, (p - LEPAS * 0.5) / (LEPAS * 0.5)) * (p > 0.92 ? (1 - p) / 0.08 : 1); ctx.fillStyle = `rgba(60,8,12,${0.32 * lg})`; ctx.fillRect(0, 0, W, H); }
      hujan.getar = uu > 0 ? RIG.gambarHujan(ctx, hujan.daftar, uu, Math.min(W, H) * 0.045, H, {}) : 0;
      const w = fest && fest.saya;
      if (perisaiKe === aktif.ke && w && w.layar && !w.mati) RIG.gambarPerisai(ctx, w.layar.x, w.layar.kaki, w.layar.h * 0.85, t, p > 0.95 ? (1 - p) / 0.05 : 1, hujan.getar);
      void u;
    }
    // Aura jurus: lingkaran api berdenyut di belakang monster saat bersiap menyerang / menang.
    function gambarAura(g, t) {
      const r = g.tinggi * (0.55 + 0.08 * Math.sin(t / 70));
      const cy = g.kaki - g.tinggi * 0.5;
      const gr = ctx.createRadialGradient(g.x, cy, r * 0.2, g.x, cy, r);
      gr.addColorStop(0, 'rgba(255,90,40,.55)'); gr.addColorStop(0.6, 'rgba(255,40,40,.25)'); gr.addColorStop(1, 'rgba(255,40,40,0)');
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(g.x, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    // Pancaran jurus: garis cahaya cepat dari monster ke samping melewati korban.
    function gambarPancaran(t) {
      for (let i = sinarJurus.length - 1; i >= 0; i--) {
        const b = sinarJurus[i], p = (t - b.t0) / 420;
        if (p >= 1) { sinarJurus.splice(i, 1); continue; }
        if (p < 0) continue;
        const k = Math.min(1, p * 2.4), x = b.x0 + (b.x1 - b.x0) * k, y = b.y0 + (b.y1 - b.y0) * k;
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - Math.max(0, p - 0.45) / 0.55; ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(255,120,40,.55)'; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(b.x0, b.y0); ctx.lineTo(x, y); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,245,200,.95)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(b.x0, b.y0); ctx.lineTo(x, y); ctx.stroke();
        if (b.kena && k > 0.6) { ctx.fillStyle = 'rgba(255,200,120,.8)'; ctx.beginPath(); ctx.arc(b.kena.x, b.kena.y, 10 + p * 18, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      }
    }
    // Jumlah warga tumbang mengikuti nyawa dari server: kurang → tumbangkan (dengan pancaran), lebih → bangkitkan.
    function sinkronTumbang(nyawa, animasi) {
      if (!fest || !fest.tampil || !fest.tumbang) return;
      const semua = fest.tampil;
      if (!semua.length) return;
      const perlu = Math.round(semua.length * (1 - Math.max(0, Math.min(100, nyawa)) / 100));
      const milikku = fest.saya;
      const mati = semua.filter((w) => w.mati && w !== milikku);
      if (mati.length > perlu) { mati.slice(0, mati.length - perlu).forEach((w) => { w.mati = 0; if (w.layar) teks.push({ s: 'Selamat!', x: w.layar.x, y: w.layar.y, t0: performance.now(), warna: '#7CFFB2' }); }); return; }
      const g = geometri(), ox = g.x, oy = g.kaki - g.tinggi * 0.55;
      const hidup = semua.filter((w) => !w.mati && w.layar && w !== milikku).sort((a, b) => Math.abs(a.layar.kaki - g.kaki) - Math.abs(b.layar.kaki - g.kaki) + (Math.random() - 0.5) * 60);
      const korban = hidup.slice(0, perlu - mati.length);
      const t0 = performance.now();
      korban.forEach((w, i) => {
        if (animasi && !gerakMinim && i < 10) {
          const tx = w.layar.x, ty = w.layar.y + w.layar.h * 0.5, ke = tx < ox ? -1 : 1;
          const ujungX = ke < 0 ? -40 : W + 40, ujungY = oy + (ty - oy) * ((ujungX - ox) / ((tx - ox) || 1));
          sinarJurus.push({ t0: t0 + i * 60, x0: ox, y0: oy, x1: ujungX, y1: ujungY, kena: { x: tx, y: ty } });
          setTimeout(() => fest.tumbang(w, ke), 120 + i * 60);
        } else if (animasi) fest.tumbang(w, w.layar.x < ox ? -1 : 1);
        else { fest.tumbang(w, w.layar.x < ox ? -1 : 1); w.mati = performance.now() - 5000; }
      });
      mulaiGambar();
    }
    // Saat waktu jurus tiba (jam server): tembakkan jurus sesuai perkiraan damage; server mengoreksi saat status masuk.
    // Pola jurus sama dengan server (server/monster.cjs jenisJurus).
    const polaJurus = (k) => (k > 0 && k % 3 === 0 ? 'meteor' : ['tusuk', 'tebas', 'hentak'][(k - Math.floor(k / 3) - 1) % 3]);
    function cekJurus() {
      if (!st || st.fase !== 'tanding' || !st.jurus || !st.jurusBerikut) return;
      // Status server belum datang setelah jurus lewat (jaringan lambat / server ramai): majukan jadwal secara lokal
      // supaya peringatan & tombol HINDAR/PERISAI jurus berikutnya tetap muncul tepat waktu. Server tetap penentu hasil.
      if (st.jurusMs && now() - st.jurusBerikut > 1500 && (!st.selesai || st.jurusBerikut + st.jurusMs < Date.parse(st.selesai))) {
        st.jurusKe = (st.jurusKe || 0) + 1; st.jurusBerikut += st.jurusMs; st.jurusJenis = polaJurus(st.jurusKe + 1); st.jurusTarget = []; terapkanSasaran();
      }
      const awas = $('.mon__awas'), sisa = sisaJurus(), jenis = jenisBerikut(), met = jenis === 'meteor';
      const jendela = Math.min(st.hindarMs || 2500, 2500);
      awas.hidden = !(sisa < (met ? jendela : AWAL_JURUS) && sisa > -300);
      const tombol = $('.mon__hindar'), ke = (st.jurusKe || 0) + 1;
      const bisaHindar = !karakterMati && !!token && sisa < jendela && sisa > -200;
      tombol.hidden = !bisaHindar;
      tombol.classList.toggle('is-perisai', met);
      if (bisaHindar) {
        const sudah = hindarKe === ke, isi = sudah ? (met ? 'PERISAI ✓' : 'AMAN ✓') : met ? 'PERISAI!' : 'HINDAR!';
        tombol.disabled = sudah;
        if (tombol.dataset.isi !== isi) { tombol.dataset.isi = isi; tombol.innerHTML = (sudah ? '' : `<svg aria-hidden="true"><use href="#${met ? 'i-shield' : 'i-run'}"/></svg>`) + isi; }
      }
      if (!awas.hidden) awas.textContent = met ? (karakterMati ? 'Raja Batu menancapkan trisula — HUJAN METEOR!' : hindarKe === ke ? 'Perisai terpasang! Bertahan dari hujan meteor…' : 'HUJAN METEOR! Semua warga terancam — tekan PERISAI (1×)!')
        : aku_sasaran && !karakterMati ? 'KAMU jadi sasaran! Tekan HINDAR!' : (window.YCSRajaRig ? window.YCSRajaRig.JURUS[jenis].awas : 'Awas! ' + st.nama + ' bersiap mengeluarkan jurus!');
      if (sisa <= 0 && jurusDitembak < ke) {
        jurusDitembak = ke;
        if (!met) tembakSasaran(); // pancaran ke warga sasaran; kena/meleset & sisa nyawa dikonfirmasi server
        if (navigator.vibrate && !gerakMinim) try { navigator.vibrate([30, 40, 30]); } catch (e) {}
        poll(600); setTimeout(() => poll(0), 1600);
      }
    }
    // Pancaran jurus ke warga sasaran yang masih berdiri (maks 10 terlihat).
    function tembakSasaran() {
      const g = geometri(), ox = g.x, oy = g.kaki - g.tinggi * 0.55, t0 = performance.now();
      sasaranWarga.filter((w) => w && !w.mati && w.layar).slice(0, 10).forEach((w, i) => {
        const tx = w.layar.x, ty = w.layar.y + w.layar.h * 0.5;
        sinarJurus.push({ t0: t0 + i * 50, x0: ox, y0: oy, x1: tx + (tx - ox) * 0.15, y1: ty + (ty - oy) * 0.15, kena: { x: tx, y: ty } });
      });
      mulaiGambar();
    }
    // Hasil jurus dari server: tiap warga yang kena → −1 nyawa (hati), tumbang di 0.
    function terapkanKena(info) {
      if (!info || !info.kena || !fest || !fest.cariNK) return;
      const g = geometri(), hpMaks = st.hpMaks || 5;
      info.kena.forEach(([n, k, hp, mati]) => {
        const w = fest.cariNK(n, k) || (fest.pastikan && n ? fest.pastikan({ n, k, p: '', m: 0 }) : null);
        if (!w) return;
        fest.kena(w, hp, hpMaks);
        if (w === fest.saya) { hatiBerkurang(hp, hpMaks, info.jenis === 'meteor'); hpSaya = hp; if (mati) setMati(true); else tampilAjak(info.jenis === 'meteor' ? `Karaktermu kena meteor! Nyawa tinggal ${hp} dari ${hpMaks}. Pasang PERISAI saat hujan meteor.` : `Karaktermu kena! Nyawa tinggal ${hp} dari ${hpMaks}. Tekan HINDAR saat jadi sasaran.`, 2600); }
        else if (mati && !w.mati) fest.tumbang(w, w.layar && w.layar.x < g.x ? -1 : 1);
      });
    }
    // HUD ditulis hanya bila nilainya berubah: menulis DOM tiap frame memicu hitung ulang gaya & layout.
    const hudLama = {};
    const tulisJika = (k, nilai, fn) => { if (hudLama[k] !== nilai) { hudLama[k] = nilai; fn(nilai); } };
    const elNyawa = $('.mon__nyawa'), elNbar = $('.mon__nbar'), elNbarI = $('.mon__nbar i'), elNpersen = $('.mon__npersen');
    const elBar = $('.mon__bar'), elBarI = $('.mon__bar i'), elAngka = $('.mon__angka');
    function tulisNyawa() {
      const sembunyi = !st || !st.jurus || st.fase === 'tunggu';
      tulisJika('nh', sembunyi, (v) => { elNyawa.hidden = v; });
      if (sembunyi) return;
      const n = Math.max(0, Math.min(100, st.nyawa ?? 100));
      tulisJika('nt', n, (v) => { elNbarI.style.transform = `scaleX(${v / 100})`; elNbar.setAttribute('aria-valuenow', String(Math.round(v))); elNyawa.classList.toggle('is-kritis', v < 30); });
      tulisJika('np', st.totalWarga ? `${nf.format(Math.round((st.totalWarga || 0) * n / 100))}/${nf.format(st.totalWarga)}` : Math.round(n) + '%', (v) => { elNpersen.textContent = v; });
    }

    function gambarSinar(g, p) {
      // Urutan kemenangan (p = 0..1 selama 4,4 dtk): layar meredup → tiang cahaya turun dari langit & menyempit
      // di monster → cahaya memudar → monster runtuh/mengecil terlihat jelas → pesan "Monster Terkalahkan!".
      const redup = Math.min(1, p / 0.08) * (p > 0.9 ? Math.max(0, (1 - p) / 0.1) : 1);
      ctx.fillStyle = `rgba(10,15,45,${0.45 * redup})`;
      ctx.fillRect(0, 0, W, H);
      if (p < 0.08 || p > 0.55) return;
      const q = (p - 0.08) / 0.47;
      const kuat = q > 0.75 ? Math.max(0, (1 - q) / 0.25) : 1;
      const turun = Math.min(1, q / 0.3);
      const lebar = g.tinggi * (0.85 - 0.45 * Math.min(1, q / 0.7)) * (1 + Math.sin(q * 40) * 0.05);
      const bawah = g.kaki * turun;
      const gr = ctx.createLinearGradient(g.x - lebar, 0, g.x + lebar, 0);
      gr.addColorStop(0, 'rgba(255,240,170,0)'); gr.addColorStop(0.35, 'rgba(255,236,150,.5)'); gr.addColorStop(0.5, 'rgba(255,255,245,.95)');
      gr.addColorStop(0.65, 'rgba(255,236,150,.5)'); gr.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.save();
      ctx.globalAlpha = kuat;
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = gr;
      ctx.fillRect(g.x - lebar, 0, lebar * 2, bawah);
      if (turun >= 1) { // pancaran di titik tumbukan + percikan cahaya
        const pusat = g.kaki - g.tinggi * 0.45;
        const rr = g.tinggi * (0.35 + 0.45 * Math.min(1, (q - 0.3) / 0.4));
        const rg = ctx.createRadialGradient(g.x, pusat, 0, g.x, pusat, rr);
        rg.addColorStop(0, 'rgba(255,255,230,.85)'); rg.addColorStop(1, 'rgba(255,220,120,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(g.x, pusat, rr, 0, Math.PI * 2); ctx.fill();
        for (let k = 0; k < 12; k++) {
          const a = k / 12 * Math.PI * 2 + q * 2, d = rr * (0.6 + 0.6 * ((q * 3 + k * 0.37) % 1));
          ctx.drawImage(bola, g.x + Math.cos(a) * d - 8, pusat + Math.sin(a) * d - 8, 16, 16);
        }
      }
      ctx.restore();
    }

    /* ---------- Pertanda: retakan tanah 1 jam sebelum Raja Batu muncul, lalu Raja Batu melompat jatuh dari atas ---------- */
    let retakCache = null, masuk = 0, mendarat = 0;
    function polaRetak(seed) {
      let a = 0; for (const c of String(seed)) a = (a * 31 + c.charCodeAt(0)) >>> 0; a = a || 7;
      const r = () => ((a = (a * 1103515245 + 12345) >>> 0) / 4294967296);
      const cabang = [];
      const tumbuh = (x, y, sud, pjg, tebal, lapis) => {
        const titik = [[x, y]]; let s = sud;
        const n = 6 + Math.floor(r() * 5);
        for (let i = 0; i < n; i++) { s += (r() - 0.5) * 0.9; x += Math.cos(s) * pjg / n; y += Math.sin(s) * pjg / n; titik.push([x, y]); if (lapis < 2 && r() < 0.28) tumbuh(x, y, s + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), pjg * (0.35 + r() * 0.3), tebal * 0.6, lapis + 1); }
        cabang.push({titik, tebal, lapis, mulai: lapis * 0.18 + r() * 0.1});
      };
      const N = 9;
      for (let i = 0; i < N; i++) tumbuh(0, 0, (i / N) * Math.PI * 2 + r() * 0.5, 0.75 + r() * 0.55, 1, 0);
      return cabang;
    }
    // k 0..1 = seberapa jauh retakan menjalar (0 = baru mulai, 1 = sesaat sebelum muncul). Koordinat retakan: satuan relatif → px lantai.
    function gambarRetak(t, k, kuat = 1, c = ctx) {
      if (!st || k <= 0) return;
      if (!retakCache || retakCache.id !== st.id) retakCache = {id: st.id, cabang: polaRetak(st.id || 'ycs')};
      const l = fest && fest.lantai ? fest.lantai() : {y0: H * 0.4, y1: H * 0.97};
      const cx = W * 0.5, cy = l.y0 + (l.y1 - l.y0) * 0.6, R = Math.min(W * 0.62, (l.y1 - l.y0) * 1.35);
      const denyut = 0.65 + 0.35 * Math.sin(t / (380 - 220 * k));
      c.save();
      c.translate(cx, cy); c.scale(1, 0.42);
      // tanah menghitam di pusat
      const gd = c.createRadialGradient(0, 0, 0, 0, 0, R * (0.25 + 0.5 * k));
      gd.addColorStop(0, `rgba(25,10,6,${0.55 * k * kuat})`); gd.addColorStop(1, 'rgba(25,10,6,0)');
      c.fillStyle = gd; c.beginPath(); c.arc(0, 0, R * (0.25 + 0.5 * k), 0, 6.283); c.fill();
      const jalur = (cb, u) => {
        const n = cb.titik.length - 1, m = Math.max(0, Math.min(1, u)) * n, j = Math.floor(m);
        c.beginPath(); c.moveTo(cb.titik[0][0] * R, cb.titik[0][1] * R);
        for (let i = 1; i <= j; i++) c.lineTo(cb.titik[i][0] * R, cb.titik[i][1] * R);
        if (j < n) { const f = m - j, a = cb.titik[j], b = cb.titik[j + 1]; c.lineTo((a[0] + (b[0] - a[0]) * f) * R, (a[1] + (b[1] - a[1]) * f) * R); }
      };
      c.lineCap = 'round'; c.lineJoin = 'round';
      for (const cb of retakCache.cabang) {
        const u = (k - cb.mulai) / (1 - cb.mulai); if (u <= 0) continue;
        jalur(cb, u); c.strokeStyle = `rgba(20,8,4,${0.9 * kuat})`; c.lineWidth = (3 + 10 * cb.tebal) * (0.55 + 0.45 * k); c.stroke();
      }
      c.globalCompositeOperation = 'lighter';
      for (const cb of retakCache.cabang) {
        const u = (k - cb.mulai) / (1 - cb.mulai); if (u <= 0) continue;
        jalur(cb, u);
        c.strokeStyle = `rgba(255,${90 + 70 * denyut},30,${(0.25 + 0.65 * k) * denyut * kuat})`; c.lineWidth = (1.5 + 4.5 * cb.tebal) * (0.55 + 0.45 * k); c.stroke();
      }
      // pusat bercahaya magma
      const gm = c.createRadialGradient(0, 0, 0, 0, 0, R * 0.22 * (0.4 + k));
      gm.addColorStop(0, `rgba(255,170,60,${0.7 * k * denyut * kuat})`); gm.addColorStop(1, 'rgba(255,60,20,0)');
      c.fillStyle = gm; c.beginPath(); c.arc(0, 0, R * 0.22 * (0.4 + k), 0, 6.283); c.fill();
      c.restore();
      // asap & bara naik dari retakan saat sudah dekat
      if (k > 0.55 && !gerakMinim) {
        c.save(); c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 10; i++) {
          const f = ((t / (1800 + i * 90)) + i * 0.37) % 1, x = cx + Math.sin(i * 7.3) * R * 0.5 * (0.3 + 0.7 * ((i * 0.13) % 1)), y = cy - f * H * 0.25;
          c.globalAlpha = (1 - f) * (k - 0.55) * 1.6 * kuat; c.fillStyle = 'rgb(255,140,50)'; c.beginPath(); c.arc(x, y, 1.5 + 2 * (1 - f), 0, 6.283); c.fill();
        }
        c.restore();
      }
    }
    // Retakan digambar di lapisan LANTAI kanvas festival (di bawah warga, tidak menimpa orang); warga ikut khawatir.
    function retakSekarang(t) {
      if (!st) return null;
      if (st.fase === 'tunggu' && st.mulai) { const sisa = Date.parse(st.mulai) - now(); if (sisa < 3600000) return {k: Math.max(0, Math.min(1, 1 - sisa / 3600000)), kuat: 1}; }
      if (masuk) return {k: 1, kuat: 1};
      if (mendarat && performance.now() - mendarat < 3200) return {k: 1, kuat: Math.max(0, 1 - (performance.now() - mendarat) / 3200)};
      return null;
    }
    if (fest && fest.setLantaiHook) fest.setLantaiHook((c, t) => {
      const r = retakSekarang(t);
      if (fest.setCemas) fest.setCemas(r && st && st.fase === 'tunggu' ? 0.25 + 0.75 * r.k : 0);
      if (r && !el.hidden) gambarRetak(t, r.k, r.kuat, c);
    });
    // Raja Batu jatuh dari langit: 0–0,9 dtk melayang turun (makin cepat), mendarat → hentakan, getar, debu, kilat.
    const MASUK_MS = 1000;
    function offsetMasuk(t) {
      if (!masuk) return null;
      const p = (t - masuk) / MASUK_MS;
      if (p < 0) return {dy: -H * 1.3, sx: 1, sy: 1};
      if (p < 1) return {dy: -(1 - p * p) * H * 1.15, sx: 1 - 0.08 * p, sy: 1 + 0.12 * p};
      if (!mendarat) { mendarat = t; if (SU()) { SU().ledakan(0, 1.5, 0); SU().benturan('hentak', 0); } if (navigator.vibrate && !gerakMinim) try { navigator.vibrate([60, 30, 90]); } catch (e) {} }
      const q = (t - mendarat) / 600;
      if (q >= 1) { if (t - mendarat > 2600) masuk = 0; return null; }
      const pegas = Math.sin(q * Math.PI * 2.5) * Math.exp(-q * 4);
      return {dy: 0, sx: 1 + 0.18 * pegas, sy: 1 - 0.22 * pegas};
    }
    function gambarDebuMendarat(t, g) {
      if (!mendarat) return;
      const q = (t - mendarat) / 1100; if (q >= 1) return;
      ctx.save();
      ctx.globalAlpha = 0.6 * (1 - q); ctx.strokeStyle = 'rgb(255,200,140)'; ctx.lineWidth = 6 * (1 - q) + 1;
      ctx.beginPath(); ctx.ellipse(g.x, g.kaki, g.tinggi * (0.4 + 2.2 * q), g.tinggi * (0.1 + 0.55 * q), 0, 0, 6.283); ctx.stroke();
      for (let i = 0; i < 14; i++) { const a = Math.PI + (i / 13) * Math.PI, d = g.tinggi * (0.3 + 1.4 * q); ctx.globalAlpha = 0.35 * (1 - q); ctx.fillStyle = 'rgb(200,175,140)'; ctx.beginPath(); ctx.arc(g.x + Math.cos(a) * d, g.kaki + Math.sin(a) * d * 0.35 - g.tinggi * 0.15 * q, g.tinggi * 0.08 * (1 + q), 0, 6.283); ctx.fill(); }
      if (q < 0.25) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (1 - q / 0.25) * 0.5; ctx.fillStyle = 'rgb(255,230,190)'; ctx.fillRect(0, 0, W, H); }
      ctx.restore();
    }

    function gambar(t) {
      raf = 0;
      if (!st || el.hidden || !W) return;
      if (RES && tLalu && st.fase === 'tanding') RES.catat(t - tLalu, t);
      const dt = tLalu ? Math.min(0.1, (t - tLalu) / 1000) : 0;
      tLalu = t;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      let getar = Math.max(getarLayar(), gerakMinim ? 0 : potGetar * 9);
      if (mendarat && t - mendarat < 500 && !gerakMinim) getar = Math.max(getar, 14 * (1 - (t - mendarat) / 500));
      if (getar) ctx.translate((Math.random() - 0.5) * getar, (Math.random() - 0.5) * getar);

      gerakMonster(dt);
      cekJurus();
      const g = geometri();
      const kedip = Math.max(0, 1 - (t - pukul) / 160);
      let mati = null;
      if (akhir && akhir.jenis === 'menang') mati = Math.max(0, Math.min(1, (t - akhir.t0 - 2000) / 2000));
      const tampil = st.fase === 'tanding' || akhir;
      if (tampil && !(akhir && akhir.jenis === 'kabur' && (jalan.x < -0.3 || jalan.x > 1.3))) {
        if (akhir && akhir.jenis === 'monster') { ctx.fillStyle = `rgba(120,0,10,${0.35 * Math.min(1, (t - akhir.t0) / 800)})`; ctx.fillRect(0, 0, W, H); }
        const ps = mati == null ? progresSerang() : null;
        suaraJurus(ps);
        if (SU() && st.fase === 'tanding') { const sisa = sisaJurus(); SU().intensitas(Math.max(Math.min(1, tampilTenaga / Math.max(1, target())), sisa < 3000 ? 0.7 : 0.2)); }
        if (ps != null && ps < LEPAS && st.wujud === 'lucu') gambarAura(g, t);
        const om = offsetMasuk(t);
        if (om) { ctx.save(); ctx.translate(g.x, g.kaki + om.dy); ctx.scale(om.sx, om.sy); ctx.translate(-g.x, -g.kaki); }
        (st.wujud === 'lucu' ? gambarMonsterLucu : gambarRajaBatu)(g, t, kedip, mati);
        if (om) ctx.restore();
        gambarDebuMendarat(t, g);
        potGetar = 0;
        for (let i = efekPot.length - 1; i >= 0; i--) { const rr = POT.gambar(ctx, efekPot[i], t, { x: g.x, kaki: g.kaki, tinggi: g.tinggi }, W, H, gerakMinim); if (rr.selesai) efekPot.splice(i, 1); else potGetar = Math.max(potGetar, rr.getar); }
        if (ps != null && !gerakMinim) { gambarJurusEfek(g, ps); gambarHujanMeteor(ps, t); }
        else if (perisaiKe && perisaiKe === (st.jurusKe || 0) + 1 && fest && fest.saya && fest.saya.layar && !fest.saya.mati && window.YCSRajaRig) window.YCSRajaRig.gambarPerisai(ctx, fest.saya.layar.x, fest.saya.layar.kaki, fest.saya.layar.h * 0.85, t, 1, 0);
        aturZona(akhir && akhir.selesai && akhir.jenis !== 'monster' ? null : g);
      } else aturZona(null);
      gambarPancaran(t);
      // partikel tenaga: langit → warga → bar
      const bar = partikel.length ? titikBar() : null;
      for (let i = partikel.length - 1; i >= 0; i--) {
        const p = partikel[i], u = t - p.t0;
        let x, y, s;
        if (u < p.d1) { const k = mudah(u / p.d1); x = p.x0 + (p.x1 - p.x0) * k; y = p.y0 + (p.y1 - p.y0) * k; s = 14 + 10 * k; }
        else if (u < p.d1 + p.d2) {
          if (p.diri && !p.meletus) { p.meletus = true; ledakTap(p.x1, p.y1, 1); }
          const k = (u - p.d1) / p.d2, kk = k * k;
          const tx = p.keMonster ? g.x : bar.x, ty = p.keMonster ? g.kaki - g.tinggi * 0.5 : bar.y;
          const cx = (p.x1 + tx) / 2, cy = Math.min(p.y1, ty) - H * 0.18; // lengkung ke atas
          x = (1 - k) * (1 - k) * p.x1 + 2 * (1 - k) * k * cx + kk * tx;
          y = (1 - k) * (1 - k) * p.y1 + 2 * (1 - k) * k * cy + kk * ty;
          s = 22 - 10 * k;
        } else { partikel.splice(i, 1); pukul = t; continue; }
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(bola, x - s / 2, y - s / 2, s, s);
        ctx.globalCompositeOperation = 'source-over';
      }
      gambarLetusan(t);
      // angka +N (membal sedikit saat muncul; ukuran ikut combo)
      ctx.textAlign = 'center';
      for (let i = teks.length - 1; i >= 0; i--) {
        const a = teks[i], u = Math.max(0, (t - a.t0) / 800);
        if (u >= 1) { teks.splice(i, 1); continue; }
        const bal = u < 0.15 ? 1 + 0.35 * Math.sin(u / 0.15 * Math.PI) : 1, uk = Math.round(15 * (a.besar || 1) * bal);
        ctx.font = `800 ${uk}px Poppins, system-ui, sans-serif`;
        ctx.globalAlpha = 1 - u * u;
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(91,10,22,.75)'; ctx.fillStyle = a.warna || '#FFE066';
        ctx.strokeText(a.s, a.x, a.y - u * 30); ctx.fillText(a.s, a.x, a.y - u * 30);
        ctx.globalAlpha = 1;
      }
      gambarCombo(t);
      if (akhir) {
        const lama = akhir.jenis === 'menang' ? 4400 : akhir.jenis === 'monster' ? 2800 : 2400;
        const p = Math.min(1, (t - akhir.t0) / lama);
        if (akhir.jenis === 'menang') { gambarSinar(g, p); if (p > 0.62 && !akhir.konfeti) { akhir.konfeti = true; tebarKonfeti(); } }
        if (p >= 1 && !akhir.selesai) { akhir.selesai = true; tampilPesan(); }
      }
      gambarKonfeti(t, dt);
      // bar dianimasikan halus menuju nilai server + tap sendiri yang belum terkirim
      const tujuan = st.fase === 'menang' ? target() : Math.min(target(), (st.tenaga || 0) + pending() * poin());
      tampilTenaga = gerakMinim ? tujuan : tampilTenaga + (tujuan - tampilTenaga) * Math.min(1, dt * 6);
      tulisBar();
      tulisNyawa();
      const hidup = partikel.length || teks.length || letusan.length || efekPot.length || (comboTampil && t - comboTampil.t0 < 900) || sinarJurus.length || konfeti.length || (akhir && !akhir.selesai) || (st.fase === 'tanding' && !gerakMinim) || (tumbuh.t0 && t - tumbuh.t0 < 900) || masuk;
      // Efek yang dipicu selama frame ini (tembak, letusan, …) bisa sudah menjadwalkan frame berikutnya lewat mulaiGambar():
      // jangan menjadwalkan lagi. Dulu tiap kejadian itu menambah satu rantai rAF baru, sehingga panggung digambar
      // 2×, 3×, … per frame dan makin berat selama pertempuran (makin sering tap, makin patah-patah).
      if (hidup && panggungTerlihat && !document.hidden) { if (!raf) raf = requestAnimationFrame(gambar); }
      else if (!raf) tLalu = 0;
    }
    function tebarKonfeti() {
      if (gerakMinim) return;
      const warna = ['#FFC93C', '#FF8A3D', '#2BA84A', '#00A6ED', '#D7263D', '#FFFFFF'];
      for (let i = 0; i < 90; i++) konfeti.push({ x: Math.random() * W, y: -20 - Math.random() * H * 0.4, vx: (Math.random() - 0.5) * 60, vy: 90 + Math.random() * 120, r: Math.random() * 6, vr: (Math.random() - 0.5) * 8, w: 5 + Math.random() * 6, c: warna[i % warna.length] });
    }
    function gambarKonfeti(t, dt) {
      for (let i = konfeti.length - 1; i >= 0; i--) {
        const k = konfeti[i];
        k.x += k.vx * dt; k.y += k.vy * dt; k.r += k.vr * dt;
        if (k.y > H + 20) { konfeti.splice(i, 1); continue; }
        ctx.save(); ctx.translate(k.x, k.y); ctx.rotate(k.r); ctx.fillStyle = k.c; ctx.fillRect(-k.w / 2, -k.w / 4, k.w, k.w / 2); ctx.restore();
      }
    }
    const mulaiGambar = () => { if (!raf && st && !el.hidden) raf = requestAnimationFrame(gambar); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { mulaiGambar(); poll(0); } });

    // Zona monster dikirim ke festival agar warga menyingkir dan tidak menimpa monster.
    let zonaLama = '';
    function aturZona(g) {
      if (!fest || !fest.setZona) return;
      const z = g ? { x: Math.round(g.x), atas: Math.round(g.kaki - g.tinggi), kaki: Math.round(g.kaki), lebar: Math.round(g.tinggi * (st.wujud === 'lucu' ? 1.05 : 0.8)) } : null;
      const k = JSON.stringify(z);
      if (k !== zonaLama) { zonaLama = k; fest.setZona(z); }
    }
    function tulisBar() {
      const tg = target();
      const persen = Math.max(0, Math.min(100, tampilTenaga / Math.max(1, tg) * 100));
      tulisJika('bt', Math.round(persen * 10) / 1000, (v) => { elBarI.style.transform = `scaleX(${v})`; }); // 0,1% sudah halus
      tulisJika('ba', Math.round(persen), (v) => { elBar.setAttribute('aria-valuenow', String(v)); });
      tulisJika('bn', `${nf.format(Math.round(tampilTenaga))} / ${nf.format(tg)} tenaga`, (v) => { elAngka.textContent = v; });
    }

    /* ---------- Tampilan per fase ---------- */
    function aturBanner() {
      if (infoUjiSalah && Date.now() < infoUjiSalah) return; // pesan "link uji tidak berlaku" sedang tampil
      if (!st) { banner.hidden = true; return; }
      const nama = st.nama || 'Monster';
      let isi = '';
      if (st.fase === 'tanding') isi = `<span class="mon-banner__dot"></span><strong>${esc(nama)} muncul di plaza!</strong> Ayo lawan bersama`;
      else if (st.fase === 'tunggu' && Date.parse(st.mulai) - now() < 15 * 60000) isi = `<strong>${esc(nama)}</strong> muncul dalam <span class="mon-banner__jam">${jam(Date.parse(st.mulai) - now())}</span>`;
      banner.innerHTML = isi;
      banner.hidden = !isi || panggungTerlihat;
    }
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    let infoUjiSalah = 0;
    function terapkan(baru) {
      if (!baru || !baru.ok) return;
      // Status yang belum memuat jurus terakhir jangan menaikkan bar nyawa lagi (cegah kedip).
      if (prediksi && baru.fase === 'tanding' && (baru.jurusKe || 0) < prediksi.ke) baru.nyawa = Math.min(baru.nyawa ?? 100, prediksi.nyawa);
      else prediksi = null;
      if (uji && (baru.ujiSalah || (baru.uji && baru.fase === 'tidak_ada')) && !infoUjiSalah) {
        infoUjiSalah = Date.now() + 8000;
        banner.textContent = 'Link uji monster sudah tidak berlaku. Minta link baru ke admin.';
        banner.hidden = false;
        setTimeout(() => { banner.hidden = true; }, 8000);
      }
      const lama = st;
      st = baru;
      const adaEvent = ['tanding', 'menang', 'monster_menang', 'habis', 'tunggu'].includes(st.fase);
      if (st.id && st.id !== idLama) {
        // event baru: reset tampilan & buang antrean milik event lain
        idLama = st.id; levelLama = st.level || 1; akhir = null; tampilTenaga = st.tenaga || 0; tumbuh = { dari: 1, ke: 1, t0: 0 };
        selesaiTampil(); jurusDitembak = 0; jurusSinkron = 0; karakterMati = false; hindarKe = 0; perisaiKe = 0; aktif = null; hujan = null; hpSaya = null; hpAnim = null; Object.assign(jalan, { x: 0.5, y: 0.6, tx: 0.5, ty: 0.6, jeda: 0.8 }); pesan.hidden = true;
        if (antre.e !== st.id) { antre = { e: st.id, n: 0, kirim: null, seq: 0 }; simpan(KUNCI_ANTRE, antre); }
        muatAset(st.wujud);
      }
      if (['tanding', 'menang', 'monster_menang', 'habis'].includes(st.fase)) muatAset(st.wujud);
      // Raja Batu baru muncul (dari fase tunggu, atau halaman dibuka ≤6 dtk setelah mulai) → animasi jatuh dari atas
      if (st.fase === 'tanding' && !gerakMinim && st.mulai && ((lama && lama.id === st.id && lama.fase === 'tunggu') || (!lama && now() - Date.parse(st.mulai) < 6000))) { masuk = performance.now() + 250; mendarat = 0; }
      // naik level: monster membesar + kilatan kecil
      if (st.level && levelLama && st.level > levelLama) {
        const sk = st.skala || [];
        tumbuh = { dari: sk[levelLama - 1] || 1, ke: sk[st.level - 1] || 1, t0: performance.now() };
        tampilTenaga = 0;
        tampilAjak(`Level ${st.level}! ${st.nama} membesar, tiap tap kini bernilai ${poin()} poin.`, 3500);
      }
      if (st.level) levelLama = st.level;
      suaraFase();
      // menang: putar animasi sekali (bila halaman dibuka setelah menang, langsung tampil pesan)
      // Tiga akhir: menang (monster tumbang), monster menang (nyawa warga habis), kabur (waktu habis).
      const jenisAkhir = { menang: 'menang', monster_menang: 'monster', habis: 'kabur' }[st.fase];
      if (jenisAkhir && !akhir && ditutup !== st.id) {
        const baruSaja = lama && lama.fase === 'tanding' && lama.id === st.id;
        akhir = { jenis: jenisAkhir, t0: performance.now(), selesai: false };
        if (!baruSaja || gerakMinim) { akhir.t0 -= 5000; if (jenisAkhir === 'kabur') jalan.x = 2; }
        if (jenisAkhir === 'monster') {
          sinkronTumbang(0, baruSaja);
          const w = fest && fest.saya; // semua karakter tumbang, termasuk milikmu
          if (w && !w.mati && fest.tumbang) { fest.tumbang(w, 1); if (!baruSaja) w.mati = performance.now() - 5000; }
          karakterMati = !!token;
        }
        opsi.saatMenang && opsi.saatMenang(st);
        catatHasil(st);
        if (baruSaja && SU() && SU().ingin !== 'latihan') { SU().musikBerhenti(1.5); if (jenisAkhir === 'menang') SU().menang(); else SU().kalah(); }
      }
      // Nyawa warga dari server (setelah jurus) → samakan jumlah warga tumbang.
      if (st.jurus && st.fase === 'tanding' && st.jurusKe !== jurusSinkron) {
        const pertama = !jurusSinkron && !lama;
        jurusSinkron = st.jurusKe; jurusDitembak = Math.max(jurusDitembak, st.jurusKe);
        if (!pertama) terapkanKena(st.jurusInfo);
        sinkronTumbang(st.nyawa ?? 100, false);
        cekKarakter();
        const ji = st.jurusInfo;
        if (!pertama && ji && !karakterMati && !(ji.kena || []).some(([n, k]) => fest && fest.saya && fest.saya.n === n && fest.saya.k === k))
          tampilAjak(ji.jenis === 'meteor'
            ? `Hujan meteor! ${nf.format(ji.pukulan || 0)} warga kena, ${nf.format(ji.tumbang || 0)} tumbang${ji.menghindar ? ', ' + nf.format(ji.menghindar) + ' selamat berkat perisai' : ''}.${perisaiKe === ji.ke ? ' Perisaimu menahan meteor!' : ''}`
            : `${nf.format(ji.pukulan || 0)} pukulan, ${nf.format(ji.tumbang || 0)} warga tumbang${ji.menghindar ? ', ' + nf.format(ji.menghindar) + ' menghindar' : ''}${ji.tahan ? ' · perisai ' + ji.tahan + '%' : ''}.`, 2600);
      }
      terapkanSasaran();
      tampilkan(adaEvent);
      // tenaga dari pemain lain → partikel ambient ke monster (maksimal 6 per pembaruan)
      if (lama && lama.id === st.id && st.fase === 'tanding' && st.total > lama.total && panggungTerlihat && !gerakMinim) {
        const lain = Math.min(6, Math.ceil((st.total - lama.total) / Math.max(1, poin()) / 8));
        for (let i = 0; i < lain; i++) setTimeout(() => tembak(W * (0.15 + Math.random() * 0.7), H * (0.55 + Math.random() * 0.35), false, true), i * 120);
      }
      aturBanner();
      mulaiGambar();
    }

    // Warga plaza lain ikut menyerang Raja Batu (partikel tenaga dari posisi mereka). Hanya animasi: tenaga & HP dari server.
    let ramaiTimer = 0;
    function aturRamai() {
      const jalan = st.fase === 'tanding' && (st.ramai || 0) > 0 && !gerakMinim;
      if (!jalan) { clearInterval(ramaiTimer); ramaiTimer = 0; return; }
      if (ramaiTimer) return;
      ramaiTimer = setInterval(() => {
        if (st.fase !== 'tanding' || !panggungTerlihat || document.hidden || !fest || !fest.tampil) return;
        const calon = fest.tampil.filter((w) => w.layar && !w.mati && w !== fest.saya);
        if (!calon.length) return;
        const n = Math.max(1, Math.min(4, Math.round((st.ramai || 0) / 120)));
        for (let i = 0; i < n; i++) {
          const w = calon[Math.floor(Math.random() * calon.length)];
          setTimeout(() => { if (w.layar) tembak(w.layar.x, w.layar.y + w.layar.h * 0.3, false, true); }, i * 160 + Math.random() * 200);
        }
      }, 850);
    }
    function tampilkan(adaEvent) {
      const tanding = st.fase === 'tanding';
      const tampil = adaEvent && ditutup !== st.id && (st.fase !== 'tunggu' || Date.parse(st.mulai) - now() < 60 * 60000);
      el.hidden = !tampil;
      stage.classList.toggle('is-monster', tampil && st.fase !== 'tunggu');
      if (!tampil || st.fase === 'tunggu' || st.fase === 'habis') aturZona(null);
      if (!tampil) { pesan.hidden = true; selesaiTampil(); return; }
      if (!W) ukur();
      el.dataset.fase = st.fase;
      hud.hidden = st.fase === 'tunggu';
      tangkap.hidden = !tanding;
      if (fest && fest.setBalon) fest.setBalon(!tanding && !!bolehTap());
      if (fest && fest.setPanik) fest.setPanik(tanding || (akhir && akhir.jenis === 'monster' && !akhir.selesai));
      if (fest && fest.tandaiSaya && tanding && opsi.saya && !fest.saya) fest.tandaiSaya(opsi.saya());
      $('.mon__nama').textContent = (st.uji ? 'MODE UJI · ' : '') + st.nama;
      $('.mon__lvl').textContent = st.levelMaks ? `Level ${st.level || 1}/${st.levelMaks}` : '';
      const nPejuang = (st.pemain || 0) + (st.ramai || 0);
      $('.mon__pemain').textContent = nPejuang ? `${nf.format(nPejuang)} pejuang` : '';
      aturRamai();
      const hati = st.jurus && hpSaya != null && token ? '♥'.repeat(Math.max(0, hpSaya)) + '♡'.repeat(Math.max(0, (st.hpMaks || 5) - hpSaya)) + ' · ' : '';
      $('.mon__saya').textContent = hati + (tiketSaya ? `Tiket ${tiketSaya} · ${nf.format(sayaPoin)} tenaga` : sayaPoin ? `Kontribusimu ${nf.format(sayaPoin)}` : `+${poin()} per tap`);
      const kt = $('.mon__tiket');
      kt.hidden = !tiketSaya || !tanding;
      if (tiketSaya) { kt.querySelector('strong').textContent = String(tiketSaya).startsWith('#') ? tiketSaya : '#' + tiketSaya; kt.querySelector('span').textContent = `${nf.format(sayaPoin)} tenaga`; }
      if (tanding && bolehTap() && !token && !blokir && navigator.onLine) pastikanToken().catch(() => {});
      if (st.fase === 'tunggu') tampilAjak(`Tanah plaza mulai retak… ${st.nama} muncul pukul ${new Date(st.mulai).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })} WIB (${jam(Date.parse(st.mulai) - now())} lagi). Siapkan jarimu!`);
      else if (tanding && !bolehTap()) tampilAjak('Buka festival dulu: gabung Festival Satu Kata di beranda untuk ikut melawan.');
      else if (tanding && karakterMati) tampilAjak('Karaktermu tumbang. Kamu tidak bisa menyerang lagi di event ini, tapi tetap bisa menonton & ajak teman!');
      else if (tanding && blokir) tampilAjak((PESAN_BLOKIR[blokir.error] || (() => 'Tidak bisa ikut dari perangkat ini.'))(blokir));
      else if (tanding && !navigator.onLine) tampilAjak(`Koneksi terputus. ${nf.format(pending())} tap disimpan dan dikirim saat tersambung.`);
      else if (tanding) tampilAjak(ajakTetap ? '' : 'Ketuk monster atau warga untuk mengirim tenaga!');
      else tampilAjak('');
    }
    let ajakTimer = 0, ajakTetap = false;
    function tampilAjak(s, ms) {
      const a = $('.mon__ajak');
      a.textContent = s;
      a.hidden = !s;
      clearTimeout(ajakTimer);
      ajakTetap = !!ms;
      if (ms) ajakTimer = setTimeout(() => { ajakTetap = false; tampilkan(true); }, ms);
    }
    // Hasil match pribadi (sekali per event): peringkat kontribusi & hadiah Top dari server → riwayat di lobi.
    let hasilSaya = null; const hasilDicatat = new Set();
    async function catatHasil(s0) {
      if (!s0 || !s0.id || hasilDicatat.has(s0.id)) return;
      hasilDicatat.add(s0.id);
      let d = {};
      if (token) { try { d = await minta({ aksi: 'saya', token, e: s0.id, uji }); } catch (e) { d = {}; } }
      const ikut = !!(token && (d.saya || sayaPoin || tiketSaya));
      hasilSaya = { id: s0.id, fase: s0.fase, nama: s0.nama, mulai: s0.mulai, selesai: s0.selesai, live: s0.live ? s0.live.judul : '', uji: !!s0.uji, ikut,
        tenaga: d.saya || sayaPoin || 0, peringkat: d.peringkat || null, pemain: (d.pemain || s0.pemain || 0) + (s0.ramai || 0), top: d.top || null, tiket: d.tiket || tiketSaya || null,
        tumbang: !!(d.mati || karakterMati), hp: d.hp ?? hpSaya, topList: s0.top || [], level: s0.level || 1, levelMaks: s0.levelMaks || 1 };
      opsi.saatHasil && opsi.saatHasil(hasilSaya);
      if (!pesan.hidden) tampilPesan();
    }
    const rp = (n) => 'Rp' + nf.format(n);
    function tampilPesan() {
      const jenis = akhir ? akhir.jenis : st.fase === 'menang' ? 'menang' : st.fase === 'monster_menang' ? 'monster' : 'kabur';
      pesan.hidden = false;
      pesan.dataset.jenis = jenis;
      const tiketku = tiketSaya ? (jenis === 'menang' ? ` Kode undianmu ${tiketSaya} SAH, diundi saat live!` : ` Kode ${tiketSaya} hangus karena bos tidak tumbang.`) : '';
      const sumbang = sayaPoin ? ` Kamu menyumbang ${nf.format(sayaPoin)} tenaga.` : '';
      pesan.querySelector('h3').textContent = { menang: 'Monster Terkalahkan!', monster: st.nama + ' Menang!', kabur: st.nama + ' Kabur!' }[jenis];
      pesan.querySelector('p').textContent = {
        menang: `Kompak banget! Plaza aman lagi.${sumbang}${tiketku || ' Sekarang saatnya live.'}`,
        monster: `Semua warga tumbang... ${st.nama} menguasai plaza. Ajak lebih banyak teman biar perisai makin kuat di live berikutnya!${tiketku}`,
        kabur: `Waktunya habis, ${st.nama} lari sebelum tumbang. Dikit lagi! Balas di live berikutnya.${sumbang}${tiketku}`,
      }[jenis];
      // Top kontributor (hadiah otomatis) + capaianmu
      let topEl = pesan.querySelector('.mon__top');
      if (!topEl) { topEl = document.createElement('div'); topEl.className = 'mon__top'; pesan.querySelector('p').after(topEl); }
      const top = st.top || [];
      const hs = hasilSaya && hasilSaya.id === st.id ? hasilSaya : null;
      topEl.innerHTML = (hs && hs.top ? `<p class="mon__top-saya">🏆 Kamu Top ${hs.top.peringkat}! Hadiah ${rp(hs.top.nominal)} — panitia menghubungi lewat email/WA yang kamu daftarkan.</p>` : hs && hs.peringkat ? `<p class="mon__top-saya is-biasa">Peringkat kontribusimu #${nf.format(hs.peringkat)} dari ${nf.format(hs.pemain)} pejuang.</p>` : '')
        + (top.length ? `<ol class="mon__top-list">${top.map((x) => `<li><b>#${x.peringkat}</b> ${x.nama.replace(/[<&]/g, '')}<small>${nf.format(x.tenaga)} tenaga</small><span>${rp(x.nominal)}</span></li>`).join('')}</ol>` : '');
      topEl.hidden = !topEl.innerHTML;
      const a = pesan.querySelector('a');
      const link = st.live && st.live.link;
      a.hidden = !link;
      if (link) { a.href = link; a.textContent = Date.parse(st.live.mulai) > now() ? `Live mulai ${new Date(st.live.mulai).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })} WIB · Buka` : 'Tonton Live sekarang'; if (st.live.platform && (st.live.lain || []).length) a.append(` (${st.live.platform})`); }
      // Live bersamaan di platform lain: tampilkan tautannya juga.
      pesan.querySelectorAll('.mon__live-lain').forEach((x) => x.remove());
      (link && st.live.lain || []).forEach((k) => {
        if (!/^https:\/\//.test(k.link || '')) return;
        const b = document.createElement('a');
        b.className = 'btn btn--soft btn--sm mon__live-lain'; b.target = '_blank'; b.rel = 'noopener'; b.href = k.link;
        b.textContent = 'Tonton di ' + (k.platform || 'platform lain');
        a.after(b);
      });
      tampilAjak('');
    }
    // HINDAR: minta server mengamankan karaktermu dari jurus berikutnya (hanya saat peringatan).
    async function hindar() {
      const ke = (st && st.jurusKe || 0) + 1;
      if (!token || karakterMati || hindarKe === ke) return;
      hindarKe = ke;
      const met = jenisBerikut() === 'meteor';
      if (met) perisaiKe = ke; else if (fest && fest.menghindar) fest.menghindar(fest.saya);
      if (navigator.vibrate && !gerakMinim) try { navigator.vibrate(15); } catch (e) {}
      try {
        const d = await minta({ aksi: 'hindar', token, e: st.id, uji });
        if (!d.ok) { hindarKe = 0; perisaiKe = 0; if (d.error === 'bukan_waktunya') tampilAjak(met ? 'Terlambat! Pasang PERISAI saat peringatan meteor muncul.' : 'Terlambat! Tekan HINDAR saat peringatan muncul.', 1600); }
        else if (d.mati) setMati(true);
      } catch (e) { hindarKe = 0; }
    }
    $('.mon__hindar').addEventListener('click', hindar);
    $('.mon__tas').addEventListener('click', (e) => { const b = e.target.closest('[data-pot]'); if (b) { e.stopPropagation(); pakaiPotion(b.dataset.pot); } });
    // Setelah tiap jurus: apakah karaktermu ikut tumbang?
    async function cekKarakter() {
      if (!token || karakterMati) return;
      try {
        const d = await minta({ aksi: 'saya', token, uji });
        if (d.ok) {
          if (d.bekal) setBekal(d.bekal);
          const turun = hpSaya != null && d.hp < hpSaya;
          hatiBerkurang(d.hp, d.hpMaks, st && st.jurusInfo && st.jurusInfo.jenis === 'meteor');
          hpSaya = d.hp; if (fest && fest.saya) fest.setNyawa(fest.saya, d.hp, d.hpMaks);
          if (d.mati) setMati(true);
          else if (turun && st && st.jurusInfo && st.jurusInfo.jenis === 'meteor') tampilAjak(`Karaktermu kena meteor! Nyawa tinggal ${d.hp} dari ${d.hpMaks}. Pasang PERISAI saat hujan meteor berikutnya.`, 2800);
          else tampilkan(true);
        }
      } catch (e) { /* coba lagi di jurus berikutnya */ }
    }
    function setMati(animasi) {
      karakterMati = true;
      antre.n = 0; antre.kirim = null; simpan(KUNCI_ANTRE, antre);
      const w = fest && fest.saya;
      if (w && fest.tumbang && !w.mati) { const g = geometri(); fest.tumbang(w, w.layar && w.layar.x < g.x ? -1 : 1); if (!animasi) w.mati = performance.now() - 5000; }
      tampilAjak('Karaktermu tumbang kena jurus! Kamu tidak bisa menyerang lagi di event ini. Ajak teman melanjutkan!', 4500);
      if (st) tampilkan(true);
    }
    function selesaiTampil() {
      if (!fest) return;
      if (fest.bangkitSemua) fest.bangkitSemua();
      if (fest.setPanik) fest.setPanik(false);
      if (fest.tandaiSaya) fest.tandaiSaya(null);
      if (fest.bersihTempur) fest.bersihTempur();
      sasaranWarga = [];
      aturZona(null);
    }
    $('.mon__tutup').addEventListener('click', () => { ditutup = st ? st.id : ''; pesan.hidden = true; el.hidden = true; stage.classList.remove('is-monster'); selesaiTampil(); if (fest && fest.setBalon) fest.setBalon(!!bolehTap()); });
    // Ajak teman: makin banyak pejuang, makin kuat perisai warga.
    $('.mon__bagi').addEventListener('click', async () => {
      const url = location.origin + '/#satu-kata';
      const text = st && st.fase === 'tanding' ? `${st.nama} menyerang Festival YCS! Bantu aku lawan dan dapatkan tiket undian:` : `Ikut Festival Satu Kata YCS 2026, lawan monster bareng & menangkan hadiah di live:`;
      try { if (navigator.share) await navigator.share({ title: 'Lawan Monster YCS 2026', text, url }); else { await navigator.clipboard.writeText(text + ' ' + url); tampilAjak('Link disalin, kirim ke temanmu!', 2500); } } catch (e) {}
    });

    /* ---------- Tap ---------- */
    let sayaPoin = 0;
    // Letusan saat tenaga mendarat: cincin + percikan (kuat 2 = kelipatan combo). Dibatasi agar HP tetap lancar.
    const letusan = [];
    function ledakTap(x, y, kuat) {
      if (gerakMinim) return;
      if (letusan.length > 24) letusan.shift();
      letusan.push({ x, y, t0: performance.now(), kuat, sud: Math.random() * 6.283 });
      mulaiGambar();
    }
    function gambarLetusan(t) {
      if (!letusan.length) return;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = letusan.length - 1; i >= 0; i--) {
        const L = letusan[i], u = Math.max(0, (t - L.t0) / (L.kuat > 1 ? 520 : 340)); // t (frame) bisa sedikit lebih awal dari t0
        if (u >= 1) { letusan.splice(i, 1); continue; }
        const e = 1 - Math.pow(1 - u, 3), R = (L.kuat > 1 ? 70 : 26) * e + 6;
        ctx.globalAlpha = 1 - u; ctx.strokeStyle = L.kuat > 1 ? '#FFC93C' : '#FFE9A8'; ctx.lineWidth = (L.kuat > 1 ? 6 : 3) * (1 - u) + 1;
        ctx.beginPath(); ctx.arc(L.x, L.y, R, 0, 6.283); ctx.stroke();
        const n = L.kuat > 1 ? 12 : 6;
        for (let j = 0; j < n; j++) {
          const a = L.sud + j / n * 6.283, v = R * 1.25, uk = (L.kuat > 1 ? 12 : 8) * (1 - u);
          ctx.drawImage(bola, L.x + Math.cos(a) * v - uk / 2, L.y + Math.sin(a) * v * 0.8 - uk / 2, uk, uk);
        }
      }
      ctx.restore();
    }
    // Penghitung combo besar di atas jari: berdenyut tiap ketukan, warnanya memanas seiring combo.
    function gambarCombo(t) {
      const c = comboTampil;
      if (!c) return;
      const u = Math.max(0, (t - c.t0) / 900);
      if (u >= 1 || t - tCombo > 700) { if (u >= 1) comboTampil = null; return; }
      const bal = 1 + 0.4 * Math.max(0, 1 - (t - c.t0) / 120), uk = Math.round(Math.min(34, 18 + c.n * 0.4) * bal);
      const panas = Math.min(1, c.n / 40), warna = `rgb(255,${Math.round(230 - 140 * panas)},${Math.round(110 - 80 * panas)})`;
      ctx.save(); ctx.textAlign = 'center'; ctx.font = `900 ${uk}px Poppins, system-ui, sans-serif`;
      ctx.globalAlpha = u < 0.7 ? 1 : (1 - u) / 0.3;
      const x = Math.max(60, Math.min(W - 60, c.x)), y = Math.max(40, c.y - 54);
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(60,8,20,.85)'; ctx.fillStyle = warna;
      ctx.strokeText(`${c.n}x`, x, y); ctx.fillText(`${c.n}x`, x, y);
      ctx.restore();
    }
    function tembak(x, y, diri, keMonster) {
      if (partikel.length >= MAKS_PARTIKEL) partikel.shift();
      const t = performance.now();
      partikel.push({ x0: x + (Math.random() - 0.5) * W * 0.25, y0: -20, x1: x, y1: y, t0: t, d1: gerakMinim ? 1 : 420, d2: gerakMinim ? 1 : 520, diri, keMonster });
      mulaiGambar();
    }
    function ketuk(ev) {
      if (!st || st.fase !== 'tanding') return;
      if (ev && ev.isTrusted === false) return; // tap palsu dari skrip (dispatchEvent) tidak dihitung
      if (ev.type === 'keydown') ev.preventDefault();
      if (!bolehTap()) { opsi.saatTerkunci && opsi.saatTerkunci(); return; }
      if (blokir) { tampilkan(true); return; }
      if (karakterMati) { tampilAjak('Karaktermu tumbang, kamu tidak bisa menyerang lagi di event ini. Ajak teman melanjutkan!', 2600); return; }
      const r = stage.getBoundingClientRect();
      const x = (ev.clientX ?? r.left + r.width / 2) - r.left, y = (ev.clientY ?? r.top + r.height * 0.7) - r.top;
      // Tap harus tepat mengenai monster atau warga (yang masih berdiri). Di luar itu = meleset, tidak dihitung.
      const g = geometri();
      const kotak = Math.abs(x - g.x) < g.lebar * 0.45 && y > g.atas + g.tinggi * 0.04 && y < g.kaki;
      const tubuh = st && st.wujud !== 'lucu' ? kenaTubuh(x, y) : null;
      const kenaMonster = tubuh == null ? kotak : tubuh;
      const w = !kenaMonster && fest && fest.wargaDi ? fest.wargaDi(x, y, 9) : null; // toleransi jari di HP
      if (w && w === fest.saya && !$('.mon__hindar').hidden) { hindar(); return; } // ketuk karaktermu saat peringatan = menghindar
      if (!kenaMonster && !w) { teks.push({ s: 'Meleset!', x, y, t0: performance.now(), warna: '#E9E3DA' }); mulaiGambar(); return; }
      const pos = w && fest.posisi(w);
      const tx = pos ? pos.x : x, ty = pos ? pos.y + pos.h * 0.3 : y;
      if (kenaMonster) pukul = performance.now();
      if (antre.n + (antre.kirim ? antre.kirim.n : 0) >= MAKS_ANTRE) { tampilAjak('Pelan-pelan, tenagamu sedang dikirim…', 1500); return; }
      antre.n++;
      simpanAntre();
      if (!navigator.onLine) tampilAjak(`Koneksi terputus. ${nf.format(pending())} tap disimpan dan dikirim saat tersambung.`);
      tembak(tx, ty, true, false);
      const tk = performance.now();
      combo = tk - tCombo < 700 ? combo + 1 : 1; tCombo = tk;
      const pan = (tx / Math.max(1, W)) * 2 - 1, S = SU();
      if (S) { S.tap(combo, pan); S.tapKena(gerakMinim ? 0 : 0.42, combo, pan, kenaMonster); } // 0,42 dtk = tenaga mendarat (d1 di tembak)
      teks.push({ s: '+' + poin(), x: tx, y: ty - 10, t0: tk, besar: Math.min(1.6, 1 + combo / 40) });
      if (combo >= 3) comboTampil = { n: combo, t0: tk, x: tx, y: ty };
      if (combo % 10 === 0) { if (S) S.milestone(combo); teks.push({ s: combo >= 50 ? `x${combo} GILA!` : combo >= 25 ? `x${combo} MANTAP!` : `x${combo} COMBO!`, x: W / 2, y: H * 0.3, t0: tk, warna: '#FFC93C', besar: 2.2 }); ledakTap(tx, ty, 2); }
      if (navigator.vibrate && !gerakMinim) try { navigator.vibrate(combo % 10 === 0 ? [10, 20, 10] : 8); } catch (e) {}
    }
    // Tap dihitung saat jari diangkat tanpa bergeser, jadi menggulir halaman di atas panggung tetap bisa.
    const sentuh = new Map();
    tangkap.addEventListener('pointerdown', (e) => { sentuh.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp }); });
    tangkap.addEventListener('pointerup', (e) => {
      const a = sentuh.get(e.pointerId);
      sentuh.delete(e.pointerId);
      if (a && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 12 && e.timeStamp - a.t < 600) ketuk(e);
    });
    tangkap.addEventListener('pointercancel', (e) => sentuh.delete(e.pointerId));
    tangkap.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') ketuk(e); });
    let simpanTimer = 0;
    const simpanAntre = () => { if (!simpanTimer) simpanTimer = setTimeout(() => { simpanTimer = 0; simpan(KUNCI_ANTRE, antre); }, 400); };

    /* ---------- Jaringan ---------- */
    // POST (masuk/tap/…) dikirim langsung ke server YCS bila tersedia (opsi.endpointLangsung): tidak menghabiskan kuota
    // request Vercel, dan tap adalah request terbanyak saat event. text/plain = "simple request" CORS (tanpa preflight).
    // Gagal karena jaringan/CORS (mis. domain server diblokir jaringan sekolah) → kembali lewat /api Vercel untuk sesi ini.
    // Aman diulang: tap memakai seq, server menolak duplikat.
    let langsung = opsi.endpointLangsung || '';
    async function minta(body) {
      const kirimKe = async (url, polos) => (await fetch(url, { method: 'POST', headers: { 'Content-Type': polos ? 'text/plain;charset=UTF-8' : 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined })).json();
      if (langsung) {
        try { return await kirimKe(langsung, true); }
        catch (e) { if (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) throw e; langsung = ''; }
      }
      return kirimKe(endpoint, false);
    }
    let masukJalan = null;
    function pastikanToken() {
      if (token) return Promise.resolve(token);
      if (blokir) return Promise.reject(new Error(blokir.error));
      if (!masukJalan) masukJalan = (async () => {
        const idt = (opsi.identitas && opsi.identitas()) || {};
        if (!idt.email && !idt.wa && !uji) { blokir = { error: 'tanpa_identitas' }; throw new Error('tanpa_identitas'); }
        const d = await minta({ aksi: 'masuk', perangkat: idPerangkat(), fp: await sidik(), wd: navigator.webdriver === true, email: idt.email || '', wa: idt.wa || '', uji });
        if (!d.ok) {
          if (PESAN_BLOKIR[d.error]) { blokir = d; antre.n = 0; antre.kirim = null; simpan(KUNCI_ANTRE, antre); if (st) tampilkan(true); }
          throw new Error(d.error || 'masuk');
        }
        token = d.token; simpan(KUNCI_TOKEN, token);
        if (d.tiket) { tiketSaya = d.tiket; opsi.saatTiket && opsi.saatTiket(d.tiket, st); }
        if (d.saya) sayaPoin = d.saya;
        if (d.mati) setMati(false);
        if (st) tampilkan(true);
        cekKarakter();
        return token;
      })().finally(() => { masukJalan = null; });
      return masukJalan;
    }
    // Satu batch dalam perjalanan; gagal → dikirim ulang dengan seq yang sama.
    async function kirim() {
      if (sedangKirim || !st || st.fase !== 'tanding' || !navigator.onLine || blokir || karakterMati) return;
      if (!antre.kirim && antre.n <= 0) return;
      sedangKirim = true;
      try {
        if (!antre.kirim) {
          const n = Math.min(antre.n, 60);
          antre.seq = Math.max((antre.seq || 0) + 1, Date.now());
          antre.kirim = { n, seq: antre.seq };
          antre.n -= n;
          simpan(KUNCI_ANTRE, antre);
        }
        await pastikanToken();
        const d = await minta({ aksi: 'tap', token, n: antre.kirim.n, seq: antre.kirim.seq, e: antre.e, uji });
        if (!d.ok) {
          if (d.error === 'sesi_habis') { token = null; simpan(KUNCI_TOKEN, null); }
          throw new Error(d.error);
        }
        if (d.diskualifikasi) { // ditandai curang & didiskualifikasi panitia: tap tidak dihitung lagi di event ini
          antre.kirim = null; antre.n = 0; simpan(KUNCI_ANTRE, antre);
          tampilAjak('Kontribusimu di event ini dihentikan panitia karena terdeteksi kecurangan. Hubungi panitia bila ini keliru.', 6000);
          terapkan(d.status); return;
        }
        const sisa = d.dup || d.buang ? 0 : antre.kirim.n - d.terima; // kelebihan karena batas kecepatan diantrekan lagi
        antre.kirim = null;
        if (d.buang) antre.n = 0; else antre.n = Math.min(MAKS_ANTRE, antre.n + Math.max(0, sisa));
        simpan(KUNCI_ANTRE, antre);
        if (d.saya) sayaPoin = d.saya;
        if (d.mati && !karakterMati) setMati(true);
        if (d.tiket && d.tiket !== tiketSaya) { tiketSaya = d.tiket; opsi.saatTiket && opsi.saatTiket(d.tiket, st); tampilAjak(`Kode undian ${tiketSaya} dicadangkan! Sah kalau Raja Batu tumbang. Pantau spin saat live YCS!`, 5000); }
        gagalBeruntun = 0;
        terapkan(d.status);
      } catch (e) {
        if (blokir) return;
        gagalBeruntun++;
        if (gagalBeruntun === 3 && navigator.onLine) tampilAjak('Server sedang ramai. Tapmu disimpan dan dikirim ulang otomatis.', 4000);
      } finally {
        sedangKirim = false;
      }
    }
    function jadwalKirim() {
      clearTimeout(timerKirim);
      const iv = (st && st.interval) || 1000;
      timerKirim = setTimeout(async () => { await kirim(); jadwalKirim(); }, gagalBeruntun ? Math.min(15000, iv * (1 + gagalBeruntun)) : iv);
    }
    window.addEventListener('online', () => { gagalBeruntun = 0; kirim(); if (st) tampilkan(true); });
    window.addEventListener('offline', () => { if (st) tampilkan(true); });

    // Pemantauan status: jarang saat tidak ada event, lebih rapat saat bertanding. Langsung ke server YCS bila tersedia
    // (tidak memakai kuota Vercel); gagal jaringan/CORS → lewat /api Vercel (di-cache CDN).
    async function poll(tunda) {
      clearTimeout(timerPoll);
      timerPoll = setTimeout(async () => {
        const q = uji ? '?uji=' + encodeURIComponent(uji) : '';
        const ambil = async (url) => terapkan(await (await fetch(url + q, { headers: { Accept: 'application/json' } })).json());
        try {
          if (langsung) { try { await ambil(langsung); } catch (e) { langsung = ''; await ambil(endpoint); } }
          else await ambil(endpoint);
        } catch (e) { /* coba lagi nanti */ }
        poll(jedaPoll());
      }, tunda);
    }
    function jedaPoll() {
      if (!st || st.fase === 'mati' || st.fase === 'tidak_ada') return 120000;
      if (st.fase === 'tunggu') { const sisa = Date.parse(st.mulai) - now(); return Math.max(1000, Math.min(60000, sisa + 300 + Math.random() * 1500)); }
      if (st.fase === 'tanding') {
        if (document.hidden) return 15000;
        // Saat sedang mengetuk, respons batch tap sudah membawa status terbaru → pemantauan dijarangkan.
        const iv = st.interval || 1000;
        return antre.kirim || antre.n ? Math.max(4000, iv * 4) : Math.max(2500, iv * 2.5);
      }
      return 30000;
    }
    // Hitung mundur di banner/ajakan tiap detik selama fase tunggu.
    setInterval(() => { if (st && st.fase === 'tunggu') { aturBanner(); if (!el.hidden) tampilkan(true); } }, 1000);

    poll(0);
    jadwalKirim();
    syncBekal();
    return { get status() { return st; }, segarkan: () => poll(0), get bekal() { return bekal; }, syncBekal };
  }

  window.YCSMonster = { pasang };
})();
