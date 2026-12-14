# Makes the Kid's darker skin-tone versions from assets/heroes/kid/: every side-view frame (idle, walk, idle cycle, jump)
# with only the skin recoloured, and the same for the maze frames in td/, into assets/heroes/kid_medium/ and
# assets/heroes/kid_dark/. Then run npm run heroes.
# The skin is found by colour: close to the Kid's skin colour in chroma, light enough, and clearly redder than green
# (the sweater and shorts are not); specks under 12 px are dropped. Each skin pixel is multiplied per channel by
# target / REF, so shading and outlines keep their shape.
# Needs Python with numpy, scipy and Pillow (the ComfyUI venv has them):
#   D:/ComfyUI/ComfyUI/.venv/Scripts/python.exe scripts/make-skin-tones.py
import os
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'assets', 'heroes', 'kid')
REF = np.array([245, 185, 155.])                                    # the Kid's skin, lit side
TONES = {'kid_medium': [198, 134, 92], 'kid_dark': [96, 62, 46]}   # each darker than the last


def skin_mask(im):
    rgb = im[..., :3].astype(float)
    ch = rgb / (rgb.sum(-1)[..., None] + 1e-6)
    d = np.sqrt(((ch - REF / REF.sum()) ** 2).sum(-1))              # distance in chroma
    v = rgb.max(-1) / 255
    w = (np.clip(1 - (d - .04) / .035, 0, 1) * np.clip((v - .45) / .15, 0, 1)
         * np.clip((rgb[..., 0] - rgb[..., 1] - 22) / 14, 0, 1) * (im[..., 3] > 0))
    lab, n = ndimage.label(w > .5)                                  # keep real skin areas, drop specks
    keep = np.zeros(w.shape, bool)
    for i, size in enumerate(ndimage.sum(np.ones_like(w), lab, range(1, n + 1)), 1):
        if size >= 12:
            keep |= lab == i
    return w * ndimage.binary_dilation(keep, iterations=2)          # soft edges next to kept areas still blend


def maze_mask(im):
    """The maze art: its skin and its sweater / shorts share a hue, so this goes by red minus blue (lit skin about 96, shaded
    skin over 130, the sweater about 60; the hair is too dark): sure areas (over 80) grow up to 3 px into neighbours over 50,
    which stops at outlines, then holes inside an area (eyes, mouth, shine) are filled."""
    rgb = im[..., :3].astype(float); a = im[..., 3] > 0
    v = rgb.max(-1) / 255; rb = rgb[..., 0] - rgb[..., 2]
    hue = np.degrees(np.arctan2(np.sqrt(3) * (rgb[..., 1] - rgb[..., 2]), 2 * rgb[..., 0] - rgb[..., 1] - rgb[..., 2]))
    warm = (hue > 8) & (hue < 40) & (v > .5) & a
    lab, n = ndimage.label((rb >= 80) & warm & (v >= .78))           # bright enough: not the leather backpack (0.47 to 0.75)
    keep = np.zeros(a.shape, bool)
    for i, size in enumerate(ndimage.sum(np.ones(a.shape), lab, range(1, n + 1)), 1):
        if size >= 12:
            keep |= lab == i
    grown = ndimage.binary_dilation(keep, iterations=3, mask=(rb >= 50) & warm) | keep
    lab2, n2 = ndimage.label(grown)
    filled = np.zeros(a.shape, bool)
    for i in range(1, n2 + 1):
        filled |= ndimage.binary_fill_holes(lab2 == i)
    return np.clip(ndimage.gaussian_filter(filled.astype(float), .6) * 1.3, 0, 1) * a


def recolour(im, target, maze=False):
    w = (maze_mask(im) if maze else skin_mask(im))[..., None]
    rgb = im[..., :3].astype(float)
    new = np.clip(rgb * (np.array(target) / REF), 0, 255)
    out = im.copy()
    out[..., :3] = (rgb * (1 - w) + new * w).round().astype(np.uint8)
    return out


def main():
    for tone, target in TONES.items():
        n = 0
        for sub in ('', 'td'):                                          # side-view frames, then the maze (top-down) frames
            src, dst = os.path.join(SRC, sub), os.path.join(ROOT, 'assets', 'heroes', tone, sub)
            if not os.path.isdir(src):
                continue
            os.makedirs(dst, exist_ok=True)
            for f in sorted(os.listdir(src)):
                if f.endswith('.png'):
                    im = np.array(Image.open(os.path.join(src, f)).convert('RGBA'))
                    Image.fromarray(recolour(im, target, maze=sub == 'td')).save(os.path.join(dst, f))
                    n += 1
        print(tone, n, 'frames')


if __name__ == '__main__':
    main()
