#!/usr/bin/env python3
"""Buat thumbnail WebP (lebar 400 px) untuk foto finalis yang tersimpan di events.stekom.ac.id.

Foto asli di sana bisa 0,3–5 MB per orang; beranda memakai assets/img/finalis/<id>.webp (±20 KB) dan
otomatis kembali ke foto asli bila thumbnail belum ada. Jalankan ulang setiap ada finalis/foto baru:

    pip install pillow
    python3 tools/thumb-finalis.py            # dari root repo; lalu commit assets/img/finalis/
"""
import io, json, os, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'img', 'finalis')
UA = {'User-Agent': 'Mozilla/5.0 (thumb-finalis)'}


def ambil(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()


def buat(mid):
    tujuan = os.path.join(OUT, mid + '.webp')
    if os.path.exists(tujuan):
        return mid, 'ada'
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(ambil(f'https://events.stekom.ac.id/api/media/{mid}/view')))).convert('RGB')
    im.thumbnail((400, 800), Image.LANCZOS)
    im.save(tujuan, 'WEBP', quality=72, method=6)
    return mid, f'{os.path.getsize(tujuan) // 1024} KB'


def main():
    os.makedirs(OUT, exist_ok=True)
    data = json.loads(ambil(sys.argv[1] if len(sys.argv) > 1 else 'https://ycs.topstar.id/api/reveal'))
    ids = sorted({m.group(1) for f in data.get('finalis', []) for m in [re.search(r'events\.stekom\.ac\.id/api/media/(\d+)/view', f.get('foto') or '')] if m})
    with ThreadPoolExecutor(4) as ex:
        for mid, hasil in ex.map(buat, ids):
            print(mid, hasil)
    print(f'{len(ids)} foto finalis diperiksa → {OUT}')


if __name__ == '__main__':
    main()
