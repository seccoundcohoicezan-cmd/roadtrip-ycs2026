/* Halaman /kartu-misi/ (MRKT-124): peserta lolos mencari namanya, masuk pertama kali dengan sandi awal template (MRKT-138), lalu
   langsung diminta membuat sandi pribadi yang mudah diingat (sandi awal tidak berlaku lagi). Setelah itu mencatat stempel yang
   sudah diberikan Kakak Pembimbing. Perangkat hanya menyimpan token sesi (bukan PIN/sandi). */
(() => {
  'use strict';
  const {$, toast, post, nf} = window.YCS;
  const API = '/api/kartu-misi', KUNCI = 'ycs_kartu_misi';
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const PESAN = {pin_salah: 'Sandi salah. Masuk pertama kali? Pakai sandi awal dari panitia.', sandi_salah: 'Sandi salah. Lupa? Minta panitia reset, lalu masuk lagi dengan sandi awal.', sandi_lemah: 'Sandi minimal 6 karakter.', sandi_template: 'Sandi baru harus berbeda dari sandi awal dari panitia.', sesi_habis: 'Sesi berakhir. Silakan masuk lagi.', perlu_sandi: 'Buat sandi pribadi dulu.', terlalu_banyak: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.', tidak_ditemukan: 'Data peserta tidak ditemukan. Hubungi panitia.', terkunci: 'Pencatatan stempel sedang dikunci panitia.', validation: 'Data tidak valid.', connection: 'Koneksi bermasalah. Coba lagi.'};
  let data = null, pilihan = null, sesi = null, timer = 0;

  async function muat() {
    const d = await (await fetch(API, {cache: 'no-cache', headers: {Accept: 'application/json'}})).json();
    if (!d.ok) throw new Error(d.error);
    data = d;
    renderPapan();
    return d;
  }
  let papanSemua = false;
  function renderPapan() {
    const ada = data.peserta.filter((p) => p.stempel).length;
    $('#papan-ringkas').textContent = ada ? `${nf.format(ada)} dari ${nf.format(data.peserta.length)} peserta sudah mengumpulkan stempel.` : `${nf.format(data.peserta.length)} peserta siap berburu stempel.`;
    const r = window.YCSKartuMisi.papan($('#papan'), {peserta: data.peserta, saya: sesi && sesi.kode, semua: papanSemua, maks: data.misi.length * data.maksTingkat});
    $('#papan-semua').hidden = !r.lebih;
    $('#papan-semua').textContent = papanSemua ? 'Tampilkan 10 besar' : `Lihat semua (${nf.format(r.ada)})`;
    $('#papan-waktu').textContent = 'Live · ' + new Date(data.diperbarui).toLocaleTimeString('id-ID', {hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta'}) + ' WIB';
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
  const simpanSesi = () => { try { localStorage.setItem(KUNCI, JSON.stringify({kode: sesi.kode, token: sesi.token})); } catch (e) {} };
  const hapusSesi = () => { try { localStorage.removeItem(KUNCI); } catch (e) {} };
  // Setelah masuk: belum punya sandi pribadi → wajib buat dulu; sudah → buka kartu.
  function lanjut(d, kode) {
    sesi = {kode, token: d.token, kunci: d.kunci, peserta: d.peserta};
    simpanSesi();
    if (d.perluSandi) return mintaSandi(true);
    tampilKartu(d.peserta);
    clearInterval(timer); timer = setInterval(segarkan, 60000);
  }
  async function masuk(kode, kredensial, diam) {
    const d = await post(API, {aksi: 'masuk', kode, ...kredensial});
    if (!d.ok) {
      if (diam) { hapusSesi(); return false; }
      $('#pin-status').textContent = PESAN[d.error] || 'Gagal masuk. Coba lagi.';
      $('#pin').setAttribute('aria-invalid', 'true');
      return false;
    }
    lanjut(d, kode);
    return true;
  }
  function mintaSandi(wajib) {
    $('#v-kartu').hidden = true; $('#v-masuk').hidden = false;
    $('#langkah-cari').hidden = true; $('#f-pin').hidden = true; $('#f-sandi').hidden = false;
    $('#masuk-judul').textContent = wajib ? 'Satu langkah lagi' : 'Ganti sandi';
    $('#sandi-sub').textContent = wajib ? `Halo ${sesi.peserta.nama.split(/\s+/)[0]}! Sekarang ganti sandi awal dengan sandi baru yang mudah kamu ingat. Setelah ini sandi awal tidak berlaku lagi.` : 'Sandi lama langsung tidak berlaku setelah sandi baru disimpan.';
    $('#sandi-batal').hidden = wajib;
    $('#sandi-baru').value = ''; $('#sandi-ulang').value = '';
    $('#sandi-status').textContent = 'Contoh: gabungan nama panggilan + angka favorit. Jangan beri tahu siapa pun.';
    $('#sandi-baru').focus();
  }
  function tutupSandi() { $('#f-sandi').hidden = true; $('#masuk-judul').textContent = 'Masuk ke kartu misimu'; }
  // Muat ulang data publik (peringkat, status kunci) tanpa mengganggu yang sedang mengetuk.
  async function segarkan() {
    if (!sesi || document.hidden || !$('#v-kartu').offsetParent) return;
    const d = await post(API, {aksi: 'masuk', kode: sesi.kode, token: sesi.token});
    if (!d.ok) { if (d.error === 'sesi_habis') keluar('Sesi berakhir (sandi diganti/di-reset). Silakan masuk lagi.'); return; }
    try { await muat(); } catch (e) {}
    sesi.kunci = d.kunci;
    tampilKartu(d.peserta);
  }
  // MRKT-141: centang / lepas satu tingkat secara bebas (tidak harus berurutan).
  async function ubah(misi, tingkat, centang, tombol) {
    if (!sesi) return;
    tombol.setAttribute('aria-busy', 'true');
    const d = await post(API, {aksi: 'simpan', kode: sesi.kode, token: sesi.token, misi, tingkat, centang});
    tombol.removeAttribute('aria-busy');
    if (!d.ok) {
      if (d.error === 'terkunci') { sesi.kunci = true; tampilKartu(sesi.peserta); }
      if (d.error === 'perlu_sandi') return mintaSandi(true);
      if (d.error === 'sesi_habis') return keluar(PESAN.sesi_habis);
      toast(PESAN[d.error] || 'Gagal menyimpan. Coba lagi.');
      return;
    }
    // peringkat terbaru di papan ikut diperbarui (data publik di-cache ±15 dtk, jadi pakai respons simpan untuk diri sendiri)
    const i = data.peserta.findIndex((x) => x.kode === d.peserta.kode);
    if (i >= 0) data.peserta[i] = d.peserta;
    data.peserta.sort((a, b) => b.stempel - a.stempel || (a.peringkat || 1e9) - (b.peringkat || 1e9));
    tampilKartu(d.peserta, centang ? {misi, ke: tingkat} : null);
    const m = data.misi[misi];
    toast(centang ? `Stempel ${m.judul} Tingkat ${tingkat} tercatat! +${data.poinStempel} poin` : `Stempel ${m.judul} Tingkat ${tingkat} dibatalkan (−${data.poinStempel} poin).`);
  }
  function keluar(pesan) {
    clearInterval(timer); sesi = null; hapusSesi();
    tutupSandi();
    $('#v-kartu').hidden = true; $('#v-masuk').hidden = false; kembaliCari(); renderPapan();
    if (pesan) toast(pesan);
  }

  $('#cari').addEventListener('input', cari);
  $('#papan-semua').addEventListener('click', () => { papanSemua = !papanSemua; renderPapan(); });
  // papan ikut segar tiap menit walau belum masuk
  setInterval(() => { if (!document.hidden && !sesi) muat().catch(() => {}); }, 60000);
  $('#cari-hasil').addEventListener('click', (e) => { const b = e.target.closest('[data-kode]'); if (b) pilih(b.dataset.kode); });
  $('#pin-ganti').addEventListener('click', kembaliCari);
  $('#pin').addEventListener('input', () => { $('#pin').removeAttribute('aria-invalid'); });
  $('#pin-lihat').addEventListener('change', (e) => { $('#pin').type = e.target.checked ? 'text' : 'password'; });
  $('#sandi-lihat').addEventListener('change', (e) => { $('#sandi-baru').type = $('#sandi-ulang').type = e.target.checked ? 'text' : 'password'; });
  $('#f-pin').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = $('#pin').value;
    if (pin.trim().length < 6) { $('#pin-status').textContent = 'Masukkan sandimu (minimal 6 karakter).'; return; }
    const b = $('#pin-masuk'); b.disabled = true;
    try { await masuk(pilihan.kode, {pin}); } finally { b.disabled = false; }
  });
  $('#f-sandi').addEventListener('submit', async (e) => {
    e.preventDefault();
    const baru = $('#sandi-baru').value, st = $('#sandi-status');
    if (baru.length < 6 || !baru.trim()) { st.textContent = PESAN.sandi_lemah; $('#sandi-baru').focus(); return; }
    if (baru !== $('#sandi-ulang').value) { st.textContent = 'Kedua sandi tidak sama. Ketik ulang.'; $('#sandi-ulang').focus(); return; }
    const b = $('#sandi-simpan'); b.disabled = true;
    const d = await post(API, {aksi: 'sandi', kode: sesi.kode, token: sesi.token, sandiBaru: baru});
    b.disabled = false;
    if (!d.ok) { if (d.error === 'sesi_habis') return keluar(PESAN.sesi_habis); st.textContent = PESAN[d.error] || 'Gagal menyimpan sandi. Coba lagi.'; return; }
    tutupSandi();
    lanjut(d, sesi.kode);
    toast('Sandi tersimpan! Mulai sekarang masuk pakai sandi ini.');
  });
  $('#sandi-batal').addEventListener('click', () => { tutupSandi(); tampilKartu(sesi.peserta); });
  $('#ganti-sandi').addEventListener('click', () => mintaSandi(false));
  $('#keluar').addEventListener('click', () => keluar());

  (async () => {
    try { await muat(); } catch (e) { $('#cari-info').textContent = 'Gagal memuat daftar peserta. Muat ulang halaman.'; return; }
    $('#cari-info').textContent = data.peserta.length ? `${nf.format(data.peserta.length)} peserta terdaftar. Ketik minimal 3 huruf.` : 'Daftar peserta lolos belum diunggah panitia.';
    let simpanan = null; try { simpanan = JSON.parse(localStorage.getItem(KUNCI) || 'null'); } catch (e) {}
    // simpanan lama (versi awal menyimpan PIN) tetap bisa dipakai sekali untuk masuk lalu diarahkan membuat sandi
    if (simpanan && simpanan.kode && (simpanan.token || simpanan.pin) && await masuk(simpanan.kode, simpanan.token ? {token: simpanan.token} : {pin: simpanan.pin}, true)) return;
    const qs = new URLSearchParams(location.search).get('kode');
    if (qs) pilih(qs.toLowerCase());
  })();
})();
