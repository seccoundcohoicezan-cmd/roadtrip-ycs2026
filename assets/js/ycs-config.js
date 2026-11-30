/* Konfigurasi lingkungan frontend YCS 2026 — SATU-SATUNYA tempat alamat backend & domain resmi.
   Ganti domain backend / tambah domain web cukup di sini (server: env ALLOWED_ORIGINS; nginx: deploy/cloudpanel/nginx-ycs.conf). */
(function () {
  var env = {
    // Backend (server data YCS, Dokploy). Dipanggil langsung dari browser untuk lalu lintas berat (Lawan Monster).
    apiLangsung: 'https://api-ycs.topstar.id',
    // Domain web resmi yang diizinkan CORS backend. Di domain lain (preview, lokal) semua lewat /api relatif.
    domainResmi: ['ycs.topstar.id', 'roadtrip-ycs2026.vercel.app', '*.stekom.ac.id'],
  };
  var cocok = function (host, pola) { return pola.charAt(0) === '*' ? host.slice(-(pola.length - 1)) === pola.slice(1) && host.length > pola.length - 1 : host === pola; };
  var resmi = env.domainResmi.some(function (p) { return cocok(location.hostname, p); });
  window.YCS_ENV = env;
  // URL langsung ke backend untuk path tertentu, atau '' bila halaman tidak dibuka dari domain resmi.
  window.YCS_API_LANGSUNG = function (path) { return resmi ? env.apiLangsung + path : ''; };
})();
