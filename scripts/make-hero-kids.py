# Animates the Boy and Girl skins, the children of Fruit Drop, for platformers and mazes: writes every frame of
# assets/heroes/<skin>/ (idle.png, idle_0..7, walk_0..7, jump_0..3 and, in td/, a still, an 8-frame walk and a 4-frame idle
# for each direction) for the six skins in SKINS. Then run npm run heroes.
#
# Source: assets/heroes/rig/<who>.png, 1536 x 1024: the child standing with its arms down, seen three-quarter from the side,
# from the front and from behind. Made in ComfyUI (Z-Image Turbo + its ControlNet, inpainting): the side view is Fruit Drop's
# own picture (assets/fruitdrop/<who>.png, last frame) with only the arms and legs repainted, following an OpenPose skeleton;
# the front and back were painted next to it in the same picture, so they are the same child. <who>_side.png is the side of
# the chest behind the near arm, from Fruit Drop's arms-up picture.
#
# It is a cut-out puppet: each view is cut into parts (polygons below, in the source's px) that turn on joints. Limbs bend
# smoothly (bend()) rather than being cut at the elbow, so their outlines stay whole. The darker skins are recoloured on
# the source, before posing, so all three tones move exactly alike.
#
# Needs Python with numpy, scipy and Pillow:
#   D:/ComfyUI/ComfyUI/.venv/Scripts/python.exe scripts/make-hero-kids.py [--sheet DIR [skin ...]]    (--sheet: contact sheets only)
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RIG = os.path.join(ROOT, 'assets', 'heroes', 'rig')
SKINS = {'boy': ('boy', None), 'boy_medium': ('boy', 'medium'), 'boy_dark': ('boy', 'dark'),
         'girl': ('girl', None), 'girl_medium': ('girl', 'medium'), 'girl_dark': ('girl', 'dark')}
TONES = {'medium': [198, 134, 92], 'dark': [112, 72, 52]}           # as in make-fruitdrop-skins.py
WORK, DOWN = .5, 3                                                  # drawn at half size, then a third of that: a figure about 150 px tall
CW, CH, FLOOR = 648, 1104, 1010                                     # a frame's canvas in source px, and where the soles are
PI2 = 2 * np.pi


def mirror(poly, c):
    return [(2 * c - x, y) for x, y in poly]


