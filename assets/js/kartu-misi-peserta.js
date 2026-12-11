/* Halaman /kartu-misi/ (MRKT-124): peserta lolos mencari namanya, masuk dengan PIN dari panitia, lalu mencatat
   stempel yang sudah diberikan Kakak Pembimbing. PIN disimpan di perangkat ini agar tidak perlu diketik ulang. */
(() => {
  'use strict';
  const {$, toast, post, nf} = window.YCS;
  const API = '/api/kartu-misi', KUNCI = 'ycs_kartu_misi';
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const PESAN = {pin_salah: 'PIN salah. Periksa lagi huruf & angkanya.', terlalu_banyak: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.', tidak_ditemukan: 'Data peserta tidak ditemukan. Hubungi panitia.', terkunci: 'Pencatatan stempel sedang dikunci panitia.', validation: 'Data tidak valid.', connection: 'Koneksi bermasalah. Coba lagi.'};
  let data = null, pilihan = null, sesi = null, timer = 0;

  async function muat() {
    const d = await (await fetch(API, {cache: 'no-cache', headers: {Accept: 'application/json'}})).json();
    if (!d.ok) throw new Error(d.error);
    data = d;
    renderPapan();
    return d;
  }
  function renderPapan() {
    const top = data.peserta.filter((p) => p.stempel).slice(0, 10);
    $('#papan-ringkas').textContent = `${nf.format(data.peserta.filter((p) => p.stempel).length)} dari ${nf.format(data.peserta.length)} peserta sudah punya stempel.`;
    $('#papan').innerHTML = top.map((p) => `<li class="${sesi && sesi.kode === p.kode ? 'is-saya' : ''}"><span class="no">${p.peringkat}</span><span><strong>${esc(p.nama)}</strong><small>${esc(p.sekolah)} · ${p.stempel} stempel</small></span><b>${nf.format(p.poin)}</b></li>`).join('')
      || '<li><span class="no">–</span><span><strong>Belum ada stempel tercatat</strong><small>Jadilah yang pertama!</small></span><b>0</b></li>';
  }
  function cari() {
    const q = norm($('#cari').value);
    const hasil = q.length < 3 ? [] : data.peserta.filter((x) => norm(x.nama + ' ' + x.sekolah + ' ' + x.kota).includes(q)).slice(0, 20);
    $('#cari-hasil').innerHTML = hasil.map((x) => `<li><button type="button" data-kode="${esc(x.kode)}"><span><strong>${esc(x.nama)}</strong><small>${esc(x.sekolah)}${x.kota ? ' · ' + esc(x.kota) : ''}</small></span><span aria-hidden="true">›</span></button></li>`).join('')
      || (q.length >= 3 ? '<li class="small muted">Nama tidak ditemukan. Coba ketik sebagian nama atau nama sekolah, atau hubungi panitia.</li>' : '');
  }
  function pilih(kode) {
    pilihan = data.peserta.find((p) => p.kode === kode);
    if (!pilihan) return;
    $('#langkah-cari').hidden = true; $('#f-pin').hidden = false;
    $('#pin-nama').textContent = pilihan.nama;
    $('#pin-sekolah').textContent = [pilihan.sekolah, pilihan.kota].filter(Boolean).join(' · ');
    $('#pin').value = ''; $('#pin').focus();
  }
  function kembaliCari() {
    pilihan = null; $('#f-pin').hidden = true; $('#langkah-cari').hidden = false; $('#cari').focus();
  }

  function tampilKartu(peserta, baru) {
    sesi.peserta = peserta;
    $('#v-masuk').hidden = true; $('#v-kartu').hidden = false;
    $('#kartu-kunci').hidden = !sesi.kunci;
    const total = data ? data.peserta.filter((x) => x.stempel).length : null;
    window.YCSKartuMisi.render($('#kartu'), {misi: data.misi, peserta, total: total || null, edit: !sesi.kunci, baru, onUbah: ubah});
    renderPapan();
  }
  async function masuk(kode, pin, diam) {
    const d = await post(API, {aksi: 'masuk', kode, pin});
    if (!d.ok) {
      if (diam) { try { localStorage.removeItem(KUNCI); } catch (e) {} return false; }
      $('#pin-status').textContent = PESAN[d.error] || 'Gagal masuk. Coba lagi.';
      $('#pin').setAttribute('aria-invalid', 'true');
      return false;
    }
    sesi = {kode, pin, kunci: d.kunci};
    try { localStorage.setItem(KUNCI, JSON.stringify({kode, pin})); } catch (e) {}
    tampilKartu(d.peserta);
    clearInterval(timer); timer = setInterval(segarkan, 60000);
    return true;
  }
  // Muat ulang data publik (peringkat, status kunci) tanpa mengganggu yang sedang mengetuk.
  async function segarkan() {
    if (!sesi || document.hidden) return;
    const d = await post(API, {aksi: 'masuk', kode: sesi.kode, pin: sesi.pin});
    if (!d.ok) return;
    try { await muat(); } catch (e) {}
    sesi.kunci = d.kunci;
    tampilKartu(d.peserta);
  }
  async function ubah(misi, ke, tombol) {
    if (!sesi) return;
    const lama = sesi.peserta.s[misi];
    tombol.setAttribute('aria-busy', 'true');
    const d = await post(API, {aksi: 'simpan', kode: sesi.kode, pin: sesi.pin, misi, stempel: ke});
    tombol.removeAttribute('aria-busy');
    if (!d.ok) {
      if (d.error === 'terkunci') { sesi.kunci = true; tampilKartu(sesi.peserta); }
      toast(PESAN[d.error] || 'Gagal menyimpan. Coba lagi.');
      return;
    }
    // peringkat terbaru di papan ikut diperbarui (data publik di-cache ±15 dtk, jadi pakai respons simpan untuk diri sendiri)
    const i = data.peserta.findIndex((x) => x.kode === d.peserta.kode);
    if (i >= 0) data.peserta[i] = d.peserta;
    data.peserta.sort((a, b) => b.stempel - a.stempel || (a.peringkat || 1e9) - (b.peringkat || 1e9));
    tampilKartu(d.peserta, ke > lama ? {misi, ke} : null);
    const m = data.misi[misi];
    toast(ke > lama ? `Stempel ${m.judul} Tingkat ${ke} tercatat! +${(ke - lama) * data.poinStempel} poin` : `Stempel ${m.judul} dikurangi jadi ${ke}.`);
  }

  $('#cari').addEventListener('input', cari);
  $('#cari-hasil').addEventListener('click', (e) => { const b = e.target.closest('[data-kode]'); if (b) pilih(b.dataset.kode); });
  $('#pin-ganti').addEventListener('click', kembaliCari);
  $('#pin').addEventListener('input', () => { $('#pin').value = $('#pin').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); $('#pin').removeAttribute('aria-invalid'); });
  $('#f-pin').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = $('#pin').value.trim();
    if (pin.length !== 6) { $('#pin-status').textContent = 'PIN terdiri dari 6 huruf/angka.'; return; }
    const b = $('#pin-masuk'); b.disabled = true;
    try { await masuk(pilihan.kode, pin); } finally { b.disabled = false; }
  });
  $('#keluar').addEventListener('click', () => {
    clearInterval(timer); sesi = null;
    try { localStorage.removeItem(KUNCI); } catch (e) {}
    $('#v-kartu').hidden = true; $('#v-masuk').hidden = false; kembaliCari(); renderPapan();
  });

  (async () => {
    try { await muat(); } catch (e) { $('#cari-info').textContent = 'Gagal memuat daftar peserta. Muat ulang halaman.'; return; }
    $('#cari-info').textContent = data.peserta.length ? `${nf.format(data.peserta.length)} peserta terdaftar. Ketik minimal 3 huruf.` : 'Daftar peserta lolos belum diunggah panitia.';
    let simpanan = null; try { simpanan = JSON.parse(localStorage.getItem(KUNCI) || 'null'); } catch (e) {}
    if (simpanan && simpanan.kode && await masuk(simpanan.kode, simpanan.pin, true)) return;
    const qs = new URLSearchParams(location.search).get('kode');
    if (qs) pilih(qs.toLowerCase());
  })();
})();
