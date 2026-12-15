# Seamless base layouts for the material tiles, smooth cartoon shapes in the palette of references/level_materials.jpg.
# Everything is drawn on a torus (each shape at the 9 wrapped offsets), at 2x, then downsampled: base_<id>.png (1024).
# Usage: python base.py <outdir> [ids...]
import math, os, random, sys
from PIL import Image, ImageDraw, ImageFilter

N = 1024; S = 2 * N
OUT = sys.argv[1]

def hexc(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def mix(a, b, t): return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))

class Canvas:
    def __init__(self, bg):
        self.im = Image.new('RGB', (S, S), hexc(bg) if isinstance(bg, str) else bg); self.d = ImageDraw.Draw(self.im)
    def wrap(self, fn):
        for ox in (-S, 0, S):
            for oy in (-S, 0, S): fn(ox, oy)
    def poly(self, pts, fill, outline=None, width=0):
        self.wrap(lambda ox, oy: self.d.polygon([(x * 2 + ox, y * 2 + oy) for x, y in pts], fill=fill, outline=outline, width=width * 2))
    def ellipse(self, cx, cy, rx, ry, fill):
        self.wrap(lambda ox, oy: self.d.ellipse([cx * 2 - rx * 2 + ox, cy * 2 - ry * 2 + oy, cx * 2 + rx * 2 + ox, cy * 2 + ry * 2 + oy], fill=fill))
    def line(self, pts, fill, width):
        self.wrap(lambda ox, oy: self.d.line([(x * 2 + ox, y * 2 + oy) for x, y in pts], fill=fill, width=int(width * 2), joint='curve'))
    def rect(self, x0, y0, x1, y1, fill, r=0):
        self.wrap(lambda ox, oy: self.d.rounded_rectangle([x0 * 2 + ox, y0 * 2 + oy, x1 * 2 + ox, y1 * 2 + oy], radius=r * 2, fill=fill))
    def save(self, name, blur=0):
        im = self.im.resize((N, N), Image.LANCZOS)
        if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
        im.save(os.path.join(OUT, 'base_' + name + '.png'))

def blob(cx, cy, r, n, rnd, jag=.28, rot=0):  # an irregular polygon
    return [(cx + math.cos(rot + i / n * 2 * math.pi) * r * (1 - jag + rnd.random() * jag * 2), cy + math.sin(rot + i / n * 2 * math.pi) * r * (1 - jag + rnd.random() * jag * 2)) for i in range(n)]

def spread(n, rnd, mind):  # points on the torus at least mind apart (best effort)
    pts = []
    for _ in range(n * 60):
        if len(pts) >= n: break
        p = (rnd.random() * N, rnd.random() * N)
        if all(min(abs(p[0] - q[0]), N - abs(p[0] - q[0])) ** 2 + min(abs(p[1] - q[1]), N - abs(p[1] - q[1])) ** 2 > mind * mind for q in pts): pts.append(p)
    return pts

def voronoi_cells(sites, shrink, rnd, steps=36):  # approximate cells on the torus by marching rays from each site
    cells = []
    for (sx, sy) in sites:
        pts = []
        for i in range(steps):
            a = i / steps * 2 * math.pi; dx, dy = math.cos(a), math.sin(a); t = 4
            while t < N:
                x, y = sx + dx * t, sy + dy * t
                d0 = 0; best = None
                for (qx, qy) in sites:
                    for ox in (-N, 0, N):
                        for oy in (-N, 0, N):
                            dd = (x - qx - ox) ** 2 + (y - qy - oy) ** 2
                            if best is None or dd < best: best = dd; bq = (qx + ox, qy + oy)
                if bq != (sx, sy): break
                t += 4
            pts.append((sx + dx * (t - shrink), sy + dy * (t - shrink)))
        cells.append(pts)
    return cells

def bevel(c, pts, base, light, dark, off=10):
    c.poly([(x, y + off * .6) for x, y in pts], dark)
    c.poly([(x, y - off * .5) for x, y in pts], light)
    c.poly(pts, base)

def dirt():
    rnd = random.Random(1); c = Canvas('#a8664a')
    for _ in range(260):  # soft mottling
        x, y = rnd.random() * N, rnd.random() * N; c.ellipse(x, y, 30 + rnd.random() * 50, 18 + rnd.random() * 30, mix(hexc('#a8664a'), hexc('#9b5c43') if rnd.random() < .5 else hexc('#b06d50'), .6))
    for i, (x, y) in enumerate(spread(14, rnd, 210)):
        r = 55 + rnd.random() * 55; sage = i % 6 == 2
        pts = blob(x, y, r, rnd.randint(5, 7), rnd, .22, rnd.random() * 6)
        bevel(c, pts, hexc('#b8c8bc') if sage else hexc('#7d4636'), hexc('#e4efe6') if sage else hexc('#c4805f'), hexc('#8fa396') if sage else hexc('#5e3326'), 14)
    for _ in range(70): x, y = rnd.random() * N, rnd.random() * N; r = 4 + rnd.random() * 9; c.ellipse(x, y, r, r * .8, hexc('#80492f'))
    c.save('dirt')