# ---------------------------------------------------------------- the parts
CUT = {
    'boy': {
        'head': [(0, 0), (512, 0), (512, 380), (385, 385), (362, 425), (330, 441), (290, 446), (240, 443), (205, 437), (165, 427), (100, 412), (0, 400)],
        'near': [(178, 440), (207, 470), (203, 520), (194, 560), (182, 580), (156, 602), (158, 640), (160, 690), (120, 708), (55, 700), (62, 575), (105, 490), (150, 440)],
        'far': [(335, 450), (372, 480), (430, 565), (460, 640), (455, 705), (370, 700), (379, 645), (362, 635), (360, 560), (346, 500)],
        'braid': None,
        'fhead': [(512, 0), (1024, 0), (1024, 400), (925, 410), (870, 412), (835, 436), (775, 449), (715, 436), (680, 412), (625, 410), (512, 400)],
        'farm': [(690, 450), (706, 480), (700, 530), (690, 580), (674, 612), (669, 660), (663, 692), (648, 740), (585, 740), (590, 600), (620, 510), (655, 455)], 'fc': 775,
        'bhead': [(1024, 0), (1536, 0), (1536, 400), (1440, 412), (1390, 412), (1340, 438), (1290, 449), (1230, 438), (1190, 412), (1130, 412), (1024, 400)],
        'barm': [(1205, 448), (1213, 480), (1201, 560), (1191, 612), (1183, 662), (1177, 695), (1160, 740), (1095, 740), (1100, 600), (1135, 510), (1172, 450)], 'bc': 1285, 'barm2': None,
    },
    'girl': {
        'head': [(0, 0), (512, 0), (512, 380), (385, 370), (375, 402), (340, 431), (290, 441), (235, 432), (195, 409), (160, 408), (130, 388), (105, 378), (0, 360)],
        'near': [(203, 442), (233, 480), (226, 530), (219, 572), (204, 562), (194, 610), (181, 650), (182, 700), (140, 725), (85, 700), (98, 640), (133, 550), (136, 525), (165, 458)],
        'far': [(328, 436), (372, 475), (400, 520), (475, 640), (465, 708), (395, 700), (396, 657), (374, 612), (364, 590), (360, 540), (345, 480)],
        'braid': [(108, 372), (192, 396), (196, 425), (168, 442), (160, 480), (138, 520), (138, 600), (80, 605), (50, 545), (88, 515), (90, 430)],
        'fhead': [(512, 0), (1024, 0), (1024, 380), (900, 390), (860, 392), (825, 432), (770, 443), (720, 432), (690, 408), (668, 392), (640, 388), (512, 380)],
        'farm': [(705, 446), (713, 480), (705, 530), (696, 568), (683, 605), (665, 655), (661, 690), (648, 735), (580, 735), (588, 650), (640, 550), (633, 520), (675, 453)], 'fc': 770,
        'bhead': [(1024, 0), (1536, 0), (1536, 380), (1430, 386), (1390, 388), (1370, 396), (1340, 410), (1300, 402), (1282, 418), (1240, 418), (1190, 388), (1024, 380)],
        'barm': [(1222, 446), (1229, 500), (1213, 560), (1202, 566), (1197, 610), (1177, 660), (1173, 692), (1158, 735), (1090, 735), (1098, 650), (1165, 545), (1143, 520), (1188, 452)], 'bc': 1284,
        'barm2': [(1392, 470), (1384, 505), (1390, 535), (1372, 570), (1375, 610), (1392, 660), (1396, 692), (1410, 735), (1475, 735), (1468, 650), (1403, 545), (1425, 520)],
    },
}


def skin_layer(im, who, target):
    """The whole sheet with its skin (face, ears, arms, hands) multiplied toward the tone; everything else as it is."""
    rgb = im[..., :3].astype(float)
    r, g, b = (rgb[..., i] for i in range(3))
    where = Image.new('L', (im.shape[1], im.shape[0]))
    d = ImageDraw.Draw(where)
    d.rectangle([0, 0, 1536, 455], fill=255)                        # heads and necks
    c = CUT[who]
    for p in (c['near'], c['far'], c['farm'], mirror(c['farm'], c['fc']), c['barm'], c['barm2'] or mirror(c['barm'], c['bc'])):
        d.polygon([(x, y) for x, y in p], fill=255)
    where = np.array(where) > 0
    gr, br = g / np.maximum(r, 1), b / np.maximum(r, 1)
    sure = where & (r > 215) & (gr > .62) & (gr < .86) & (br > .42) & (br < .76) & (r - b > 50)
    lab, n = ndimage.label(sure)
    size = ndimage.sum(np.ones(sure.shape), lab, range(n + 1))
    sure &= size[lab] > 250                                         # not a shine in the hair or a shirt check
    skin = where & (r > 120) & (gr > .47) & (gr < .9) & (br > .3) & (br < .86) & (r - b > 24)
    big = ndimage.binary_dilation(sure, iterations=14, mask=skin | sure)
    hole, n = ndimage.label(~big)                                   # blush, freckles and creases inside the skin
    size = ndimage.sum(np.ones(big.shape), hole, range(n + 1))
    big |= (size[hole] < 60) & ~big & (r > 110) & (gr > .42)
    m = np.clip(ndimage.gaussian_filter(big.astype(float), 1.1) * 1.7, 0, 1)[..., None]
    m *= np.clip((r - 60) / 60, 0, 1)[..., None]                    # outlines stay dark
    ref = np.median(rgb[sure], axis=0)
    out = im.copy()
    out[..., :3] = np.clip(rgb * (1 - m) + rgb * (np.array(target) / ref) * m, 0, 255).round()
    return out


