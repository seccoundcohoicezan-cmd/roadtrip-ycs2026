#!/usr/bin/env bash
# Cache-busting saat deploy: tambahkan ?v=<versi> ke setiap CSS/JS lokal di HTML,
# agar browser & Cloudflare langsung memakai versi baru (nama file aset tidak berganti antar-deploy).
# Pakai: deploy/versi-aset.sh <versi>   (dijalankan di salinan kerja CI, bukan di-commit)
set -euo pipefail
v="${1:?versi wajib, mis. 8 karakter commit}"
find . -name '*.html' -not -path './design/*' -not -path './node_modules/*' -not -path './.git/*' -print0 \
  | xargs -0 sed -i -E "s#((href|src)=\"/?assets/(css|js)/[^\"?]+\.(css|js))\"#\1?v=${v}\"#g"
# Skrip yang dimuat dari JS (mis. 'assets/js/kartu.js' di index.html, MRKT-118) juga diberi versi.
find . -name '*.html' -not -path './design/*' -not -path './node_modules/*' -not -path './.git/*' -print0 \
  | xargs -0 sed -i -E "s#'(/?assets/js/[^'?]+\.js)'#'\1?v=${v}'#g"
echo "versi aset: ${v} ($(grep -rhoE '\?v='"${v}" --include=*.html . | wc -l) referensi)"
