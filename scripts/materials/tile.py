# roll <in> <out>: shift by half (the seams meet in a cross in the middle)
# merge <rolled> <redrawn> <out.png> [size]: the redrawn picture along the cross, the rolled one elsewhere, then scaled
# sheet <out> <tiles...>: each tile 2 x 2, to check seams
import sys
import numpy as np
from PIL import Image
cmd = sys.argv[1]
if cmd == 'roll':
    a = np.asarray(Image.open(sys.argv[2]).convert('RGB'))
    h, w = a.shape[:2]
    Image.fromarray(np.roll(np.roll(a, h // 2, 0), w // 2, 1)).save(sys.argv[3])
elif cmd == 'merge':
    b = np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(float)
    c = np.asarray(Image.open(sys.argv[3]).convert('RGB').resize((b.shape[1], b.shape[0]), Image.LANCZOS)).astype(float)
    h, w = b.shape[:2]
    band, feather = .13 * w, .09 * w
    def ramp(n):
        d = np.abs(np.arange(n) - n / 2)
        return np.clip(1 - (d - band) / feather, 0, 1)
    m = np.maximum(ramp(h)[:, None], ramp(w)[None, :])
    m = m * m * (3 - 2 * m)
    out = b * (1 - m[..., None]) + c * m[..., None]
    size = int(sys.argv[5]) if len(sys.argv) > 5 else 128
    Image.fromarray(out.round().astype(np.uint8)).resize((size, size), Image.LANCZOS).save(sys.argv[4])
elif cmd == 'sheet':
    ts = sys.argv[3:]
    S = 256
    W = Image.new('RGB', (len(ts) * (S + 10), S), 'white')
    for i, t in enumerate(ts):
        im = Image.open(t).convert('RGB'); n = im.width
        q = Image.new('RGB', (2 * n, 2 * n))
        for x in (0, n):
            for y in (0, n): q.paste(im, (x, y))
        W.paste(q.resize((S, S), Image.LANCZOS), (i * (S + 10), 0))
    W.save(sys.argv[2])
elif cmd == 'quad':   # quad <base> <out>: the base at half size, 2 x 2 (1024)
    b = Image.open(sys.argv[2]).convert('RGB').resize((512, 512), Image.LANCZOS)
    q = Image.new('RGB', (1024, 1024))
    for x in (0, 512):
        for y in (0, 512): q.paste(b, (x, y))
    q.save(sys.argv[3])
elif cmd == 'fold':   # fold <painted quad> <out.png> [size]: one seamless 512 tile from the painted 2 x 2, then scaled
    o = np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(float)
    P = o.shape[0] // 2
    u = np.arange(P)
    # for tile coordinate u: two candidate columns in o, u + P/2 and the copy a period away; weight by distance from o's edge
    a = u + P // 2
    b = np.where(u < P // 2, a + P, a - P)
    def wt(x):
        d = np.minimum(x, 2 * P - 1 - x) / (P / 2)
        return np.clip(d, 1e-3, 1) ** 2
    wa, wb = wt(a), wt(b)
    s = wa + wb; wa, wb = wa / s, wb / s
    out = np.zeros((P, P, 3))
    for ry, wy in ((a, wa), (b, wb)):
        for rx, wx in ((a, wa), (b, wb)):
            out += o[np.ix_(ry, rx)] * (wy[:, None] * wx[None, :])[..., None]
    size = int(sys.argv[4]) if len(sys.argv) > 4 else 128
    Image.fromarray(out.round().astype(np.uint8)).resize((size, size), Image.LANCZOS).save(sys.argv[3])
elif cmd == 'pair':   # pair <painted base> <painted rolled base> <out.png> [size]: rolled one back near the edges, the first in the middle
    a = np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(float)
    r = np.asarray(Image.open(sys.argv[3]).convert('RGB')).astype(float)
    h, w = a.shape[:2]
    r = np.roll(np.roll(r, -(h // 2), 0), -(w // 2), 1)
    def edge(n):
        d = np.minimum(np.arange(n), n - 1 - np.arange(n)) / n   # 0 at the edge, .5 in the middle
        return np.clip(1 - (d - .08) / .17, 0, 1)                 # 1 within 8% of an edge, 0 past 25%
    m = np.maximum(edge(h)[:, None], edge(w)[None, :]); m = m * m * (3 - 2 * m)
    out = a * (1 - m[..., None]) + r * m[..., None]
    size = int(sys.argv[5]) if len(sys.argv) > 5 else 128
    full = Image.fromarray(out.round().astype(np.uint8)); full.save(sys.argv[4].replace('.png', '_full.png'))
    full.resize((size, size), Image.LANCZOS).save(sys.argv[4])