def stone():
    rnd = random.Random(2); c = Canvas('#2e4250')
    sites = spread(13, rnd, 220)
    pal = [('#5d7f8f', '#8db0bb', '#435f6e'), ('#6a8b98', '#a0c0c8', '#4c6a79'), ('#a9bdb4', '#d4e2db', '#82978f'), ('#557584', '#87a8b4', '#3f5a68')]
    for i, pts in enumerate(voronoi_cells(sites, 16, rnd, 24)):
        b, l, d = pal[(i * 7) % 4 if i % 5 else 2]
        bevel(c, pts, hexc(b), hexc(l), hexc(d), 16)
        cx = sum(p[0] for p in pts) / len(pts); cy = sum(p[1] for p in pts) / len(pts)
        if rnd.random() < .5: c.ellipse(cx + rnd.uniform(-40, 40), cy + rnd.uniform(-30, 30), 9, 9, hexc(d))
    c.save('stone')

def sand():
    rnd = random.Random(3); c = Canvas('#e8bf6a')
    for row in range(9):  # wavy ripple bands, periodic in x
        y0 = row * N / 9 + rnd.uniform(-10, 10); ph = rnd.random() * 6.28; amp = 14 + rnd.random() * 10
        pts = [(x, y0 + math.sin(x / N * 2 * math.pi * 2 + ph) * amp) for x in range(-40, N + 41, 16)]
        c.line([(x, y + 22) for x, y in pts], hexc('#d2a352'), 22)
        c.line(pts, hexc('#f6d88f'), 12)
    for _ in range(160): x, y = rnd.random() * N, rnd.random() * N; r = 3 + rnd.random() * 6; c.ellipse(x, y, r, r, hexc('#c99545') if rnd.random() < .7 else hexc('#fff0c0'))
    c.save('sand')

def ice():
    rnd = random.Random(4); c = Canvas('#7fcfe6')
    for bx in range(2):
        for by in range(2):
            x0, y0 = bx * N / 2, by * N / 2; m = 14
            c.rect(x0 + m, y0 + m, x0 + N / 2 - m, y0 + N / 2 - m, hexc('#bfeaf6'), 26)
            c.rect(x0 + m + 26, y0 + m + 26, x0 + N / 2 - m - 18, y0 + N / 2 - m - 18, hexc('#a6e0f1'), 20)
            for k in range(2):  # glints
                gx = x0 + 120 + rnd.random() * 180; gy = y0 + 110 + rnd.random() * 200; L = 70 + rnd.random() * 80
                c.line([(gx, gy), (gx + L * .7, gy - L)], hexc('#ffffff'), 14 - k * 5)
            cx, cy = x0 + rnd.uniform(120, 380), y0 + rnd.uniform(120, 380)  # a crack
            pts = [(cx, cy)]
            for _ in range(4): cx += rnd.uniform(-60, 60); cy += rnd.uniform(25, 60); pts.append((cx, cy))
            c.line(pts, hexc('#6cbfd8'), 6)
    c.save('ice')

def wood():
    rnd = random.Random(5); c = Canvas('#4a2a20'); rows = 4; h = N / rows
    for r in range(rows):
        base = hexc(['#9a5a3c', '#8a4f35', '#a3644a', '#915538'][r]); y0 = r * h
        joints = sorted(rnd.sample(range(1, 7), 1)); xs = [0] + [j * N / 7 for j in joints] + [N]
        off = rnd.random() * N
        for a, b in zip(xs, xs[1:]):
            x0, x1 = a + off + 6, b + off - 6
            c.rect(x0, y0 + 8, x1, y0 + h - 8, mix(base, hexc('#3d2219'), .25), 14)
            c.rect(x0, y0 + 8, x1, y0 + h - 20, base, 14)
            c.rect(x0 + 10, y0 + 14, x1 - 10, y0 + 26, mix(base, hexc('#ffffff'), .22), 6)
            for g in range(3):  # grain
                gy = y0 + 40 + g * (h - 80) / 3 + rnd.uniform(-8, 8); gx = x0 + rnd.uniform(20, 120)
                c.line([(gx, gy), (gx + rnd.uniform(120, 260), gy + rnd.uniform(-6, 6))], mix(base, hexc('#3d2219'), .35), 5)
            for nx in (x0 + 26, x1 - 26): c.ellipse(nx, y0 + h / 2 - 4, 9, 9, hexc('#3d2219'))
    c.save('wood')

def brick():
    rnd = random.Random(6); c = Canvas('#e0cdbd'); rows = 4; h = N / rows; w = N / 2
    for r in range(rows):
        off = 0 if r % 2 == 0 else w / 2
        for k in range(3):
            x0 = off + k * w - w + 10; y0 = r * h + 10; base = hexc(rnd.choice(['#b84c3f', '#c25a48', '#a9443a']))
            c.rect(x0, y0, x0 + w - 20, y0 + h - 20, mix(base, hexc('#5a1f1a'), .3), 16)
            c.rect(x0, y0, x0 + w - 20, y0 + h - 32, base, 16)
            c.rect(x0 + 14, y0 + 10, x0 + w - 34, y0 + 26, mix(base, hexc('#ffffff'), .25), 8)
            if rnd.random() < .6: c.ellipse(x0 + rnd.uniform(60, w - 80), y0 + rnd.uniform(60, h - 80), 10, 7, mix(base, hexc('#5a1f1a'), .25))
    c.save('brick')

