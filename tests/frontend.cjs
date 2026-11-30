// Uji konfigurasi frontend (assets/js/ycs-config.js): jalur langsung ke backend hanya dari domain resmi.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const kode = fs.readFileSync(__dirname + '/../assets/js/ycs-config.js', 'utf8');
const jalankan = (hostname) => { const w = {location: {hostname}}; w.window = w; vm.runInNewContext(kode, w); return w; };

test('ycs-config: URL backend langsung hanya untuk domain resmi', () => {
  const api = jalankan('ycs.topstar.id').YCS_ENV.apiLangsung;
  for (const h of ['ycs.topstar.id', 'roadtrip-ycs2026.vercel.app', 'ycs.stekom.ac.id']) assert.equal(jalankan(h).YCS_API_LANGSUNG('/api/monster'), api + '/api/monster', h);
  for (const h of ['localhost', '127.0.0.1', 'roadtrip-ycs2026-git-x.vercel.app', 'stekom.ac.id', 'ycs.topstar.id.jahat.com', 'jahatstekom.ac.id']) assert.equal(jalankan(h).YCS_API_LANGSUNG('/api/monster'), '', h);
});
