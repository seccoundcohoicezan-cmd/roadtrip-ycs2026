"""Pasang blok meta pratinjau link (Open Graph + Twitter) yang seragam di halaman publik (MRKT-120).

WhatsApp mengikuti og:url dan butuh og:image JPG yang bisa diunduh langsung (tanpa redirect, < 300 KB).
Pakai: python3 tools/og-meta.py   (aman dijalankan berulang: blok lama diganti)
"""
import os, re, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITUS = 'https://ycs.topstar.id'
GAMBAR = {'umum': '/assets/img/share/ycs2026-og.jpg', 'game': '/assets/img/share/game-og.jpg'}
ALT = {'umum': 'Youth Character Summit 2026 — delegasi pelajar se-Indonesia berbusana adat Bali', 'game': 'Raja Batu, bos game Lawan Raja Batu YCS 2026'}
HALAMAN = [
    # (file, path, judul, deskripsi, gambar)
    ('index.html', '/', 'Youth Character Summit 2026 — Karakter Kuat. Langkah ke Bali.',
     '150 delegasi pelajar se-Indonesia ke Bali, 23 Des 2026 – 2 Jan 2027. Ikuti live, kirim Satu Kata untuk Indonesia, klaim Dana Kaget, dan lawan Raja Batu.', 'umum'),
    ('game/index.html', '/game/', 'Lawan Raja Batu — game YCS 2026, peluang dapat HP!',
     'Tap bareng ribuan pelajar, kalahkan Raja Batu sebelum live, dapat kode undian, dan menangkan HP saat diundi di live. Gratis!', 'game'),
    ('klaim/index.html', '/klaim/', 'Belum lolos? Klaim tiket wildcard YCS 2026',
     'Aktifkan kode wildcard dari email panitia dan amankan prioritasmu di event YCS berikutnya.', 'umum'),
    ('survei/index.html', '/survei/', 'Ke mana YCS berikutnya? Kamu yang tentukan!',
     'Survei 1 menit: pilih destinasi dan kegiatan impianmu untuk perjalanan karakter berikutnya.', 'umum'),
    ('privasi/index.html', '/privasi/', 'Kebijakan Privasi YCS 2026',
     'Data apa yang dikumpulkan situs Youth Character Summit 2026, untuk apa, dan cara meminta penghapusan data.', 'umum'),
    ('dana-kaget/index.html', '/dana-kaget/', 'Klaim Dana Kaget YCS 2026',
     'Punya kode Dana Kaget dari live YCS? Masukkan kodenya dan klaim saldo DANA-mu sekarang.', 'umum'),
    ('duta/index.html', '/duta/', 'Gabung Festival Satu Kata — YCS 2026',
     'Kirim satu kata harapanmu untuk Indonesia dan hidup sebagai warga Festival YCS 2026 bersama ribuan pelajar.', 'umum'),
    ('harapan/index.html', '/harapan/', 'Festival Satu Kata — YCS 2026',
     'Setiap warga adalah satu pelajar yang mengirim kata harapan untuk Indonesia. Lihat festivalnya!', 'umum'),
]
MULAI, AKHIR = '  <!-- pratinjau link (tools/og-meta.py) -->', '  <!-- /pratinjau link -->'


def blok(path, judul, desk, g):
    e = lambda s: html.escape(s, quote=True)
    url, img = SITUS + path, SITUS + GAMBAR[g]
    baris = [
        MULAI,
        f'  <meta property="og:type" content="website">',
        f'  <meta property="og:site_name" content="Youth Character Summit 2026">',
        f'  <meta property="og:locale" content="id_ID">',
        f'  <meta property="og:title" content="{e(judul)}">',
        f'  <meta property="og:description" content="{e(desk)}">',
        f'  <meta property="og:url" content="{url}">',
        f'  <meta property="og:image" content="{img}">',
        f'  <meta property="og:image:secure_url" content="{img}">',
        f'  <meta property="og:image:type" content="image/jpeg">',
        f'  <meta property="og:image:width" content="1200">',
        f'  <meta property="og:image:height" content="630">',
        f'  <meta property="og:image:alt" content="{e(ALT[g])}">',
        f'  <meta name="twitter:card" content="summary_large_image">',
        f'  <meta name="twitter:title" content="{e(judul)}">',
        f'  <meta name="twitter:description" content="{e(desk)}">',
        f'  <meta name="twitter:image" content="{img}">',
        AKHIR,
    ]
    return '\n'.join(baris)


for f, path, judul, desk, g in HALAMAN:
    p = os.path.join(ROOT, f)
    s = open(p, encoding='utf-8').read()
    s = re.sub(re.escape(MULAI) + r'.*?' + re.escape(AKHIR) + r'\n', '', s, flags=re.S)
    kepala_akhir = s.index('</head>')
    kepala = s[:kepala_akhir]
    kepala = re.sub(r'^[ \t]*<meta (?:property="og:[^"]*"|name="twitter:[^"]*")[^>]*>\n', '', kepala, flags=re.M)
    # canonical beranda = domain ini (dulu events.stekom.ac.id → WhatsApp mengikuti ke halaman 403)
    if f == 'index.html':
        kepala = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{SITUS}/">', kepala)
    m = re.search(r'^[ \t]*<meta name="description"[^>]*>\n', kepala, flags=re.M) or re.search(r'^[ \t]*<title>.*?</title>\n', kepala, flags=re.M)
    kepala = kepala[:m.end()] + blok(path, judul, desk, g) + '\n' + kepala[m.end():]
    open(p, 'w', encoding='utf-8').write(kepala + s[kepala_akhir:])
    print('ok', f)
