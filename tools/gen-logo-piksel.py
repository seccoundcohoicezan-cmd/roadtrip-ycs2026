"""Logo YCS 2026 versi piksel (MRKT-118) untuk kartu Festival 1 Kata.

Logo resmi diperkecil ke grid piksel, warnanya dikunci ke palet logo (biru, biru tua, oranye, kuning),
lalu diberi garis tepi putih + bayangan navy ala stiker pixel-art agar terbaca di latar biru.
Hasil disimpan kecil (1 px = 1 "piksel"); kartu memperbesarnya dengan imageSmoothingEnabled=false.

  python3 tools/gen-logo-piksel.py
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets/img/logo/ycs2026-logo-192.png'
SRC_IKON = ROOT / 'assets/img/logo/ycs2026-ikon-512.png'
OUT = ROOT / 'assets/img/logo/ycs2026-logo-piksel.png'
OUT_IKON = ROOT / 'assets/img/logo/ycs2026-ikon-piksel.png'

PALET = [(31, 74, 204), (20, 48, 150), (255, 160, 20), (255, 201, 60), (240, 120, 10)]
PUTIH = (255, 255, 255, 255)
NAVY = (6, 24, 64, 255)


def terdekat(c):
    return min(PALET, key=lambda p: sum((a - b) ** 2 for a, b in zip(p, c)))


def pikselkan(src, lebar, out, tepi=1):
    im = Image.open(src).convert('RGBA')
    tinggi = round(im.height * lebar / im.width)
    kecil = im.resize((lebar, tinggi), Image.LANCZOS)
    pad = tepi + 2
    W, H = lebar + pad * 2, tinggi + pad * 2
    isi = {}
    for y in range(tinggi):
        for x in range(lebar):
            r, g, b, a = kecil.getpixel((x, y))
            if a >= 110:
                isi[(x + pad, y + pad)] = terdekat((r, g, b)) + (255,)
    hasil = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    # garis putih (tebal `tepi`) lalu bayangan navy 1 px ke kanan-bawah
    putih = set()
    for (x, y) in isi:
        for dy in range(-tepi, tepi + 1):
            for dx in range(-tepi, tepi + 1):
                if abs(dx) + abs(dy) <= tepi + (1 if tepi > 1 else 0):
                    putih.add((x + dx, y + dy))
    for (x, y) in putih:
        for dx, dy in ((1, 1), (0, 1), (1, 0)):
            p = (x + dx, y + dy)
            if 0 <= p[0] < W and 0 <= p[1] < H:
                hasil.putpixel(p, NAVY)
    for p in putih:
        if 0 <= p[0] < W and 0 <= p[1] < H:
            hasil.putpixel(p, PUTIH)
    for p, c in isi.items():
        hasil.putpixel(p, c)
    hasil.save(out, optimize=True)
    print(out.relative_to(ROOT), hasil.size)


pikselkan(SRC, 112, OUT, tepi=2)
pikselkan(SRC_IKON, 44, OUT_IKON, tepi=1)