def gold():
    rnd = random.Random(7); c = Canvas('#7a4a12'); rows = 4; h = N / rows; w = N / 2
    for r in range(rows):
        off = 0 if r % 2 == 0 else w / 2
        for k in range(3):
            x0 = off + k * w - w + 10; y0 = r * h + 10
            c.rect(x0, y0, x0 + w - 20, y0 + h - 20, hexc('#c98a1c'), 18)
            c.rect(x0, y0, x0 + w - 20, y0 + h - 34, hexc('#f5c33b'), 18)
            c.rect(x0 + 18, y0 + 18, x0 + w - 38, y0 + h - 52, hexc('#ffd95a'), 12)
            c.line([(x0 + 40, y0 + 34), (x0 + 120, y0 + 34)], hexc('#fff4c4'), 12)
    for (x, y) in spread(5, rnd, 300):  # sparkles
        for a in (0, math.pi / 2): c.line([(x - math.cos(a) * 30, y - math.sin(a) * 30), (x + math.cos(a) * 30, y + math.sin(a) * 30)], hexc('#ffffff'), 8)
    c.save('gold')

def lava():
    rnd = random.Random(8); c = Canvas('#ffb02e')
    sites = spread(12, rnd, 230)
    for i, pts in enumerate(voronoi_cells(sites, 24, rnd, 24)):
        c.poly([(x, y) for x, y in pts], hexc('#ff6a1f'))
    for i, pts in enumerate(voronoi_cells(sites, 44, rnd, 24)):
        bevel(c, pts, hexc(['#3b2a33', '#45303a', '#35252e'][i % 3]), hexc('#5e4450'), hexc('#24161d'), 12)
    for (x, y) in spread(10, rnd, 200): c.ellipse(x, y, 7, 7, hexc('#ffd35a'))
    c.save('lava')

def marble():
    rnd = random.Random(9); c = Canvas('#f1efe9')
    for _ in range(120): x, y = rnd.random() * N, rnd.random() * N; c.ellipse(x, y, 40 + rnd.random() * 70, 25 + rnd.random() * 40, mix(hexc('#f1efe9'), hexc('#e2e0db'), rnd.random()))
    for v in range(6):  # veins: wandering lines
        x, y = rnd.random() * N, rnd.random() * N; a = rnd.uniform(-.6, .6) + (0 if v % 2 else .5); pts = [(x, y)]
        for _ in range(26): a += rnd.uniform(-.35, .35); x += math.cos(a) * 34; y += math.sin(a) * 34; pts.append((x, y))
        c.line(pts, hexc('#b9b7b4'), 9 if v < 3 else 5)
        c.line([(px + 6, py + 4) for px, py in pts], hexc('#d7d5d1'), 4)
    c.save('marble')

def neon():
    rnd = random.Random(10); c = Canvas('#1d2140'); n = 2; s = N / n
    for i in range(n):
        for j in range(n):
            x0, y0 = i * s, j * s
            c.rect(x0 + 22, y0 + 22, x0 + s - 22, y0 + s - 22, hexc('#2b3160'), 22)
            c.rect(x0 + 60, y0 + 60, x0 + s - 60, y0 + s - 60, hexc('#252a52'), 16)
    for k in range(n + 1):  # glowing seams
        for wdt, col in ((40, '#1f6f8a'), (22, '#38d6f0'), (8, '#d9fbff')):
            c.line([(k * s, -10), (k * s, N + 10)], hexc(col), wdt); c.line([(-10, k * s), (N + 10, k * s)], hexc(col), wdt)
    for i in range(n):
        for j in range(n): c.ellipse(i * s, j * s, 26, 26, hexc('#d9fbff'))
    c.save('neon')

def grass():
    rnd = random.Random(11); c = Canvas('#4fae4a')
    for _ in range(90): x, y = rnd.random() * N, rnd.random() * N; c.ellipse(x, y, 60 + rnd.random() * 60, 30 + rnd.random() * 30, mix(hexc('#4fae4a'), hexc(rnd.choice(['#3f9b46', '#5cbd52'])), .7))
    for (x, y) in spread(70, rnd, 90):  # tufts: three blades each
        col = hexc(rnd.choice(['#2f8445', '#3a9449', '#7dd35f', '#69c957'])); s = .8 + rnd.random() * .5
        for dx, hgt, lean in ((-14, 46, -16), (0, 62, 2), (14, 44, 18)):
            bx = x + dx * s
            c.poly([(bx - 8 * s, y), (bx + lean * s, y - hgt * s), (bx + 8 * s, y)], col)
    c.save('grass')

ALL = dict(dirt=dirt, stone=stone, sand=sand, ice=ice, wood=wood, brick=brick, gold=gold, lava=lava, marble=marble, neon=neon, grass=grass)
for k in (sys.argv[2:] or ALL): ALL[k](); print('base', k)
