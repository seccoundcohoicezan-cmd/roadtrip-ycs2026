/* Halaman /game/ — Lawan Raja Batu.
   Lobi bergaya game harian: status bos + hitung mundur, mode latihan, kode undian, misi, pemenang.
   Arena event asli = panggung festival + overlay monster (assets/js/monster.js, jam & aturan dari server). */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const nf = new Intl.NumberFormat('id-ID');
  const baca = (k, d = null) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const simpan = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const S = window.YCSSuara;
  const qs = new URLSearchParams(location.search);
  const uji = (qs.get('uji-monster') || '').replace(/[^\w-]/g, '').slice(0, 20);
  const pad = (n) => String(n).padStart(2, '0');
  let offset = 0; const now = () => Date.now() + offset;
  let cfg = null, stMon = null; // status bos (/api/monster) & pengaturan (/api/config), diisi muatStatus()
  fetch('/api/now', { cache: 'no-store' }).then((r) => r.json()).then((d) => { if (d && d.now) offset = d.now - Date.now(); }).catch(() => {});

  /* ---------- toast ---------- */
  let tt = 0;
  function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('is-visible'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('is-visible'), 3200); }

  /* ---------- suara ---------- */
  const tSuara = $('#g-suara');
  const syncSuara = () => { tSuara.setAttribute('aria-pressed', String(S.nyala)); tSuara.setAttribute('aria-label', S.nyala ? 'Matikan suara' : 'Nyalakan suara'); tSuara.classList.toggle('is-mati', !S.nyala); };
  tSuara.addEventListener('click', () => { S.nyala = !S.nyala; syncSuara(); S.klik(); });
  syncSuara();
  if (uji) $('#g-gladi').hidden = false;

  /* ---------- peserta festival ---------- */
  const saya = baca('ycs_fest');
  $('#g-gabung').hidden = !!saya || !!uji;

  /* ---------- arena: plaza festival + monster ---------- */
  const stage = $('.fest__stage');
  let festApi = null;
  if (window.YCSFestival) festApi = window.YCSFestival($('#fest-canvas'), { wadahBalon: stage, balonAktif: true });
  async function muatWarga() {
    try {
      const d = await (await fetch('/api/kata', { headers: { Accept: 'application/json' }, cache: 'no-cache' })).json();
      if (!d.ok || !festApi) return;
      const list = (d.orang || []).map(([n, k, p, m]) => ({ n, k, p, m }));
      if (saya && !list.some((e) => e.n === saya.n && e.k === saya.k)) list.unshift(saya);
      festApi.setWarga(list);
      if (saya && festApi.tandaiSaya) festApi.tandaiSaya(saya);
    } catch (e) { /* plaza tetap tampil */ }
  }
  muatWarga();
  setInterval(() => { if (!document.hidden && !document.body.classList.contains('is-tanding')) muatWarga(); }, 90000);

  /* ---------- kode undian (tersimpan di perangkat) ---------- */
  const KUNCI_KODE = uji ? 'ycs_kode_uji' : 'ycs_kode_undian';
  function daftarKode() { return baca(KUNCI_KODE, []); }
  // Status kode: menunggu (bos belum tumbang) → sah (ikut undian) | hangus; sah → menang (cocok dengan /api/pemenang).
  // Pemenang wajib klaim lewat WhatsApp panitia maksimal KLAIM_JAM (2×24 jam) sejak diundi.
  const KLAIM_JAM_BAWAAN = 48, WA_BAWAAN = '6287848775292';
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const klaimJam = () => Number((stMon && stMon.klaimJam) || KLAIM_JAM_BAWAAN);
  const nomorKlaim = () => String((stMon && stMon.klaimWa) || (cfg && cfg.monster && cfg.monster.klaimWa) || WA_BAWAAN).replace(/\D/g, '');
  const batasKlaim = (k) => (k.tMenang ? k.tMenang + klaimJam() * 3600e3 : 0);
  const jamWib = (ms) => new Date(ms).toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB';
  function sisaTeks(ms) { const m = Math.max(0, Math.floor(ms / 60000)); const j = Math.floor(m / 60); return j ? `${j} jam ${m % 60} menit` : `${m} menit`; }
  function linkKlaim(k) {
    const idt = baca('ycs_identitas') || {}, nama = (saya && saya.n) || idt.nama || '';
    const teks = ['Halo Panitia YCS 2026, saya pemenang undian game Lawan Raja Batu dan ingin klaim hadiah.', '',
      `Kode undian: ${k.kode}`, k.hadiah ? `Hadiah: ${k.hadiah}` : '', `Event: ${k.bos || 'Raja Batu'}${k.live ? ' · ' + k.live : ''}`,
      k.tMenang ? `Diundi: ${jamWib(k.tMenang)}` : '', nama ? `Nama: ${nama}` : '', '', 'Mohon info langkah klaimnya. Terima kasih!'].filter((x, i, arr) => x || (arr[i - 1] && i < arr.length - 1)).join('\n');
    return `https://wa.me/${nomorKlaim()}?text=${encodeURIComponent(teks)}`;
  }
  function tampilKode() {
    const list = daftarKode(), t = now();
    const st = (k) => k.status || 'sah';
    const n = { sah: 0, menunggu: 0, menang: 0, hangus: 0 };
    list.forEach((k) => { n[st(k)] = (n[st(k)] || 0) + 1; });
    const aktifKlaim = list.filter((k) => st(k) === 'menang' && batasKlaim(k) > t);
    $('#g-jml-kode').textContent = n.sah + n.menang;
    $('#g-dompet').setAttribute('aria-label', `Tiketku: ${n.sah} kode ikut undian${n.menang ? `, ${n.menang} menang` : ''}`);
    $('#g-dompet-titik').hidden = !aktifKlaim.length;
    $('#g-kode-badge').textContent = n.menang ? `${n.menang} menang 🎉` : `${n.sah} kode sah`;
    ['sah', 'menunggu', 'menang', 'hangus'].forEach((x) => { $('#tk-' + x).textContent = nf.format(n[x] || 0); });
    $('#g-kode-kosong').hidden = list.length > 0;
    // Status undian (paling penting di atas): menang & klaim → sah menunggu live → menunggu bos → belum punya
    const und = $('#g-undian'); und.className = 'g-undian';
    const liveBerikut = cfg && (cfg.live || []).map((x) => ({ ...x, t: Date.parse(x.mulai) })).filter((x) => x.t > t - 3600e3).sort((a, b) => a.t - b.t)[0];
    if (aktifKlaim.length) {
      const k = aktifKlaim[0]; und.classList.add('is-menang');
      und.innerHTML = `<strong>🎉 Kode ${esc(k.kode)} MENANG${k.hadiah ? ': ' + esc(k.hadiah) : ''}!</strong><span>Klaim sebelum <b>${jamWib(batasKlaim(k))}</b> · sisa <span class="g-sisa">${sisaTeks(batasKlaim(k) - t)}</span>.</span><a class="btn btn--wa btn--block" href="${linkKlaim(k)}" target="_blank" rel="noopener"><svg aria-hidden="true"><use href="#i-whatsapp"/></svg>Klaim lewat WhatsApp</a>`;
    } else if (n.sah) {
      und.innerHTML = `<strong>🎟️ ${n.sah} kode ikut undian</strong><span>${liveBerikut ? `Diundi saat live <b>${esc(liveBerikut.judul)}</b>, ${jamWib(liveBerikut.t)}.` : 'Diundi saat live YCS berikutnya.'} Pantau halaman ini: kalau kodemu keluar, statusnya jadi <b>Menang</b> dan tombol klaim muncul.</span>`;
    } else if (n.menunggu) {
      und.innerHTML = '<strong>⏳ Kodemu menunggu bos tumbang</strong><span>Terus serang Raja Batu! Kode sah ikut undian kalau bos tumbang.</span>';
    } else if (list.some((k) => st(k) === 'menang')) {
      und.classList.add('is-lewat'); und.innerHTML = `<strong>Batas klaim sudah lewat</strong><span>Klaim hadiah maksimal ${klaimJam() / 24}×24 jam sejak diundi. Kalahkan Raja Batu lagi untuk kode baru!</span>`;
    } else und.innerHTML = '';
    const LBL = { menunggu: ['badge--info', 'Sah jika bos tumbang'], sah: ['badge--open', 'Sah · ikut undian'], hangus: ['badge--done', 'Hangus'], menang: ['badge--sun', 'Menang'] };
    $('#g-kode').innerHTML = list.slice().reverse().sort((a, b) => (st(b) === 'menang') - (st(a) === 'menang')).map((k) => {
      const s0 = st(k), lbl = LBL[s0] || LBL.sah, batas = batasKlaim(k), lewat = s0 === 'menang' && batas && batas <= t;
      const klaim = s0 === 'menang' ? (lewat ? `<div class="g-kode__klaim"><small>Batas klaim (${jamWib(batas)}) sudah lewat.</small></div>`
        : `<div class="g-kode__klaim"><a class="btn btn--wa btn--sm btn--block" href="${linkKlaim(k)}" target="_blank" rel="noopener"><svg aria-hidden="true"><use href="#i-whatsapp"/></svg>Klaim lewat WhatsApp</a><small>${batas ? `Maks. ${jamWib(batas)} · sisa ${sisaTeks(batas - t)}` : `Maks. ${klaimJam() / 24}×24 jam sejak diundi`}</small></div>`) : '';
      return `<li class="is-${s0}${lewat ? ' is-lewat' : ''}"><span class="g-kode__tiket"><small>Kode undian</small><b>${esc(k.kode)}</b></span><span class="g-kode__info"><strong>${esc(k.bos || 'Raja Batu')}</strong><small>${new Date(k.waktu).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${k.live ? ' · diundi di ' + esc(k.live) : ''}</small><span class="badge ${lbl[0]}">${s0 === 'menang' ? '🏆 Menang' + (k.hadiah ? ' · ' + esc(k.hadiah) : '') : lbl[1]}</span></span>${klaim}</li>`;
    }).join('');
  }
  // Cocokkan kode di HP dengan daftar pemenang server (event + nomor kode).
  function cocokkanPemenang(pemenang) {
    const list = daftarKode(); let baru = null;
    list.forEach((k) => {
      const p = pemenang.find((x) => x.tiket && x.event && x.tiket === k.kode && x.event === k.event);
      if (p && k.status !== 'menang') { k.status = 'menang'; k.hadiah = p.hadiah || ''; k.tMenang = p.t || now(); baru = k; }
    });
    if (baru) { simpan(KUNCI_KODE, list); tampilKode(); S.menang(); toast(`Selamat! Kode ${baru.kode} menang. Klaim maks. 2×24 jam lewat WhatsApp.`); $('#g-dompet').classList.add('is-baru'); }
  }
  // Tombol tiket di bar atas: gulir ke Tiketku lalu sorot (bukan sekadar lompat), status undian langsung terbaca.
  function sorotTiket(e) {
    if (e) { e.preventDefault(); S.klik(); }
    const el = $('#kode');
    if (sedangPenuh()) keluarPenuh();
    el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    el.classList.remove('is-sorot'); void el.offsetWidth; el.classList.add('is-sorot');
    try { el.focus({ preventScroll: true }); } catch (x) {}
    $('#g-dompet').classList.remove('is-baru');
    if (history.replaceState) history.replaceState(null, '', location.pathname + location.search + '#kode');
  }
  $('#g-dompet').addEventListener('click', sorotTiket);
  if (location.hash === '#kode') setTimeout(() => sorotTiket(), 300);
  // Kode dicadangkan saat ikut menyerang; sah (ikut undian) hanya bila Raja Batu tumbang — sama dengan aturan server.
  function catatKode(kode, st) {
    const list = daftarKode();
    if (list.some((k) => k.kode === kode && k.event === (st && st.id))) return;
    list.push({ kode, event: st && st.id, bos: st && st.nama, live: st && st.live && st.live.judul, waktu: now(), status: 'menunggu' });
    simpan(KUNCI_KODE, list);
    tampilKode(); syncMisi();
    S.aman(); toast(`Kode ${kode} dicadangkan! Sah kalau Raja Batu tumbang.`);
  }
  function akhiriEvent(st) {
    if (!st || !st.id) return;
    const sah = st.fase === 'menang', hangus = st.fase === 'monster_menang' || st.fase === 'kabur' || st.fase === 'habis';
    if (!sah && !hangus) return;
    const list = daftarKode(); let baruSah = null;
    list.forEach((k) => { if (k.event === st.id && k.status === 'menunggu') { k.status = sah ? 'sah' : 'hangus'; if (sah) baruSah = k.kode; } });
    simpan(KUNCI_KODE, list); tampilKode();
    if (baruSah) {
      $('#dapat-kode').textContent = baruSah;
      const d = $('#dapat');
      setTimeout(() => { if (d.showModal && !d.open) { S.menang(); d.showModal(); } }, 2500);
    }
  }
  $('#dapat-tutup').addEventListener('click', () => $('#dapat').close());
  $('#dapat-bagi').addEventListener('click', () => bagikan(`Aku ikut kalahkan Raja Batu di YCS 2026 dan dapat kode undian ${$('#dapat-kode').textContent}! Ayo ikut, siapa tahu kamu yang bawa pulang HP:`));
  tampilKode();

  // Alamat server YCS langsung (tanpa Vercel) untuk /api/monster. Domain lain (preview, lokal) tetap lewat /api.
  const LANGSUNG = (window.YCS_API_LANGSUNG ? window.YCS_API_LANGSUNG('/api/monster') : '');
  let lobiLangsung = LANGSUNG;
  const ambilMonster = async () => {
    const q = uji ? '?uji=' + encodeURIComponent(uji) : '';
    if (lobiLangsung) { try { return await (await fetch(lobiLangsung + q, { cache: 'no-store' })).json(); } catch (e) { lobiLangsung = ''; } }
    return (await fetch('/api/monster' + q, { cache: 'no-store' })).json();
  };
  let monApi = null;
  if (window.YCSMonster) {
    try {
      monApi = window.YCSMonster.pasang({
        stage, festApi, now, endpoint: '/api/monster',
        // Tap, login & status langsung ke server YCS (hemat kuota Vercel); hanya di domain yang diizinkan CORS server.
        endpointLangsung: LANGSUNG,
        identitas: () => baca('ycs_identitas'),
        saya: () => saya,
        bolehTap: () => !!saya,
        saatTerkunci: () => tampilBuat(true),
        saatTiket: (kode, st) => catatKode(kode, st),
        saatMenang: (st) => akhiriEvent(st),
        saatHasil: (h) => catatRiwayat(h),
        saatBekal: (b) => { tulisBekal(b); syncMisi(); },
        saatMisiDitolak: (ids) => misiDitolak(ids),
        saatButuhPotion: () => sorotMisi(),
      });
    } catch (e) { /* lobi tetap jalan */ }
  }

  /* ---------- layar penuh arena (event) ---------- */
  // Ketukan pertama di arena saat bos menyerang langsung membuka layar penuh (lebih mudah dikontrol di HP).
  // Browser tanpa Fullscreen API (iPhone) memakai fallback: arena fixed memenuhi layar.
  const arena = $('#arena'), tPenuh = $('#g-penuh');
  stage.appendChild(tPenuh); // di dalam panggung agar ikut tata letak overlay (di bawah HUD, kanan)
  // Masuk/keluar layar penuh tidak menyentak: panggung memudar masuk setelah ukuran berubah.
  const pudar = () => { if (!matchMedia('(prefers-reduced-motion: reduce)').matches && stage.animate) stage.animate([{ opacity: 0.25, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' }); };
  let autoPenuh = false;
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  const sedangPenuh = () => fsEl() === arena || arena.classList.contains('is-penuh');
  function syncPenuh() {
    const p = sedangPenuh();
    tPenuh.setAttribute('aria-pressed', String(p)); tPenuh.setAttribute('aria-label', p ? 'Keluar layar penuh' : 'Layar penuh');
    document.body.classList.toggle('is-penuh', p);
  }
  function masukPenuh() {
    const minta = arena.requestFullscreen || arena.webkitRequestFullscreen;
    if (minta) {
      try { const pr = minta.call(arena, { navigationUI: 'hide' }); if (pr && pr.catch) pr.catch(() => { arena.classList.add('is-penuh'); syncPenuh(); }); } catch (e) { arena.classList.add('is-penuh'); }
    } else { arena.classList.add('is-penuh'); pudar(); }
    syncPenuh();
  }
  function keluarPenuh() {
    arena.classList.remove('is-penuh');
    const k = document.exitFullscreen || document.webkitExitFullscreen;
    if (fsEl() && k) try { const pr = k.call(document); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
    syncPenuh();
  }
  tPenuh.addEventListener('click', (e) => { e.stopPropagation(); S.klik(); if (sedangPenuh()) keluarPenuh(); else masukPenuh(); });
  document.addEventListener('fullscreenchange', () => { syncPenuh(); pudar(); });
  document.addEventListener('webkitfullscreenchange', () => { syncPenuh(); pudar(); });
  arena.addEventListener('pointerup', (e) => {
    if (autoPenuh || !document.body.classList.contains('is-tanding') || sedangPenuh() || e.target.closest('button, a, .g-buat') || (!saya && !uji)) return;
    autoPenuh = true; masukPenuh();
  });

  /* ---------- riwayat match (tersimpan di HP; hasil tiap event: menang/kalah, tenaga, peringkat, hadiah Top) ---------- */
  const KUNCI_RIWAYAT = uji ? 'ycs_riwayat_uji' : 'ycs_riwayat';
  const HASIL = { menang: ['🏆', 'Bos tumbang!', false], monster_menang: ['💀', 'Raja Batu menang', true], habis: ['💨', 'Bos kabur (waktu habis)', true], kabur: ['💨', 'Bos kabur (waktu habis)', true] };
  const rp = (n) => 'Rp' + nf.format(n);
  function catatRiwayat(h) {
    if (!h || !h.id) return;
    const lama = baca(KUNCI_RIWAYAT, []), sudah = lama.find((x) => x.id === h.id);
    if (sudah && sudah.ikut && !h.ikut) return; // jangan timpa hasil yang lengkap dengan data kosong
    const list = lama.filter((x) => x.id !== h.id);
    list.push({ ...h, dicatat: now() });
    simpan(KUNCI_RIWAYAT, list.slice(-30));
    tampilRiwayat();
    if (h.top && !(sudah && sudah.top)) toast(`Kamu Top ${h.top.peringkat} kontributor! Hadiah ${rp(h.top.nominal)}.`);
  }
  function tampilRiwayat() {
    const list = baca(KUNCI_RIWAYAT, []).slice().reverse();
    const ikut = list.filter((x) => x.ikut);
    $('#g-riwayat-badge').textContent = `${list.length} match`;
    $('#g-riwayat-kosong').hidden = list.length > 0;
    $('#g-statistik').hidden = !list.length;
    $('#st-main').textContent = nf.format(ikut.length);
    $('#st-menang').textContent = nf.format(ikut.filter((x) => x.fase === 'menang').length);
    $('#st-kalah').textContent = nf.format(ikut.filter((x) => x.fase !== 'menang').length);
    const terbaik = ikut.map((x) => x.peringkat).filter(Boolean).sort((a, b) => a - b)[0];
    $('#st-terbaik').textContent = terbaik ? '#' + nf.format(terbaik) : '–';
    const e = (t) => String(t || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    $('#g-riwayat').innerHTML = list.map((x) => {
      const [ikon, judul, kalah] = HASIL[x.fase] || ['🎮', 'Event selesai', false];
      const waktu = x.mulai ? new Date(x.mulai).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) : '';
      const cap = [];
      if (x.top) cap.push(`<span class="is-top">🏆 Top ${x.top.peringkat} · ${rp(x.top.nominal)}</span>`);
      if (x.ikut) {
        cap.push(`<span>${nf.format(x.tenaga)} tenaga</span>`);
        if (x.peringkat) cap.push(`<span>Peringkat #${nf.format(x.peringkat)}${x.pemain ? ' dari ' + nf.format(x.pemain) : ''}</span>`);
        cap.push(`<span>${x.tumbang ? 'Karakter tumbang' : 'Karakter selamat'}</span>`);
        if (x.tiket) cap.push(`<span>Kode ${e(x.tiket)} ${x.fase === 'menang' ? 'sah' : 'hangus'}</span>`);
      } else cap.push('<span>Hanya menonton</span>');
      return `<li class="${kalah ? 'is-kalah' : ''}"><span class="g-hasil-ikon" aria-hidden="true">${ikon}</span><strong>${judul}${x.uji ? ' · uji' : ''}</strong><small>${e(waktu)}${x.live ? ' · ' + e(x.live) : ''}${x.levelMaks > 1 ? ` · level ${x.level}/${x.levelMaks}` : ''}</small><div class="g-capaian">${cap.join('')}</div></li>`;
    }).join('');
    // hasil match terakhir tampil di arena sampai event berikutnya dimulai
    const akhir = list[0], el = $('#g-hasil');
    if (akhir) {
      const [ikon, judul] = HASIL[akhir.fase] || ['🎮', 'Event selesai'];
      el.innerHTML = `${ikon} Match terakhir: <b>${judul}</b>` + (akhir.ikut ? ` · ${nf.format(akhir.tenaga)} tenaga${akhir.peringkat ? ` · #${nf.format(akhir.peringkat)}` : ''}${akhir.top ? ` · Top ${akhir.top.peringkat} (${rp(akhir.top.nominal)})` : ''}` : '');
      el.hidden = false;
    } else el.hidden = true;
  }
  tampilRiwayat();

  /* ---------- belum punya karakter: arahkan buat karakter dulu ---------- */
  // Muncul otomatis saat event berjalan (sekali, bisa ditutup "Nonton dulu") dan setiap kali arena diketuk tanpa karakter.
  let buatDitutup = false;
  function tampilBuat(paksa) {
    if (saya || uji) { $('#g-buat').hidden = true; return; }
    if (!paksa && buatDitutup) return;
    if (sedangPenuh()) keluarPenuh();
    $('#g-buat').hidden = false;
    $('#g-gabung').hidden = false;
    if (paksa && navigator.vibrate) try { navigator.vibrate(20); } catch (e) {}
  }
  $('#g-buat-nonton').addEventListener('click', () => { buatDitutup = true; $('#g-buat').hidden = true; toast('Mode nonton. Ketuk arena kapan saja untuk membuat karakter.'); });

  /* ---------- status bos & hitung mundur ---------- */
  let target = 0;
  async function muatStatus() {
    try {
      // Saat bertanding, arena (monster.js) sudah memegang status terbaru dari respons tap & pemantauannya sendiri,
      // jadi lobi tidak perlu meminta /api/monster lagi (dulu: 2 pemantau terpisah per HP).
      const sa = monApi && monApi.status;
      const [m, c] = await Promise.all([
        sa && sa.fase === 'tanding' ? Promise.resolve(sa) : ambilMonster(),
        cfg ? Promise.resolve(cfg) : fetch('/api/config').then((r) => r.json()),
      ]);
      stMon = m; cfg = c;
      if (c && Number.isFinite(c.hadiahHp)) ['#g-papan-hp', '#g-papan-hp2'].forEach((s) => { const el = document.querySelector(s); if (el) el.textContent = c.hadiahHp.toLocaleString('id-ID'); });
      akhiriEvent(m);
      tulisPapan();
      tampilKode();
    } catch (e) { /* biarkan status lama */ }
    tampilStatus();
  }
  function bosBerikut() {
    if (stMon && stMon.mulai && (stMon.fase === 'tunggu')) return Date.parse(stMon.mulai);
    const mc = cfg && cfg.monster;
    if (!mc || !mc.aktif) return 0;
    const menit = Number(mc.menit || 20) * 60000;
    if (mc.pemicu === 'jadwal' && mc.waktu) { const t = Date.parse(mc.waktu); return t > now() ? t : 0; }
    const l = (cfg.live || []).map((x) => Date.parse(x.mulai) - menit).filter((t) => t > now()).sort((a, b) => a - b)[0];
    return l || 0;
  }
  let pesanDitutup = '';
  document.addEventListener('click', (e) => { if (e.target.closest('.mon__tutup')) { pesanDitutup = stMon && stMon.id; if (sedangPenuh()) keluarPenuh(); tampilStatus(); } });
  function tampilStatus() {
    const f = stMon ? stMon.fase : '';
    const tanding = f === 'tanding';
    const selesai = ['menang', 'monster_menang', 'habis', 'kabur'].includes(f);
    // setelah pesan akhir event ditutup, kartu lobi (hasil match terakhir + hitung mundur event berikutnya) tampil lagi
    $('#g-tidur').hidden = tanding || (selesai && pesanDitutup !== (stMon && stMon.id));
    document.body.classList.toggle('is-tanding', tanding);
    if (tanding && !saya && !uji) tampilBuat(false); else if (!tanding) $('#g-buat').hidden = true;
    // 1 jam terakhir sebelum muncul: kartu menyusut agar retakan tanah di plaza terlihat
    document.body.classList.toggle('is-retak', f === 'tunggu' && !!stMon.mulai && Date.parse(stMon.mulai) - now() < 3600000);
    tPenuh.hidden = !tanding && !sedangPenuh();
    if (!tanding && !selesai && sedangPenuh()) keluarPenuh();
    target = bosBerikut();
    const badge = $('#g-status-badge'), judul = $('#g-status-judul'), sub = $('#g-status-sub');
    $('#g-ingat').hidden = !target;
    if (stMon && stMon.ujiSalah) { badge.textContent = 'Link uji berakhir'; judul.textContent = 'Mode uji sudah selesai'; sub.textContent = 'Minta link uji baru ke panitia, atau main latihan dulu.'; $('#g-hitung').hidden = true; $('#g-status-mulai').hidden = true; return; }
    if (target) { badge.textContent = document.body.classList.contains('is-retak') ? 'Tanah plaza mulai retak…' : f === 'tunggu' ? 'Segera muncul!' : 'Bos sedang tidur'; judul.textContent = 'Raja Batu muncul dalam'; sub.textContent = cfg && stMon && stMon.live ? `Sebelum live "${stMon.live.judul}". Siapkan jarimu!` : 'Bos muncul ±20 menit sebelum live. Sambil menunggu, latihan dulu!'; }
    else { badge.textContent = 'Bos sedang tidur'; judul.textContent = 'Jadwal Raja Batu segera diumumkan'; sub.textContent = 'Pantau saluran WhatsApp YCS. Sambil menunggu, latihan dulu!'; }
    $('#g-hitung').hidden = !target;
    // MRKT-138: jam mulai pasti (WIB) selalu ditampilkan, juga saat kartu menyusut (tanah retak)
    const mulai = $('#g-status-mulai');
    mulai.hidden = !target;
    if (target) mulai.innerHTML = `⏰ Mulai <b>${jamWib(target)}</b>`;
    tik();
  }
  function tik() {
    if (!target) return;
    const s = Math.max(0, Math.floor((target - now()) / 1000));
    const el = (u) => $(`[data-u="${u}"]`);
    el('j').textContent = pad(Math.floor(s / 3600)); el('m').textContent = pad(Math.floor((s % 3600) / 60)); el('d').textContent = pad(s % 60);
    if (s === 0) setTimeout(muatStatus, 1500);
  }
  setInterval(tik, 1000);
  muatStatus();
  // Lobi: cek status tiap 15 dtk (dulu 5 dtk = 720 request/jam per HP yang membuka /game/). Mendekati jadwal (≤ 2 menit)
  // dan saat bertanding tetap tiap 5 dtk; saat bertanding status diambil dari arena tanpa request baru.
  let cekTerakhir = 0;
  setInterval(() => {
    if (document.hidden) return;
    const dekat = (target && target - now() < 120000) || (stMon && stMon.fase === 'tanding');
    if (dekat || Date.now() - cekTerakhir >= 15000) { cekTerakhir = Date.now(); muatStatus(); }
  }, 5000);
  // Ingatkan: Google Kalender langsung / notifikasi Chrome / .ics (assets/js/pengingat.js)
  const PG = window.YCSPengingat;
  if (PG) PG.atur({ toast });
  $('#g-ingat').addEventListener('click', () => {
    if (!target || !PG) return;
    const nama = (stMon && stMon.nama) || 'Raja Batu';
    PG.buka({ kunci: 'bos-' + target, judul: `Lawan ${nama} - YCS 2026`, mulai: target, selesai: target + 20 * 60000, sebelum: 5,
      detail: `${nama} muncul di plaza festival. Kalahkan bareng-bareng dan dapat kode undian HP!`, url: location.origin + '/game/',
      notifJudul: `⚔️ ${nama} muncul 5 menit lagi!`, notifIsi: `Ayo lawan ${nama} bareng-bareng dan dapat kode undian HP. Ketuk untuk masuk arena.`,
      saatPilih: () => tandaiMisi('ingat') });
  });

  /* ---------- latihan ---------- */
  const latihan = window.YCSLatihan.buat($('#latihan'), {
    saatSelesai: () => { tandaiMisi('latihan'); },
    hadiahTop: () => (stMon && stMon.hadiahTop) || null,
    saatMisi: () => sorotMisi(),
    // Ajakan "Lawan Raja Batu asli": kembali ke lobi (status & hitung mundur bos), atau langsung arena bila sedang bertanding.
    saatAjak: () => { window.scrollTo({ top: 0, behavior: 'smooth' }); if (!(stMon && stMon.fase === 'tanding')) toast('Raja Batu asli muncul sebelum live. Pantau hitung mundurnya di sini!'); },
  });
  $('#g-latihan').addEventListener('click', () => { S.klik(); latihan.buka(); });
  $('#lt-bagi').addEventListener('click', () => bagikan(`Skorku ${$('#lt-skor').textContent} lawan Raja Batu di game YCS 2026. Berani tanding? Kalahkan bos asli sebelum live dan dapat kode undian HP:`, 'bagi'));
  if (qs.get('main') === 'latihan') setTimeout(() => latihan.buka(), 400);

  /* ---------- bagikan ---------- */
  async function bagikan(teks, misi) {
    const url = location.origin + '/game/?ref=ajak';
    try {
      if (navigator.share) await navigator.share({ title: 'Lawan Raja Batu · YCS 2026', text: teks, url });
      else { await navigator.clipboard.writeText(teks + ' ' + url); toast('Link disalin. Tempel di WA/IG temanmu!'); }
      if (misi) tandaiMisi(misi);
    } catch (e) { /* dibatalkan */ }
  }

  /* ---------- misi (hanya lencana; kode undian tetap dari event) ---------- */
  // Daftar misi diatur admin (GET /api/misi). jenis: gabung | latihan | ingat | bagi | link (selesai saat diklik).
  const IKON_MISI = { gabung: 'i-users', latihan: 'i-sword', ingat: 'i-bell', bagi: 'i-share', link: 'i-play' };
  const MISI_BAWAAN = [
    { id: 'gabung', jenis: 'gabung', judul: 'Gabung Festival Satu Kata', sub: 'Karaktermu ikut bertarung', link: '/#satu-kata' },
    { id: 'wa', jenis: 'link', judul: 'Ikuti saluran WhatsApp YCS', sub: 'Info bos & kode Dana Kaget', link: 'https://whatsapp.com/channel/0029Vb5vVIaId7nEqecJ1I1G' },
    { id: 'latihan', jenis: 'latihan', judul: 'Selesaikan 1 latihan', sub: 'Asah jari sebelum bos muncul' },
    { id: 'ingat', jenis: 'ingat', judul: 'Pasang pengingat bos', sub: 'Biar nggak ketinggalan' },
    { id: 'bagi', jenis: 'bagi', judul: 'Tantang teman', sub: 'Bagikan skor latihanmu' },
  ];
  const keMisi = (x) => ({ ...x, ikon: /whatsapp/.test(x.link || '') ? 'i-whatsapp' : IKON_MISI[x.jenis] || 'i-play',
    href: x.jenis === 'link' || x.jenis === 'gabung' ? x.link : '', cek: x.jenis === 'gabung' ? () => !!baca('ycs_fest') : null,
    subTampil: () => (x.jenis === 'latihan' && baca('ycs_latihan_best', 0) ? `${x.sub ? x.sub + ' · ' : ''}Rekor: ${nf.format(baca('ycs_latihan_best', 0))}` : x.sub || '') });
  let MISI = (baca('ycs_misi_daftar') || MISI_BAWAAN).map(keMisi);
  let hadiahMisi = baca('ycs_misi_hadiah'); // {mode, hariIni:[jenis], besok:[jenis], reset, perPeti} dari server
  fetch('/api/misi').then((r) => r.json()).then((d) => { if (d && d.ok && Array.isArray(d.misi) && d.misi.length) { simpan('ycs_misi_daftar', d.misi); MISI = d.misi.map(keMisi); if (d.hadiah) { hadiahMisi = d.hadiah; simpan('ycs_misi_hadiah', d.hadiah); } syncMisi(); } }).catch(() => {});
  // MRKT-120: misi yang sudah selesai tetap selesai (pindah ke "Misi selesai"); maks 5 misi per hari per akun,
  // sisanya lanjut besok; tiap 5 misi selesai = 1 potion. Server yang memutuskan (bekal), HP menyimpan salinan lokal.
  const hariWib = (ms) => new Date(ms + 7 * 3600e3).toISOString().slice(0, 10);
  const PER_PETI = 5, PER_HARI = 5, TAMPIL = 5;
  const GILIR = ['racun', 'petir', 'gempa'];
  const selesaiLokal = () => { const m = baca('ycs_misi', {}), out = {}; Object.keys(m).forEach((k) => { if (typeof m[k] === 'number' && m[k] > 1e12) out[k] = m[k]; }); return out; };
  // Gabungan selesai lokal + server (server menang: misi yang ia catat selalu dianggap selesai).
  function statusMisi() {
    const m = selesaiLokal(), b = monApi && monApi.bekal;
    if (b && Array.isArray(b.selesai)) b.selesai.forEach((id) => { if (!m[id]) m[id] = 1e12 + 1; });
    const h = hariWib(now());
    const lokalHariIni = Object.values(m).filter((t) => t > 1e12 + 1 && hariWib(t) === h).length;
    const hariIni = b && b.hari === h && typeof b.hariIni === 'number' ? Math.max(b.hariIni, Math.min(PER_HARI, lokalHariIni)) : lokalHariIni;
    const total = b && typeof b.totalSelesai === 'number' ? Math.max(b.totalSelesai, Object.keys(m).length) : Object.keys(m).length;
    return { m, hariIni: Math.min(PER_HARI, hariIni), total, penuh: hariIni >= PER_HARI };
  }
  function tandaiMisi(id) {
    const per = MISI.filter((q) => q.jenis === id && q.id !== id); // jenis bawaan (latihan, ingat, …) → semua misi jenis itu
    if (per.length) { per.forEach((q) => tandaiMisi(q.id)); if (!MISI.some((q) => q.id === id)) return; }
    const st = statusMisi(); if (st.m[id]) { syncMisi(); return; }
    if (st.penuh) { toast(`Sudah ${PER_HARI} misi hari ini. Lanjutkan misi berikutnya besok ya!`); return; }
    const m = selesaiLokal(); m[id] = now(); simpan('ycs_misi', m); syncMisi(id);
  }
  // Misi yang ditolak server (lewat batas harian) dihapus dari salinan lokal agar tampil lagi di "Misi tersedia".
  function misiDitolak(ids) { const m = selesaiLokal(); ids.forEach((id) => { delete m[id]; }); simpan('ycs_misi', m); syncMisi(); toast(`Batas ${PER_HARI} misi per hari tercapai. Sisanya bisa dikerjakan besok.`); }
  // Cadangan bila info server belum ada: hitung giliran dari nomor hari WIB (sama dengan server).
  function infoHadiah() {
    const b = monApi && monApi.bekal;
    if (b && b.hadiahHari) return { mode: b.mode, hariIni: b.hadiahHari, besok: b.besok, reset: b.reset };
    if (hadiahMisi && hadiahMisi.reset && hadiahMisi.reset > now()) return { ...hadiahMisi };
    const n = Math.floor((now() + 7 * 3600e3) / 86400e3);
    return { mode: 'gilir', hariIni: [GILIR[n % 3]], besok: [GILIR[(n + 1) % 3]], reset: (n + 1) * 86400e3 - 7 * 3600e3 };
  }
  const namaPot = (arr) => (arr || []).map((j) => (window.YCSPotion ? window.YCSPotion.DATA[j].nama : j)).join(' + ');
  const escM = (t) => String(t || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let halMisi = 0;
  function barisMisi(x, ok, baru, kunci) {
    const sub = x.subTampil();
    const aksi = ok ? '<span class="g-misi__stempel"><svg aria-hidden="true"><use href="#i-check"/></svg>Selesai</span>'
      : kunci ? '<span class="g-misi__kunci">Besok</span>'
        : x.href ? `<a class="btn btn--primary btn--sm g-misi__btn" href="${escM(x.href)}" data-misi="${escM(x.id)}"${x.href.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>Kerjakan<svg aria-hidden="true"><use href="#i-chevron"/></svg></a>`
          : `<button class="btn btn--primary btn--sm g-misi__btn" type="button" data-misi="${escM(x.id)}">Kerjakan<svg aria-hidden="true"><use href="#i-chevron"/></svg></button>`;
    return `<li class="${ok ? 'is-ok' : ''}${kunci ? ' is-kunci' : ''}${baru === x.id ? ' is-baru' : ''}"><span class="ico ${ok ? 'ico--dana' : 'ico--info'}" aria-hidden="true"><svg><use href="#${x.ikon}"/></svg></span><span class="menu-list__txt"><strong>${escM(x.judul)}</strong><small>${escM(sub)}</small></span>${aksi}</li>`;
  }
  function syncMisi(baru) {
    // misi bawaan yang terpenuhi otomatis (mis. sudah gabung festival) dicatat selesai, tetap dalam batas harian
    let ubah = false;
    MISI.forEach((x) => { const st = statusMisi(); if (x.cek && x.cek() && !st.m[x.id] && !st.penuh) { const m = selesaiLokal(); m[x.id] = now(); simpan('ycs_misi', m); ubah = true; } });
    const st = statusMisi(), m = st.m;
    const belum = MISI.filter((x) => !m[x.id]), sudah = MISI.filter((x) => m[x.id]);
    const menuju = st.total % PER_PETI;
    const H = infoHadiah(), P = window.YCSPotion;
    $('#g-misi-n').textContent = `Hari ini ${st.hariIni}/${PER_HARI}`;
    $('#g-misi-meter').setAttribute('aria-valuemax', String(PER_PETI));
    $('#g-misi-meter').setAttribute('aria-valuenow', String(menuju));
    $('#g-misi-fill').style.width = (menuju / PER_PETI * 100) + '%';
    if (P && H.hariIni && H.hariIni.length) $('#g-peti-ikon').innerHTML = P.ikon(H.hariIni[H.hariIni.length - 1]);
    const jam = Math.max(0, Math.ceil((H.reset - now()) / 3600e3));
    $('#g-peti-judul').textContent = `${menuju}/${PER_PETI} misi → 1 potion ${namaPot(H.hariIni)}`;
    $('#g-peti-sub').textContent = (st.penuh ? `Kuota ${PER_HARI} misi hari ini sudah habis. Lanjut besok${jam ? ` (±${jam} jam lagi)` : ''}. ` : `Maks ${PER_HARI} misi per hari; sisanya lanjut besok. `)
      + (H.mode === 'gilir' ? `Jenis potion bergilir tiap hari (besok: ${namaPot(H.besok)}).` : H.mode === 'semua' ? 'Hadiah: 1 Racun + 1 Gempa + 1 Petir.' : 'Hadiah tetap dari panitia.');
    const gl = $('#g-gilir');
    gl.hidden = H.mode !== 'gilir' || !P;
    if (!gl.hidden) {
      const n0 = Math.floor((now() + 7 * 3600e3) / 86400e3);
      gl.innerHTML = [0, 1, 2].map((d) => { const j = GILIR[(n0 + d) % 3]; return `<li class="${d ? '' : 'is-hari-ini'}">${P.ikon(j)}<strong>${P.DATA[j].nama}</strong><small>${d === 0 ? 'Hari ini' : d === 1 ? 'Besok' : 'Lusa'}</small></li>`; }).join('');
    }
    if (ubah || baru) monApi && monApi.syncBekal && monApi.syncBekal();
    // Misi tersedia: TAMPIL misi per halaman, tombol "Ganti misi" memuat misi lain yang belum dikerjakan.
    const hal = Math.max(1, Math.ceil(belum.length / TAMPIL));
    if (halMisi >= hal) halMisi = 0;
    const tampil = belum.slice(halMisi * TAMPIL, halMisi * TAMPIL + TAMPIL);
    $('#g-misi-sisa').textContent = belum.length ? `${belum.length} misi` : '';
    $('#g-misi-ganti').hidden = belum.length <= TAMPIL;
    $('#g-misi-kuota').hidden = !st.penuh || !belum.length;
    $('#g-misi').innerHTML = tampil.map((x) => barisMisi(x, false, baru, st.penuh)).join('')
      || `<li class="g-misi__kosong"><span class="menu-list__txt"><strong>Semua misi selesai! 🎉</strong><small>Tunggu misi baru dari panitia.</small></span></li>`;
    $('#g-misi-selesai-wrap').hidden = !sudah.length;
    $('#g-misi-selesai-n').textContent = sudah.length;
    $('#g-misi-selesai').innerHTML = sudah.slice().sort((p, q) => (m[q.id] || 0) - (m[p.id] || 0)).map((x) => barisMisi(x, true, baru, false)).join('');
    if (baru && !st.penuh) { S.aman(); toast(menuju ? `Misi selesai! ${PER_PETI - menuju} misi lagi untuk 1 potion.` : 'Misi selesai! 5 misi = 1 potion masuk tas 🎉'); }
    else if (baru) { S.aman(); toast(`Misi selesai! Kuota ${PER_HARI} misi hari ini habis, lanjut besok.`); }
    tulisBekal(monApi && monApi.bekal);
  }
  $('#g-misi-ganti').addEventListener('click', () => { halMisi++; S.klik && S.klik(); syncMisi(); });
  $('#g-misi').addEventListener('click', (e) => {
    const b = e.target.closest('[data-misi]'); if (!b) return;
    const id = b.dataset.misi, x = MISI.find((q) => q.id === id) || {};
    if (statusMisi().penuh) { e.preventDefault(); toast(`Sudah ${PER_HARI} misi hari ini. Lanjutkan besok ya!`); return; }
    if (x.jenis === 'link') setTimeout(() => tandaiMisi(id), 400);
    if (x.jenis === 'latihan') latihan.buka();
    if (x.jenis === 'ingat') { if (target) $('#g-ingat').click(); else toast('Jadwal bos belum diumumkan. Coba lagi nanti.'); }
    if (x.jenis === 'bagi') bagikan('Main game Lawan Raja Batu di YCS 2026, kalahkan bos sebelum live dan dapat kode undian HP:', id);
  });
  /* ---------- tas pejuang: nyawa & potion (jumlah dari server) ---------- */
  // Potion baru masuk tas → animasi: botol muncul di tengah layar, lalu terbang ke slot tas, baru angkanya bertambah.
  let bekalLalu = null; const tahanAngka = {};
  const geraknyaKurangi = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function animasiKlaim(jenis, lama, baru) {
    const P = window.YCSPotion, d = P.DATA[jenis];
    tahanAngka[jenis] = lama;
    const slot = () => $(`#g-tas-pot [data-jenis="${jenis}"]`);
    const selesai = () => {
      delete tahanAngka[jenis];
      tulisBekal(monApi && monApi.bekal);
      const li = slot(); if (li) { li.style.setProperty('--c', d.warna); li.classList.remove('is-terima'); void li.offsetWidth; li.classList.add('is-terima'); }
    };
    if (geraknyaKurangi() || document.hidden) { selesai(); return; }
    const el = document.createElement('div');
    el.className = 'pot-klaim'; el.style.setProperty('--c', d.warna);
    const percik = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2, r = 70 + (i % 3) * 22; return `<i class="pot-klaim__percik" style="--x:${Math.round(Math.cos(a) * r)}px;--y:${Math.round(Math.sin(a) * r)}px;animation-delay:${0.25 + (i % 4) * 0.05}s"></i>`; }).join('');
    el.innerHTML = `<div class="pot-klaim__latar"></div><div class="pot-klaim__isi"><div class="pot-klaim__botol"><span class="pot-klaim__sinar"></span><span class="pot-klaim__cincin"></span><span class="pot-klaim__cincin"></span>${percik}${P.ikon(jenis)}</div><p class="pot-klaim__teks">+${baru - lama} Potion ${d.nama}!<small>Hadiah 5 misi masuk tas pejuang</small></p></div>`;
    document.body.appendChild(el);
    S.aman();
    const li = slot(); if (li) li.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      // terbang ke slot tas (posisi slot dibaca saat ini, sesudah gulir)
      const botol = el.querySelector('.pot-klaim__botol svg'), tuju = slot();
      el.classList.add('is-terbang');
      if (botol && tuju && botol.animate) {
        const a = botol.getBoundingClientRect(), t = (tuju.querySelector('svg') || tuju).getBoundingClientRect();
        const dx = t.left + t.width / 2 - (a.left + a.width / 2), dy = t.top + t.height / 2 - (a.top + a.height / 2), sk = Math.max(0.3, t.width / a.width);
        botol.style.animation = 'none';
        botol.animate([{ transform: 'translate(0,0) scale(1) rotate(0)' }, { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 60}px) scale(${(1 + sk) / 2}) rotate(-12deg)`, offset: 0.5 }, { transform: `translate(${dx}px, ${dy}px) scale(${sk}) rotate(0)` }], { duration: 650, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' })
          .finished.then(() => { el.remove(); selesai(); });
      } else { el.remove(); selesai(); }
    }, 1600);
  }
  function tulisBekal(b) {
    const P = window.YCSPotion; if (!P) return;
    if (b && b.sisa) {
      if (bekalLalu) P.URUT.forEach((j) => { const lama = bekalLalu[j] || 0, baru = b.sisa[j] || 0; if (baru > lama && tahanAngka[j] == null) animasiKlaim(j, lama, baru); });
      bekalLalu = { ...b.sisa };
    }
    const hp = (b && b.hpMaks) || 5;
    $('#g-tas-nyawa').innerHTML = Array.from({ length: hp }, () => '<svg aria-hidden="true"><use href="#i-heart"/></svg>').join('') + `<span>Nyawa ${hp}</span>`;
    $('#g-tas-nyawa').setAttribute('aria-label', `Nyawa karakter ${hp}`);
    $('#g-tas-pot').innerHTML = P.URUT.map((j) => { const n = tahanAngka[j] != null ? tahanAngka[j] : b && b.sisa ? b.sisa[j] || 0 : 0, d = P.DATA[j];
      return `<li data-jenis="${j}" class="${n ? '' : 'is-kosong'}">${P.ikon(j)}<b>x${n}</b><strong>${d.nama}</strong><small>= ${d.tap} tap</small></li>`; }).join('');
    const idt = baca('ycs_identitas');
    $('#g-tas-info').textContent = !(idt && (idt.email || idt.wa)) && !uji ? 'Gabung Festival Satu Kata dulu supaya potion bisa diklaim ke karaktermu.'
      : b && b.sisa && Object.values(b.sisa).some(Boolean) ? 'Potion siap dipakai saat Raja Batu muncul. Ketuk botolnya di sisi kiri arena.' : 'Belum punya potion. Selesaikan 5 misi di bawah untuk dapat 1 potion.';
  }
  function sorotMisi() { const el = $('#misi'); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.remove('is-sorot'); void el.offsetWidth; el.classList.add('is-sorot'); } }
  syncMisi();
  tulisBekal(null);
  setInterval(() => { if (!document.hidden) { syncMisi(); tampilKode(); } }, 60000); // lewat 00.00 WIB → kuota harian baru

  /* ---------- papan hadiah (nominal Top dari pengaturan admin monster_hadiah_top) ---------- */
  function tulisPapan() {
    const h = (stMon && stMon.hadiahTop) || [100000, 50000, 50000];
    const jt = stMon && stMon.juaraTop && stMon.juaraTop.top ? stMon.juaraTop.top : [];
    const juara = (i) => jt.find((x) => x.peringkat === i + 1);
    const ada = jt.length > 0;
    $('#g-lb-sub').textContent = ada ? `Juara event terakhir${stMon.juaraTop.t ? ' · ' + new Date(stMon.juaraTop.t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' }) : ''}. Rebut kursinya di event berikutnya! Syarat: Raja Batu harus kalah.` : 'Hadiah langsung tanpa undian, syaratnya Raja Batu harus kalah. Kursinya masih kosong!';
    const kartu = (n, i) => {
      const j = juara(i), nama = j ? esc(j.nama) : 'Bisa kamu!';
      return `<li class="is-${i + 1}"><span class="g-podium__ava">${i === 0 ? '<span class="g-podium__mahkota" aria-hidden="true">👑</span>' : ''}${j ? esc(String(j.nama).trim().charAt(0).toUpperCase()) : '?'}</span>`
        + `<span class="g-podium__nama${j ? '' : ' is-kosong'}">${nama}</span><span class="g-podium__hit">${j ? nf.format(j.tenaga) + ' hit' : 'Peringkat ' + (i + 1)}</span>`
        + `<b class="g-podium__duit">Rp${nf.format(n)}</b><span class="g-podium__tangga" aria-hidden="true">${i + 1}</span><span class="sr-only">Top ${i + 1}</span></li>`;
    };
    $('#g-papan-top').innerHTML = h.slice(0, 3).map(kartu).join('');
    const lain = h.slice(3);
    $('#g-papan-lain').hidden = !lain.length;
    $('#g-papan-lain').innerHTML = lain.map((n, k) => { const i = k + 3, j = juara(i); return `<li><b>${i + 1}</b><span>${j ? esc(j.nama) : `Top ${i + 1} kontributor`}</span><b>Rp${nf.format(n)}</b></li>`; }).join('');
  }

  /* ---------- tanda ! "Cara dapat HP" (papan hadiah & Top kontributor) ---------- */
  const dlgCara = $('#g-cara');
  function bukaCara(bagian) {
    S.klik();
    if (dlgCara.showModal) { if (!dlgCara.open) dlgCara.showModal(); } else dlgCara.setAttribute('open', '');
    if (bagian === 'top') { const el = $('#g-cara-top'); el.scrollIntoView({ block: 'nearest' }); el.classList.remove('is-sorot'); void el.offsetWidth; el.classList.add('is-sorot'); el.focus({ preventScroll: true }); }
    else dlgCara.scrollTop = 0;
  }
  const tutupCara = () => { if (dlgCara.close) dlgCara.close(); else dlgCara.removeAttribute('open'); };
  $$('[data-cara]').forEach((b) => b.addEventListener('click', () => bukaCara(b.dataset.cara)));
  dlgCara.addEventListener('click', (e) => {
    if (e.target === dlgCara || e.target.closest('[data-tutup]')) { tutupCara(); return; }
    const ke = e.target.closest('[data-cara-ke]'); if (!ke) return;
    tutupCara();
    if (ke.dataset.caraKe === 'latihan') latihan.buka(); else sorotTiket();
  });

  /* ---------- pemenang ---------- */
  async function muatJuara() {
    try {
      const d = await (await fetch('/api/pemenang')).json();
      const list = (d && d.pemenang) || [];
      cocokkanPemenang(list);
      $('#g-juara-kosong').hidden = list.length > 0;
      $('#g-juara').innerHTML = list.slice(0, 10).map((p) => `<li><span class="g-juara__ava">${String(p.nama || '?').trim().charAt(0).replace(/[<&]/g, '')}</span><span class="menu-list__txt"><strong>${String(p.nama || '').replace(/[<&]/g, '')}</strong><small>${String(p.provinsi || '').replace(/[<&]/g, '')}${p.tiket ? ' · kode ' + String(p.tiket).replace(/[<&]/g, '') : ''}</small></span><span class="badge badge--sun">${String(p.hadiah || 'Hadiah').replace(/[<&]/g, '')}</span></li>`).join('');
    } catch (e) { /* kosong */ }
  }
  tulisPapan();
  muatJuara();
  setInterval(() => { if (!document.hidden) muatJuara(); }, 60000);
})();