def load(who, tone):
    im = np.array(Image.open(os.path.join(RIG, who + '.png')).convert('RGBA'))
    if tone:
        im = skin_layer(im, who, TONES[tone])
    c = CUT[who]

    def mask(poly):
        m = Image.new('L', (im.shape[1], im.shape[0]))
        ImageDraw.Draw(m).polygon(poly, fill=255)
        return np.array(m) > 0

    def part(m):
        lab, n = ndimage.label(m & (im[..., 3] > 40))               # its largest piece only: no scraps of the parts next to it
        if n > 1:
            size = ndimage.sum(np.ones(m.shape), lab, range(1, n + 1))
            m = m & ndimage.binary_dilation(lab == 1 + int(np.argmax(size)), iterations=2)
        out = im.copy()
        out[~m] = 0
        return out
    X = np.arange(im.shape[1])[None, :].repeat(im.shape[0], 0)
    Y = np.arange(im.shape[0])[:, None].repeat(im.shape[1], 1)
    P = {}
    # the side view
    side = X < 512
    head, near, far = mask(c['head']), mask(c['near']), mask(c['far'])
    braid = mask(c['braid']) & ~head if c['braid'] else np.zeros_like(head)
    blueish = ndimage.binary_dilation(im[..., 2].astype(int) > im[..., 0].astype(int) + 12, iterations=3)   # trousers beside a hand stay on the trousers
    near &= ~head & ~blueish
    far &= ~head & ~near & ~blueish
    hips = mask([(0, 400), (512, 400), (512, 676), (352, 676), (335, 704), (296, 714), (210, 714), (176, 690), (152, 636), (0, 636)])
    torso = part(side & hips & ~((X > 363) & (Y > 540)) & ~head & ~near & ~far & ~braid)
    under = Image.new('RGBA', (1536, 1024))                         # the chest behind the near arm
    chest = Image.open(os.path.join(RIG, who + '_side.png')).convert('RGBA')
    shape = Image.new('L', chest.size)
    ImageDraw.Draw(shape).polygon([(x - 120, y - 440) for x, y in [(205, 455), (240, 470), (235, 700), (150, 700), (140, 600), (158, 530), (180, 470)]], fill=255)
    under.paste(chest, (120, 440), Image.fromarray(np.minimum(np.array(shape), np.array(chest)[..., 3])))
    neck = Image.new('RGBA', (1536, 1024))
    tone_rgb = tuple(TONES[tone]) if tone else (240, 178, 134)
    ImageDraw.Draw(neck).ellipse([245, 405, 320, 462], fill=tuple(int(v * .8) for v in tone_rgb) + (255,))
    base = Image.new('RGBA', (1536, 1024))
    base.alpha_composite(neck)
    base.alpha_composite(under)
    base.alpha_composite(Image.fromarray(torso))
    P['torso'], P['head'], P['near'], P['far'] = np.array(base), part(head & side), part(near), part(far)
    if c['braid']:
        P['braid'] = part(braid)
    # one leg, seen from the side: the far one's shin and boot, with the back of the thigh (hidden by the near leg) painted in
    blue = tuple(int(v) for v in np.median(im[760:800, 285:330, :3].reshape(-1, 3), axis=0))
    leg = Image.new('RGBA', (1536, 1024))
    d = ImageDraw.Draw(leg)
    line = (28, 18, 26, 255)
    for g, col in ((7, line), (0, blue + (255,))):                  # round at the hip, so it can turn
        d.ellipse([HIP[0] - 80 - g, HIP[1] - 98 - g, HIP[0] + 80 + g, HIP[1] + 98 + g], fill=col)
        d.polygon([(HIP[0] - 80 - g, HIP[1]), (HIP[0] + 80 + g, HIP[1]), (329 + g, 852), (216 - g, 852)], fill=col)
    own = mask([(322, 730), (370, 730), (366, 760), (342, 846), (342, 900), (390, 920), (390, 985), (192, 985), (195, 900), (204, 880), (204, 846), (240, 826), (290, 800)])
    leg.alpha_composite(Image.fromarray(part(own & side)))
    leg = np.array(leg)
    cuff = 884
    boot = leg.copy()
    boot[:cuff - 6] = 0
    leg[cuff:] = 0
    P['leg'], P['boot'] = leg, boot
    # front and back
    for v, x0, x1, hd, arm, arm2, mid in (('f', 512, 1024, 'fhead', c['farm'], None, c['fc']), ('b', 1024, 1536, 'bhead', c['barm'], c['barm2'], c['bc'])):
        view = (X >= x0) & (X < x1)
        h = mask(c[hd]) & view
        a = mask(arm) & ~h
        a2 = mask(arm2 or mirror(arm, mid)) & ~h
        rest = view & ~h & ~a & ~a2
        P[v + 'head'] = part(h)
        for k, m in enumerate((a, a2)):                             # how much each px belongs to an arm: soft, so nothing tears
            P[v + 'w%d' % k] = ndimage.gaussian_filter(m.astype(np.float32), 3)
        body = Image.new('RGBA', (1536, 1024))                      # behind the arms' tops and the chin: cloth and neck
        ImageDraw.Draw(body).ellipse([mid - 34, 415, mid + 34, 462], fill=tuple(int(q * .8) for q in tone_rgb) + (255,))
        body.alpha_composite(Image.fromarray(part((rest & (Y < 712)) | (a | a2) & ~(blueish & (Y > 700)))))
        P[v + 'torso'] = np.array(body)
        P[v + 'leg0'], P[v + 'leg1'] = part(rest & (Y >= 700) & (X < mid - 2)), part(rest & (Y >= 700) & (X >= mid - 2))
    return P


