/* Kartu Misi (MRKT-124): tampilan kartu misi peserta — dipakai modal finalis di beranda (lihat saja) dan halaman
   /kartu-misi/ (peserta mencatat stempelnya). Data dari GET /api/kartu-misi: {misi[], peserta[{s[10], poin, stempel, peringkat}]}.
   window.YCSKartuMisi.render(el, {misi, peserta, total, edit, onUbah(misiIdx, stempelBaru)}) */
(() => {
  'use strict';
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const nf = new Intl.NumberFormat('id-ID');
  const MAKS = 3;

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
  function petak(m, i, nilai, o) {
    const tuntas = nilai >= MAKS;
    const tingkat = m.tingkat.map((t, k) => {
      const on = k < nilai;
      if (o.edit) {
        const ke = on && k === nilai - 1 ? k : k + 1; // ketuk tingkat tertinggi yang sudah ada = batalkan; lainnya = isi sampai tingkat itu
        return `<li><button type="button" class="km-tk${on ? ' is-on' : ''}" data-misi="${i}" data-ke="${ke}" aria-pressed="${on}"><span class="km-tk__cek" aria-hidden="true">${on ? '✓' : k + 1}</span><span><small>Tingkat ${k + 1}</small>${esc(t)}</span></button></li>`;
      }
      return `<li class="km-tk${on ? ' is-on' : ''}"><span class="km-tk__cek" aria-hidden="true">${on ? '✓' : k + 1}</span><span><small>Tingkat ${k + 1}</small>${esc(t)}<span class="visually-hidden">${on ? ' — sudah' : ' — belum'}</span></span></li>`;
    }).join('');
    const info = [m.waktu, m.tempat].filter(Boolean).join(' · ');
    return `<li class="km-petak${tuntas ? ' is-tuntas' : ''}${nilai ? ' is-mulai' : ''}">
      <details${o.edit || o.buka === i ? ' open' : ''}>
        <summary>
          <span class="km-petak__judul">${esc(m.judul)}</span>
          <span class="km-petak__ikon" aria-hidden="true">${m.ikon}</span>
          <span class="km-petak__stp">${[1, 2, 3].map((n) => stempel(n, n <= nilai, o.baru && o.baru.misi === i && o.baru.ke === n)).join('')}</span>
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
      <ol class="km-grid">${o.misi.map((m, i) => petak(m, i, p.s[i] || 0, o)).join('')}</ol>
      <p class="km-catatan">1 stempel = 10 poin · maks 3 stempel per misi · stempel diberikan Kakak Pembimbing berurutan dari Tingkat 1.</p>
    </article>`;
    if (o.edit && o.onUbah) el.querySelectorAll('button[data-misi]').forEach((b) => b.addEventListener('click', () => o.onUbah(Number(b.dataset.misi), Number(b.dataset.ke), b)));
  }
  // Ringkasan mini untuk kartu daftar finalis: "120 poin".
  const ringkas = (p) => (p && p.stempel ? `<span class="km-badge" title="${p.stempel} stempel kartu misi"><span aria-hidden="true">★</span> ${nf.format(p.poin)} poin</span>` : '');
  window.YCSKartuMisi = {render, ringkas, MAKS};
})();
