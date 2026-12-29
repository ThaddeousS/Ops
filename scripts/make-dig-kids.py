# The Boy and Girl with a shovel, for Dig Down: writes assets/digdown/<skin>.png for the six skins, one row of frames
# (FRAMES, in this order), each SIZE / 6 px. Then run npm run digdown. The children, their parts and their skin tones are
# make-hero-kids.py's (the platformers' and mazes' rig); the shovel is assets/digdown/shovel.png (ComfyUI Z-Image Turbo).
# A pose says where the shovel is, and the arms are bent so that the hands hold it.
#
#   D:/ComfyUI/ComfyUI/.venv/Scripts/python.exe scripts/make-dig-kids.py [--sheet DIR [skin ...]]    (--sheet: contact sheets only)
import importlib.util
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('kids', os.path.join(HERE, 'make-hero-kids.py'))
K = importlib.util.module_from_spec(spec)
spec.loader.exec_module(K)
DIR = os.path.join(HERE, '..', 'assets', 'digdown')
SIZE = (1152, 1200)                                                 # a frame in source px: the child in the middle, soles at K.FLOOR
TOP, TIP, MID, LONG = 59, 1294, 384, 520                            # the shovel's picture: its ends and middle; its length in source px
SHOVEL = np.array(Image.open(os.path.join(DIR, 'shovel.png')).convert('RGBA'))
S = LONG / (TIP - TOP)


def held(at, deg, on, hands):
    """The shovel with the point `on` px down its shaft at `at`. deg: 0 = blade down, 90 = blade forward, 180 = blade up.
    hands: how far down the shaft the near and the far hand hold it (None: that hand is free)."""
    a = np.radians(deg)
    d = np.array([np.sin(a), np.cos(a)])

    def point(s):
        return at[0] + (s - on) * d[0], at[1] + (s - on) * d[1]

    def move(x, y):
        s, n = (y - TOP) * S - on, (x - MID) * S * 1.12
        return at[0] + s * d[0] - n * d[1], at[1] + s * d[1] + n * d[0]
    return dict(size=SIZE, img=SHOVEL, move=move, hands=[None if h is None else point(h) for h in hands])


BOTH = (22, 185)
# digging: the point of the top hand, the shovel's angle, then the body
DIG_SIDE = [((205, 590), 78, dict(lean=0, hips=(14, -14), knees=(8, 8))),
            ((140, 575), 80, dict(lean=-7, nod=2, hips=(20, -14), knees=(18, 4))),
            ((275, 610), 88, dict(lean=9, nod=-3, hips=(28, -26), knees=(24, 6), feet=(0, -18))),
            ((315, 620), 89, dict(lean=13, nod=-5, hips=(34, -32), knees=(30, 6), feet=(0, -24))),
            ((255, 650), 104, dict(lean=5, nod=-2, hips=(24, -20), knees=(22, 8), feet=(0, -8))),
            ((205, 640), 122, dict(lean=-5, nod=2, hips=(16, -14), knees=(12, 6)))]
DIG_DOWN = [((335, 500), 14, dict(lean=2, hips=(10, -10), knees=(8, 8))),
            ((345, 425), 10, dict(lean=-4, nod=4, hips=(8, -8), knees=(0, 0))),
            ((350, 545), 9, dict(lean=7, nod=4, hips=(22, -10), knees=(26, 18))),
            ((355, 600), 8, dict(lean=12, nod=6, hips=(34, -8), knees=(44, 28), feet=(0, -10))),
            ((300, 600), 30, dict(lean=5, nod=2, hips=(26, -10), knees=(32, 18))),
            ((240, 610), 66, dict(lean=-4, nod=-2, hips=(14, -12), knees=(12, 8)))]
FRAMES = ['idle_%d' % n for n in range(4)] + ['walk_%d' % n for n in range(8)] + ['side_%d' % n for n in range(6)] + ['down_%d' % n for n in range(6)] + ['fall', 'cheer_0', 'cheer_1', 'ouch']


def frames(who, tone):
    P = K.load(who, tone)
    out = {}
    for n in range(4):                                              # standing, the shovel's blade on the ground
        s = np.sin(K.PI2 * n / 4)
        out['idle_%d' % n] = K.side(P, who, breath=7 * s, arms=(2 + 2 * s, 0), elbows=(5, 5), nod=1.2 * s, hair=2 * s, tool=held((425, 972), 0, LONG, (None, 130)))
    for n in range(8):                                              # carried in the near hand, blade forward
        p = n / 8
        c = np.cos(K.PI2 * p)
        a, b = K.walk_legs(p), K.walk_legs(p + .5)
        at = (150 - 34 * c, 668 - 8 * abs(c))
        out['walk_%d' % n] = K.side(P, who, hips=(a[0], b[0]), knees=(a[1], b[1]), feet=(a[2], b[2]), arms=(0, 26 * c - 8), elbows=(0, 18 + 10 * c), lean=3,
                                    nod=1.5 * np.cos(2 * K.PI2 * p + .8), hair=6 + 7 * np.cos(2 * K.PI2 * p + 1.6), tool=held(at, 82 + 5 * c, 215, (215, None)))
    for name, poses in (('side', DIG_SIDE), ('down', DIG_DOWN)):
        for n, (at, deg, body) in enumerate(poses):
            out['%s_%d' % (name, n)] = K.side(P, who, hair=body.get('lean', 0), **body, tool=held(at, deg, BOTH[0], BOTH))
    out['fall'] = K.side(P, who, hips=(34, -10), knees=(34, 34), feet=(4, -14), nod=4, hair=30, tool=held((200, 560), 72, BOTH[0], BOTH))
    for n in range(2):                                              # the shovel held up high
        out['cheer_%d' % n] = K.side(P, who, arms=(-128 - 10 * n, 0), elbows=(8, 0), nod=-5 - 3 * n, lean=-2, drop=-26 * n, hips=(6 + 6 * n, -6), knees=(8 * n, 14 * n),
                                     tool=held((500, 400 - 26 * n), 172, 270, (None, 270)))
    out['ouch'] = K.side(P, who, arms=(-105, 0), elbows=(20, 0), nod=-12, lean=-13, hips=(40, 8), knees=(20, 30), feet=(16, 0), hair=-16, tool=held((478, 480), 128, 200, (None, 200)))
    return out


def make(job):
    skin, sheet = job
    pics = frames(*K.SKINS[skin])
    w, h = pics['fall'].size
    cols = 9 if sheet else len(FRAMES)
    im = Image.new('RGBA', (w * cols, h * -(-len(FRAMES) // cols)), (150, 190, 215, 255) if sheet else (0, 0, 0, 0))
    for i, k in enumerate(FRAMES):
        im.alpha_composite(pics[k], (i % cols * w, i // cols * h))
    im.save(os.path.join(sheet or DIR, skin + '.png'), optimize=True)
    return '%s: %d frames, %d x %d' % (skin, len(FRAMES), w, h)


if __name__ == '__main__':
    sheet = sys.argv[2] if sys.argv[1:2] == ['--sheet'] else None
    with ProcessPoolExecutor(4) as pool:
        for line in pool.map(make, [(s, sheet) for s in sys.argv[3:] or K.SKINS]):
            print(line)