# ---------------------------------------------------------------- moving them
def rot(x, y, px, py, deg):
    """Turned about (px, py); + = clockwise on the screen."""
    a = np.radians(deg)
    dx, dy = x - px, y - py
    return px + dx * np.cos(a) - dy * np.sin(a), py + dx * np.sin(a) + dy * np.cos(a)


def bend(x, y, p, q, deg, soft):
    """A limb from p through its joint q, bent by deg at the joint, spread over `soft` px either side so the outline curves."""
    L = np.hypot(q[0] - p[0], q[1] - p[1])
    ux, uy = (q[0] - p[0]) / L, (q[1] - p[1]) / L
    t = (x - p[0]) * ux + (y - p[1]) * uy                            # along the limb
    n = -(x - p[0]) * uy + (y - p[1]) * ux                           # across it
    s = np.linspace(0, 1000, 1001)
    th = np.radians(deg) * np.clip((s - L + soft) / (2 * soft), 0, 1)
    cx, cy = np.concatenate([[0], np.cumsum(np.cos(th))[:-1]]), np.concatenate([[0], np.cumsum(np.sin(th))[:-1]])
    T = np.clip(t, 0, 999)
    a, bx, by = np.interp(T, s, th), np.interp(T, s, cx), np.interp(T, s, cy)
    bx = bx + np.minimum(t, 0)
    tx, ty = bx - n * np.sin(a), by + n * np.cos(a)
    return p[0] + tx * ux - ty * uy, p[1] + tx * uy + ty * ux


