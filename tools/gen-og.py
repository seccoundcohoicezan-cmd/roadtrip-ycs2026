"""Gambar pratinjau link (Open Graph) 1200x630 JPG untuk WhatsApp/Facebook/X (MRKT-120).

WhatsApp paling andal dengan JPG kecil (< 300 KB) di domain yang sama, jadi pratinjau dibuat dari aset situs.
Pakai: python3 tools/gen-og.py [path-font-PlusJakartaSans-variable.ttf]
Hasil: assets/img/share/ycs2026-og.jpg, assets/img/share/game-og.jpg
"""
import os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = lambda *p: os.path.join(ROOT, *p)
FONT = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/.fonts/PlusJakartaSans[wght].ttf')
W, H = 1200, 630
NAVY = (6, 24, 64)
SUN = (255, 201, 60)


def font(size, gaya='ExtraBold'):
    f = ImageFont.truetype(FONT, size)
    try:
        f.set_variation_by_name(gaya)
    except Exception:
        pass
    return f


def latar(path, fokus_x=0.5):
    im = Image.open(path).convert('RGB')
    k = max(W / im.width, H / im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    x = round((im.width - W) * fokus_x)
    y = round((im.height - H) / 2)
    return im.crop((x, y, x + W, y + H))


def gradien_kiri(im, lebar=0.78, kuat=235):
    g = Image.new('L', (W, 1))
    for x in range(W):
        t = max(0.0, 1 - x / (W * lebar))
        g.putpixel((x, 0), int(kuat * min(1, t * 1.35)))
    g = g.resize((W, H))
    lapis = Image.new('RGB', (W, H), NAVY)
    return Image.composite(lapis, im, g)


def teks_baris(d, xy, teks, f, isi, maks_lebar, jarak=1.15):
    """Tulis teks dengan pemenggalan kata; kembalikan y berikutnya."""
    x, y = xy
    kata, baris = teks.split(), ''
    out = []
    for k in kata:
        coba = (baris + ' ' + k).strip()
        if d.textlength(coba, font=f) <= maks_lebar:
            baris = coba
        else:
            out.append(baris); baris = k
    out.append(baris)
    for b in out:
        d.text((x, y), b, font=f, fill=isi)
        y += round(f.size * jarak)
    return y


def pil(d, xy, teks, f, latar_pil, isi):
    x, y = xy
    w = d.textlength(teks, font=f)
    d.rounded_rectangle((x, y, x + w + 36, y + f.size + 22), radius=(f.size + 22) // 2, fill=latar_pil)
    d.text((x + 18, y + 9), teks, font=f, fill=isi)
    return y + f.size + 22


def papan_logo(im, xy, gambar, tinggi):
    """Logo di atas papan putih bersudut bulat + bayangan halus."""
    lg = Image.open(gambar).convert('RGBA')
    k = tinggi / max(lg.size)
    lg = lg.resize((round(lg.width * k), round(lg.height * k)), Image.LANCZOS)
    sisi = tinggi + 28
    papan = Image.new('RGBA', (sisi, sisi), (0, 0, 0, 0))
    ImageDraw.Draw(papan).rounded_rectangle((0, 0, sisi - 1, sisi - 1), radius=28, fill=(255, 255, 255, 255))
    papan.alpha_composite(lg, ((sisi - lg.width) // 2, (sisi - lg.height) // 2))
    bayang = Image.new('RGBA', papan.size, (0, 0, 0, 0))
    ImageDraw.Draw(bayang).rounded_rectangle((0, 0, sisi - 1, sisi - 1), radius=28, fill=(0, 0, 0, 110))
    bayang = bayang.filter(ImageFilter.GaussianBlur(10))
    im.paste(bayang, (xy[0] + 4, xy[1] + 8), bayang)
    im.paste(papan, xy, papan)
    return xy[0] + sisi


def logo(im, xy, tinggi):
    """Logo YCS 2026 + logo penyelenggara (Universitas STEKOM)."""
    x = papan_logo(im, xy, A('assets/img/logo/ycs2026-ikon-512.png'), tinggi)
    papan_logo(im, (x + 18, xy[1]), A('assets/img/logo/stekom-emblem-192.webp'), tinggi - 6)


def simpan(im, nama):
    os.makedirs(A('assets/img/share'), exist_ok=True)
    p = A('assets/img/share', nama)
    im.save(p, 'JPEG', quality=84, optimize=True, progressive=True)
    print(p, os.path.getsize(p) // 1024, 'KB')


def beranda():
    im = gradien_kiri(latar(A('assets/img/ycs-busana-bali-1600.webp'), 0.25), 0.72, 240)
    logo(im, (64, 58), 92)
    d = ImageDraw.Draw(im)
    y = pil(d, (64, 214), '23 DES 2026 – 2 JAN 2027 · BALI', font(22, 'Bold'), SUN, NAVY)
    y = teks_baris(d, (64, y + 22), 'Youth Character Summit 2026', font(64), (255, 255, 255), 700, 1.08)
    y = teks_baris(d, (64, y + 6), 'Karakter Kuat. Langkah ke Bali.', font(34, 'Bold'), SUN, 700)
    teks_baris(d, (64, y + 14), 'Ikuti live, kirim Satu Kata untuk Indonesia, klaim Dana Kaget & lawan Raja Batu.', font(25, 'Medium'), (220, 230, 250), 640, 1.35)
    d.text((64, H - 64), 'ycs.topstar.id', font=font(26, 'Bold'), fill=(255, 255, 255))
    simpan(im, 'ycs2026-og.jpg')


def game():
    im = Image.new('RGB', (W, H), NAVY)
    bg = gradien_kiri(latar(A('assets/img/festival/latar-900.webp') if os.path.exists(A('assets/img/festival/latar-900.webp')) else A('assets/img/bali/bg-uludanu2-1440.webp'), 0.5), 1.0, 250)
    im.paste(bg)
    raja = Image.open(A('assets/img/monster/raja-potret.webp')).convert('RGBA')
    k = 600 / raja.height
    raja = raja.resize((round(raja.width * k), 600), Image.LANCZOS)
    im.paste(raja, (W - raja.width + 40, H - 600), raja)
    logo(im, (64, 58), 92)
    d = ImageDraw.Draw(im)
    y = pil(d, (64, 214), 'GAME YCS 2026 · GRATIS', font(22, 'Bold'), SUN, NAVY)
    y = teks_baris(d, (64, y + 22), 'Lawan Raja Batu bareng ribuan pelajar!', font(58), (255, 255, 255), 640, 1.08)
    teks_baris(d, (64, y + 12), 'Kalahkan bos sebelum live, dapat kode undian, menangkan HP saat live.', font(26, 'Medium'), (220, 230, 250), 600, 1.35)
    d.text((64, H - 64), 'ycs.topstar.id/game', font=font(26, 'Bold'), fill=(255, 255, 255))
    simpan(im, 'game-og.jpg')


if __name__ == '__main__':
    beranda()
    game()
