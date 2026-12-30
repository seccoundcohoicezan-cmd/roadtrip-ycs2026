/* Kartu Misi (MRKT-124): tampilan kartu misi peserta — dipakai modal finalis di beranda (lihat saja) dan halaman
   /kartu-misi/ (peserta mencatat stempelnya). Data dari GET /api/kartu-misi: {misi[], peserta[{s[10], poin, stempel, peringkat}]}.
   window.YCSKartuMisi.render(el, {misi, peserta, total, edit, onUbah(misiIdx, tingkat 1–3, centang, tombol)})
   MRKT-141: tingkat dicentang bebas (tidak harus berurutan). peserta.b[i] = bitmask tingkat (bit 0 = Tingkat 1);
   data lama tanpa `b` dibaca berurutan dari s[i]. */
(() => {
  'use strict';
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const nf = new Intl.NumberFormat('id-ID');
  const MAKS = 3;
  const maskMisi = (p, i) => (p.b ? (p.b[i] | 0) : (1 << Math.min(MAKS, p.s[i] | 0)) - 1);

  function stempel(n, aktif, baru) {
    return `<span class="km-stp${aktif ? ' is-on' : ''}${baru ? ' is-baru' : ''}" aria-hidden="true">${aktif ? `<span class="km-stp__in"><b>✓</b><small>T${n}</small></span>` : `<span class="km-stp__no">${n}</span>`}</span>`;
  }
  function kepala(p, total, maksStempel) {
    const persen = Math.round(p.stempel / maksStempel * 100);
    return `<header class="km-kepala">
      <div class="km-kepala__judul"><span class="km-kepala__label">Kartu Misi · YCS 2026</span><strong>${esc(p.nama)}</strong><small>${esc([p.sekolah, p.kota, p.provinsi].filter(Boolean).join(' · '))}</small></div>
      <div class="km-skor">
        <div class="km-skor__poin"><b>${nf.format(p.poin)}</b><small>poin</small></div>
        <div class="km-skor__isi"><span><b>${p.stempel}</b>/${maksStempel} stempel</span><span>${p.peringkat ? `Peringkat <b>#${p.peringkat}</b>${total ? ` dari ${nf.format(total)}` : ''}` : 'Belum ada stempel'}</span></div>
      </div>
      <div class="km-bar" role="progressbar" aria-label="Progres stempel" aria-valuemin="0" aria-valuemax="${maksStempel}" aria-valuenow="${p.stempel}"><span style="width:${persen}%"></span></div>
    </header>`;
  }
  function petak(m, i, mask, o) {
    const nilai = [0, 1, 2].filter((k) => mask & (1 << k)).length;
    const tuntas = nilai >= MAKS;
    const tingkat = m.tingkat.map((t, k) => {
      const on = !!(mask & (1 << k));
      if (o.edit) {
        // ketuk = centang / lepas tingkat itu saja; tingkat lain tidak ikut berubah
        return `<li><button type="button" class="km-tk${on ? ' is-on' : ''}" data-misi="${i}" data-tingkat="${k + 1}" aria-pressed="${on}"><span class="km-tk__cek" aria-hidden="true">${on ? '✓' : k + 1}</span><span><small>Tingkat ${k + 1}</small>${esc(t)}</span></button></li>`;
      }
      return `<li class="km-tk${on ? ' is-on' : ''}"><span class="km-tk__cek" aria-hidden="true">${on ? '✓' : k + 1}</span><span><small>Tingkat ${k + 1}</small>${esc(t)}<span class="visually-hidden">${on ? ' — sudah' : ' — belum'}</span></span></li>`;
    }).join('');
    const info = [m.waktu, m.tempat].filter(Boolean).join(' · ');
    return `<li class="km-petak${tuntas ? ' is-tuntas' : ''}${nilai ? ' is-mulai' : ''}">
      <details${o.edit || o.buka === i ? ' open' : ''}>
        <summary>
          <span class="km-petak__judul">${esc(m.judul)}</span>
          <span class="km-petak__ikon" aria-hidden="true">${m.ikon}</span>
          <span class="km-petak__stp">${[1, 2, 3].map((n) => stempel(n, !!(mask & (1 << (n - 1))), o.baru && o.baru.misi === i && o.baru.ke === n)).join('')}</span>
          <span class="visually-hidden">${nilai} dari 3 stempel</span>
          ${tuntas ? '<span class="km-petak__pita">★ Tuntas</span>' : ''}
        </summary>
        <div class="km-petak__rinci"><p class="km-petak__nama">Misi ${i + 1}. ${esc(m.nama)}</p>${info ? `<p class="km-petak__info">${esc(info)}</p>` : ''}${m.ket ? `<p class="km-petak__info">${esc(m.ket)}</p>` : ''}<ul class="km-tingkat">${tingkat}</ul></div>
      </details>
    </li>`;
  }
  function render(el, o) {
    const p = o.peserta, maksStempel = o.misi.length * MAKS;
    el.innerHTML = `<article class="km${o.edit ? ' km--edit' : ''}">${kepala(p, o.total, maksStempel)}
      <ol class="km-grid">${o.misi.map((m, i) => petak(m, i, maskMisi(p, i), o)).join('')}</ol>
      <p class="km-catatan">1 stempel = 10 poin · maks 3 stempel per misi · tingkat boleh dicentang dalam urutan apa pun (Tingkat 3 dulu juga boleh).</p>
    </article>`;
    if (o.edit && o.onUbah) el.querySelectorAll('button[data-misi]').forEach((b) => b.addEventListener('click', () => o.onUbah(Number(b.dataset.misi), Number(b.dataset.tingkat), b.getAttribute('aria-pressed') !== 'true', b)));
  }
  /* ---------- Papan poin ala leaderboard: podium 3 besar + daftar peringkat + posisi saya ---------- */
  const inisial = (n) => String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const pendek = (n) => String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).join(' ');
  // Thumbnail ringan seperti kartu finalis di beranda (foto asli bisa MB-an).
  function fotoKecil(u) {
    const m = /^https:\/\/events\.stekom\.ac\.id\/api\/media\/(\d+)\/view/.exec(u || '');
    if (m) return '/assets/img/finalis/' + m[1] + '.webp';
    const g = /^(https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]+)(?:=[\w-]*)?$/.exec(u || '');
    return g ? g[1] + '=w160-rw' : u;
  }
  const avatar = (p, cls) => `<span class="lb-av ${cls || ''}" aria-hidden="true"><span>${esc(inisial(p.nama))}</span>${p.foto ? `<img src="${esc(fotoKecil(p.foto))}" data-asli="${esc(p.foto)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}</span>`;
  const MEDALI = ['emas', 'perak', 'perunggu'];
  function podium(top) {
    const kursi = [1, 0, 2].map((i) => {
      const p = top[i], kelas = 'lb-kursi lb-kursi--' + MEDALI[i];
      if (!p) return `<li class="${kelas} is-kosong"><span class="lb-av lb-av--besar" aria-hidden="true"><span>?</span></span><span class="lb-kursi__nama">Kursi kosong</span><span class="lb-kursi__poin">– poin</span><span class="lb-kursi__balok"><b>${i + 1}</b></span></li>`;
      return `<li class="${kelas}${p.saya ? ' is-saya' : ''}">${i === 0 ? '<span class="lb-mahkota" aria-hidden="true">👑</span>' : ''}${avatar(p, 'lb-av--besar')}<span class="lb-kursi__nama" title="${esc(p.nama)}">${esc(pendek(p.nama))}${p.saya ? ' <em>(kamu)</em>' : ''}</span><span class="lb-kursi__poin"><b>${nf.format(p.poin)}</b> poin</span><span class="lb-kursi__balok"><b>${p.peringkat}</b><small>${p.stempel} stempel</small></span><span class="visually-hidden">Peringkat ${p.peringkat}: ${esc(p.nama)}, ${p.poin} poin</span></li>`;
    }).join('');
    return `<ol class="lb-podium" aria-label="Tiga besar">${kursi}</ol>`;
  }
  function baris(p, maks) {
    const persen = Math.round(p.stempel / maks * 100);
    return `<li class="lb-baris${p.saya ? ' is-saya' : ''}"><span class="lb-no">${p.peringkat || '–'}</span>${avatar(p)}<span class="lb-baris__isi"><strong>${esc(p.nama)}${p.saya ? ' <em>(kamu)</em>' : ''}</strong><small>${esc(p.sekolah)}</small><span class="lb-mini" aria-hidden="true"><span style="width:${persen}%"></span></span></span><span class="lb-poin"><b>${nf.format(p.poin)}</b><small>${p.stempel}/${maks}</small></span></li>`;
  }
  // o: {peserta (urut peringkat), saya: kode|null, semua: bool, maks: 30}
  function papan(el, o) {
    const maks = o.maks || 30;
    const ada = o.peserta.filter((p) => p.stempel).map((p) => ({...p, saya: p.kode === o.saya}));
    const saya = o.saya ? (ada.find((p) => p.saya) || null) : null;
    const top = ada.slice(0, 3), sisa = ada.slice(3, o.semua ? ada.length : 10);
    let catatan = '';
    if (o.saya && saya) {
      const atas = ada[ada.indexOf(saya) - 1];
      catatan = saya.peringkat === 1 ? '🔥 Kamu memimpin! Pertahankan posisimu.' : atas ? `Kamu peringkat <b>#${saya.peringkat}</b> · butuh <b>${nf.format(atas.poin - saya.poin + 10)} poin</b> lagi untuk menyalip ${esc(pendek(atas.nama))}.` : '';
    } else if (o.saya) catatan = 'Catat stempel pertamamu untuk masuk papan!';
    const luar = saya && !top.includes(saya) && !sisa.includes(saya);
    el.innerHTML = `<div class="lb">
      ${podium(top)}
      ${ada.length ? '' : '<p class="lb-kosong">Belum ada stempel tercatat.<br><b>Jadilah yang pertama naik podium!</b></p>'}
      ${sisa.length ? `<ol class="lb-daftar" start="4">${sisa.map((p) => baris(p, maks)).join('')}</ol>` : ''}
      ${luar ? `<div class="lb-pisah" aria-hidden="true">• • •</div><ol class="lb-daftar">${baris(saya, maks)}</ol>` : ''}
      ${catatan ? `<p class="lb-catatan">${catatan}</p>` : ''}
    </div>`;
    el.querySelectorAll('.lb-av img').forEach((img) => { img.onerror = () => { if (img.dataset.asli && img.src !== img.dataset.asli) img.src = img.dataset.asli; else img.remove(); }; });
    return {ada: ada.length, lebih: ada.length > 10};
  }

  // Ringkasan mini untuk kartu daftar finalis: "120 poin".
  const ringkas = (p) => (p && p.stempel ? `<span class="km-badge" title="${p.stempel} stempel kartu misi"><span aria-hidden="true">★</span> ${nf.format(p.poin)} poin</span>` : '');
  window.YCSKartuMisi = {render, ringkas, papan, MAKS, maskMisi};
})();