class Frame:
    def __init__(self, ox, size=(CW, CH)):
        self.cw = size[0]
        self.w, self.h, self.ox = int(size[0] * WORK), int(size[1] * WORK), ox     # ox: the source x in the middle of the frame
        self.rgb, self.a = np.zeros((self.h, self.w, 3)), np.zeros((self.h, self.w))

    def add(self, img, move, shade=1.0):
        """Draws a part, every px of it sent where move(x, y) says, over what's there."""
        ys, xs = np.nonzero(ndimage.binary_dilation(img[..., 3] > 0, iterations=3))
        px = img[ys, xs].astype(float)
        x, y = move(xs + .5, ys + .5)
        i, j = np.floor((x - self.ox + self.cw / 2) * WORK).astype(int), np.floor((y + FLOOR - 972) * WORK).astype(int)
        ok = (i >= 0) & (j >= 0) & (i < self.w) & (j < self.h)
        k, px = j[ok] * self.w + i[ok], px[ok]
        N = self.w * self.h
        cnt, al = np.bincount(k, minlength=N), np.bincount(k, px[:, 3], N)
        col = np.stack([np.bincount(k, px[:, c] * px[:, 3], N) for c in range(3)], -1) / np.maximum(al, 1)[:, None] * shade
        a = np.where(cnt > 0, al / np.maximum(cnt, 1) / 255, 0).reshape(self.h, self.w)
        col = col.reshape(self.h, self.w, 3)
        out = a + self.a * (1 - a)
        self.rgb = (col * a[..., None] + self.rgb * (self.a * (1 - a))[..., None]) / np.maximum(out, 1e-6)[..., None]
        self.a = out

    def image(self):
        h, w = self.h // DOWN, self.w // DOWN
        a = self.a[:h * DOWN, :w * DOWN]
        pre = (self.rgb[:h * DOWN, :w * DOWN] * a[..., None]).reshape(h, DOWN, w, DOWN, 3).mean((1, 3))
        a = a.reshape(h, DOWN, w, DOWN).mean((1, 3))
        rgb = pre / np.maximum(a, 1e-6)[..., None]
        im = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a * 255]).round().astype(np.uint8), 'RGBA')
        return im.filter(ImageFilter.UnsharpMask(.7, 45, 0))


HIP, KNEE, ANKLE, SOLE = (274, 690), (272, 782), (268, 884), 970
JOINTS = {'boy': {'near': ((178, 482), (112, 590)), 'far': ((345, 480), (396, 590)), 'neck': (270, 440)},
          'girl': {'near': ((190, 480), (148, 590)), 'far': ((345, 475), (398, 590)), 'neck': (275, 436)}}
HAND = {'boy': (113, 662), 'girl': (138, 680)}                      # the middle of the near fist


