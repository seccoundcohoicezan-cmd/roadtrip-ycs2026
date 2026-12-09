# Pakai: python3 tools/gen-hias-dana.py <referensi.png> assets/img/dana
"""Hiasan kartu "Isi Festival Satu Kata dulu" dari referensi desain panitia (MRKT-120).
Kiri: maskot + bunga + ombak; kanan: pura + bunga + ombak. Tepi dalam dipudarkan agar menyatu dengan latar CSS."""
import sys
from PIL import Image
ref = Image.open(sys.argv[1]).convert('RGB')
out = sys.argv[2]
KX0, KY0, KX1, KY1 = 38, 36, 1468, 992          # bagian dalam kartu referensi
kartu = ref.crop((KX0, KY0, KX1, KY1))
W, H = kartu.size


def pudar(im, kiri=None, kanan=None, atas=None, bawah=None):
    """Alpha 0 → 1 di sepanjang tepi tertentu (lebar dalam piksel)."""
    im = im.convert('RGBA')
    w, h = im.size
    a = Image.new('L', (w, h), 255)
    p = a.load()
    for y in range(h):
        for x in range(w):
            f = 1.0
            if kiri: f = min(f, x / kiri)
            if kanan: f = min(f, (w - 1 - x) / kanan)
            if atas: f = min(f, y / atas)
            if bawah: f = min(f, (h - 1 - y) / bawah)
            f = max(0.0, min(1.0, f))
            p[x, y] = int(255 * (f * f * (3 - 2 * f)))  # smoothstep
    im.putalpha(a)
    return im


def simpan(im, nama, lebar):
    for w in lebar:
        h = round(im.height * w / im.width)
        r = im.resize((w, h), Image.LANCZOS)
        r.save(f'{out}/{nama}-{w}.webp', quality=82, method=6)
        print(nama, w, h)


# kiri: maskot (x 0..400), mulai sedikit di bawah atas agar sinar langit dari CSS; pudar ke kanan & atas
kiri = kartu.crop((0, 120, 292, H))
simpan(pudar(kiri, kanan=70, atas=90), 'fest-kiri', [150, 292])
# kanan: pura, di bawah tombol ✕ referensi (y > 170); pudar ke kiri & atas
kanan = kartu.crop((1136, 150, W, H))
simpan(pudar(kanan, kiri=60, atas=90), 'fest-kanan', [148, 294])