def side(P, who, *, hips=(0, 0), knees=(0, 0), feet=(0, 0), arms=(0, 0), elbows=(0, 0), lean=0.0, nod=0.0, drop=0.0, breath=0.0, hair=0.0, ground=True, tool=None):
    """The side view posed. Angles in degrees, near limb first: hips / arms + = forward, knees + = the shin back,
    feet + = the toes up (against the floor), elbows + = the forearm forward.
    tool: something held (make-dig-kids.py): size (the frame's, source px), img and move (its picture and where its px go, drawn
    over the body and under the near arm), hands (near, far: the point each hand is put on, or None for the arm as posed)."""
    J = JOINTS[who]

    def foot(k):                                                    # how a leg's points move, and its boot's
        dx = (-42, 6)[k]

        def leg(x, y):
            x, y = bend(x, y, HIP, KNEE, knees[k], 34)
            x, y = rot(x, y, *HIP, -hips[k])
            return x + dx, y
        ax, ay = leg(np.array([ANKLE[0] * 1.]), np.array([ANKLE[1] * 1.]))

        def boot(x, y):
            x, y = rot(x, y, *ANKLE, -feet[k])
            return x - ANKLE[0] + ax[0], y - ANKLE[1] + ay[0]
        return leg, boot
    legs = [foot(0), foot(1)]
    sole = max(b(np.array([210., 372.]), np.array([SOLE, SOLE - 4.]))[1].max() for _, b in legs)
    up = (972 - sole if ground else 0) + drop                       # the lower sole stands on the floor

    def body(x, y):
        x, y = rot(x, y, 255, 720, lean)
        return x, y + up - breath * np.clip((720 - y) / 260, 0, 1)

    def head(x, y):
        return body(*rot(x, y, *J['neck'], nod))

    def arm(name, k):
        p, q = J[name]

        def f(x, y):
            x, y = bend(x, y, p, q, -elbows[k], 40)
            return body(*rot(x, y, *p, -arms[k]))
        return f
    F = Frame(255, tool['size']) if tool else Frame(255)
    if tool:                                                        # each hand put where the tool wants it; None: the arm as posed
        def reach(hand, at):                                        # the near arm's picture, its shoulder at `at`
            p, q = J['near']
            hx, hy = rot(hand[0], hand[1] - up, 255, 720, -lean)    # the target, before the body leans
            bent = np.arange(0, 146, 2.)
            ends = [bend(np.array([HAND[who][0]]), np.array([HAND[who][1]]), p, q, -e, 40) for e in bent]
            far = np.array([np.hypot(x[0] - p[0], y[0] - p[1]) for x, y in ends])
            i = int(np.argmin(np.abs(far - np.hypot(hx - at[0], hy - at[1]))))
            turn = np.degrees(np.arctan2(hy - at[1], hx - at[0]) - np.arctan2(ends[i][1][0] - p[1], ends[i][0][0] - p[0]))

            def f(x, y):
                x, y = rot(*bend(x, y, p, q, -bent[i], 40), *p, turn)
                return body(x - p[0] + at[0], y - p[1] + at[1])
            return f
        hands = tool['hands']
    if tool and hands[1] is not None:
        F.add(P['near'], reach(hands[1], (322, 492)), .88)
    elif arms[1] > 60:                                                # raised in front: the near arm's picture, whose shoulder isn't hidden
        (ax, ay), (bx, by), at = *J['near'], (322, 492)

        def raised(x, y):
            x, y = bend(x, y, (ax, ay), (bx, by), -elbows[1], 40)
            x, y = rot(x, y, ax, ay, -arms[1] - 18)
            return body(x - ax + at[0], y - ay + at[1])
        F.add(P['near'], raised, .88)
    else:
        F.add(P['far'], arm('far', 1), .9)
    if 'braid' in P:
        F.add(P['braid'], lambda x, y: head(*bend(x, y, (150, 385), (128, 450), hair, 60)))
    for k in (1, 0):
        leg, boot = legs[k]
        F.add(P['boot'], lambda x, y: (boot(x, y)[0], boot(x, y)[1] + up), (1, .8)[k])
        F.add(P['leg'], lambda x, y: (leg(x, y)[0], leg(x, y)[1] + up), (1, .8)[k])
    F.add(P['torso'], body)
    F.add(P['head'], head)
    if tool:
        F.add(tool['img'], tool['move'])
    F.add(P['near'], reach(hands[0], J['near'][0]) if tool and hands[0] is not None else arm('near', 0))
    return F.image()


def walk_legs(q):                                                   # q: 0 the heel lands, .5 the toe leaves, then it swings
    q %= 1
    keys = [0, .125, .25, .375, .5, .625, .75, .875, 1]
    hip = np.interp(q, keys, [30, 20, 3, -14, -27, -12, 16, 33, 30])
    knee = np.interp(q, keys, [4, 12, 4, 6, 26, 62, 54, 16, 4])
    foot = np.interp(q, keys, [16, 0, 0, 0, -26, -42, -14, 14, 16])
    return hip, knee, foot


def walk_side(P, who, n):
    """Frame 0: the near heel lands; frame 4: the far one."""
    p = n / 8
    a, b = walk_legs(p), walk_legs(p + .5)
    s = np.cos(PI2 * p)
    return side(P, who, hips=(a[0], b[0]), knees=(a[1], b[1]), feet=(a[2], b[2]), arms=(-34 * s + 8, 28 * s - 10), elbows=(26 - 14 * s, 18 + 10 * s),
                lean=3, nod=1.5 * np.cos(2 * PI2 * p + .8), hair=6 + 7 * np.cos(2 * PI2 * p + 1.6))


def idle_side(P, who, n):
    s, c = np.sin(PI2 * n / 8), np.sin(PI2 * n / 8 - .9)
    return side(P, who, breath=7 * s, arms=(2 + 2.5 * s, 2 - 2.5 * s), elbows=(5, 5), nod=1.3 * c, hair=2.5 * c)


JUMPS = [dict(hips=(48, -22), knees=(78, 40), feet=(-14, -38), arms=(-138, 112), elbows=(6, 12), lean=5, nod=-6, hair=-14),      # pushing off, rising fast
         dict(hips=(44, 2), knees=(74, 56), feet=(-10, -26), arms=(-132, 98), elbows=(8, 12), lean=3, nod=-3, hair=-4),           # nearly at the top
         dict(hips=(38, 12), knees=(50, 48), feet=(-2, -16), arms=(-122, 88), elbows=(8, 8), lean=1, nod=1, hair=16),             # starting to fall
         dict(hips=(30, -8), knees=(20, 22), feet=(10, -4), arms=(-108, 74), elbows=(8, 6), lean=0, nod=4, hair=36)]              # falling: feet reaching for the ground


def upright(P, who, v, *, step=None, breath=0.0):
    """The front (v = 'f') or back ('b') view: standing, or at `step` (0..1) of the walk. A foot coming toward the viewer
    sits lower and larger, one going away higher and smaller; a lifted one folds its leg up."""
    mid = CUT[who]['fc' if v == 'f' else 'bc']
    near = 1 if v == 'f' else -1                                    # walking toward the viewer, or away
    sway = roll = bob = 0.0
    z, lift = [0, 0], [0, 0]
    if step is not None:
        for k in (0, 1):
            q = step + k * .5
            z[k] = np.cos(PI2 * q)                                  # 1: this foot is in front
            lift[k] = max(0, -np.sin(PI2 * q)) ** .8 * 62
        s = np.sin(PI2 * step)                                      # over the standing foot (0 stands while 1 swings)
        sway, roll, bob = (-9 * s, -2.2 * s, -9 * abs(s))

    def body(x, y):
        x, y = rot(x, y, mid, 720, roll)
        return x + sway, y + bob - breath * np.clip((720 - y) / 260, 0, 1)

    def leg(k):
        fx = np.median(np.nonzero(P[v + 'leg%d' % k][890:960, :, 3])[1])     # the boot's middle

        def f(x, y):
            t = np.clip((y - 704) / 136, 0, 1)
            bx, by = body(x, y)
            g = 1 + .07 * z[k] * near + .0012 * lift[k]
            low = np.maximum(y - 840, 0)
            yy = np.minimum(y, 840)
            hx, hy = fx + (x - fx) * g - 5 * z[k] * np.sign(fx - mid) * 0 - .12 * lift[k] * np.sign(fx - mid), yy + low * g - lift[k] + 9 * z[k] * near
            return bx * (1 - t) + hx * t, np.where(t < 1, by * (1 - t) + hy * t, hy)
        return f

    def arm(k):
        sgn = -1 if k == 0 else 1
        p = (mid + sgn * (92 if who == 'boy' else 80), 480)
        sw = z[1 - k] * near                                        # swings with the other leg

        def f(x, y):
            t = np.clip((y - p[1]) / 220, 0, 1)
            x = x - sgn * 16 * max(sw, 0) * t                       # a hand in front comes in a little
            y = p[1] + (y - p[1]) * (1 + (.07 if sw > 0 else .13) * sw)
            x = x + (x - (p[0] + sgn * 52)) * .10 * sw * t
            x, y = rot(x, y, *p, -sgn * (2 + .5 * breath * .5 + 2 * abs(sw)))
            return body(x, y)
        return f
    tail = 0 if step is None else 9 * np.sin(PI2 * step - .9)

    def torso(x, y):                                                # the body and both arms, warped as one picture
        i, j = x.astype(int), y.astype(int)
        x0 = x
        if who == 'girl' and tail:                                  # her braid sways with the walk
            bx = mid + 55 if v == 'b' else mid - 125
            x = x + tail * np.clip((y - 420) / 170, 0, 1) * np.clip(1.6 - np.abs(x - bx) / 45, 0, 1) * (y < 640)
        X, Y = body(x, y)
        for k in (0, 1):
            w = P[v + 'w%d' % k][j, i]
            ax, ay = arm(k)(x0, y)
            X, Y = X * (1 - w) + ax * w, Y * (1 - w) + ay * w
        return X, Y
    F = Frame(mid)
    order = (0, 1) if z[1] * near >= z[0] * near else (1, 0)
    for k in order:
        F.add(P[v + 'leg%d' % k], leg(k), 1 if step is None or z[k] * near > -.3 else .93)
    F.add(P[v + 'torso'], torso)
    F.add(P[v + 'head'], lambda x, y: body(*rot(x, y, mid, 440, -roll * .6)))
    return F.image()


def frames(who, tone):
    """Every picture of a skin: name -> image."""
    P = load(who, tone)
    out = {'idle': side(P, who, arms=(2, 2), elbows=(5, 5))}
    for n in range(8):
        out['walk_%d' % n] = walk_side(P, who, n)
        out['idle_%d' % n] = idle_side(P, who, n)
    for n, j in enumerate(JUMPS):
        out['jump_%d' % n] = side(P, who, **j)
    out['td/east'] = out['idle']
    for n in range(8):
        out['td/walk_east_%d' % n] = out['walk_%d' % n]
    for n in range(4):
        out['td/idle_east_%d' % n] = out['idle_%d' % (n * 2)]
    for d, v in (('south', 'f'), ('north', 'b')):
        out['td/' + d] = upright(P, who, v)
        for n in range(8):
            out['td/walk_%s_%d' % (d, n)] = upright(P, who, v, step=n / 8)
        for n in range(4):
            out['td/idle_%s_%d' % (d, n)] = upright(P, who, v, breath=7 * np.sin(PI2 * n / 4))
    for k in [k for k in out if k.startswith('td/')]:                # a maze draws them smaller
        out[k] = out[k].resize((round(out[k].width * .78), round(out[k].height * .78)), Image.LANCZOS)
    for k in [k for k in out if 'east' in k]:
        out[k.replace('east', 'west')] = out[k].transpose(Image.FLIP_LEFT_RIGHT)
    return out


def make(job):
    skin, sheet = job
    pics = frames(*SKINS[skin])
    if sheet:
        rows = [['idle'] + ['idle_%d' % n for n in range(8)], ['walk_%d' % n for n in range(8)], ['jump_%d' % n for n in range(4)]]
        rows += [['td/' + d] + ['td/walk_%s_%d' % (d, n) for n in range(8)] for d in ('south', 'north')]
        w, h = pics['idle'].size
        im = Image.new('RGBA', (w * 9, h * len(rows)), (150, 190, 215, 255))
        for r, row in enumerate(rows):
            for c, k in enumerate(row):
                im.alpha_composite(pics[k], (c * w, r * h))
        im.convert('RGB').resize((im.width * 3 // 2, im.height * 3 // 2), Image.LANCZOS).save(os.path.join(sheet, skin + '.png'))
    else:
        d = os.path.join(ROOT, 'assets', 'heroes', skin)
        os.makedirs(os.path.join(d, 'td'), exist_ok=True)
        for k, im in pics.items():
            im.save(os.path.join(d, k + '.png'), optimize=True)
    return '%s: %d frames, %d x %d' % ((skin, len(pics)) + pics['idle'].size)


if __name__ == '__main__':
    sheet = sys.argv[2] if sys.argv[1:2] == ['--sheet'] else None
    with ProcessPoolExecutor(4) as pool:
        for line in pool.map(make, [(s, sheet) for s in sys.argv[3:] or SKINS]):
            print(line)
