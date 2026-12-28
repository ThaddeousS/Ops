# Makes the skin tones of Fruit Drop's characters from assets/fruitdrop/boy.png and girl.png (sheets of 5 x 2 cells):
# <who>_medium.png and <who>_dark.png hold only the skin, recoloured, see-through everywhere else, and are drawn over the
# character. Then run npm run fruitdrop. The skin is found by colour, as in make-skin-tones.py (whose mask this uses),
# in the top 60% of each cell only: the boots further down are close to it. That mask leaves out shaded and blushing skin,
# which would show as light edges on the dark tone, so it then grows a few px into neighbours of skin's hue: redder than
# the yellow shirt, and less red than the hair, the red shirt and the mouth.
# Needs Python with numpy, scipy and Pillow:
#   D:/ComfyUI/ComfyUI/.venv/Scripts/python.exe scripts/make-fruitdrop-skins.py
import importlib.util
import os
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.join(HERE, '..', 'assets', 'fruitdrop')
spec = importlib.util.spec_from_file_location('skins', os.path.join(HERE, 'make-skin-tones.py'))
skins = importlib.util.module_from_spec(spec)
spec.loader.exec_module(skins)
TONES = {'medium': [198, 134, 92], 'dark': [112, 72, 52]}           # the lit side of the skin


def grow(mask, rgb):
    r, g, b = (rgb[..., i].astype(float) for i in range(3))
    gr, br = g / np.maximum(r, 1), b / np.maximum(r, 1)
    skin = (r > 95) & (gr > .47) & (gr < .9) & (br > .3) & (br < .86) & (r - b > 24)
    sure = mask > .5
    big = ndimage.binary_dilation(sure, iterations=7, mask=skin | sure)
    lab, n = ndimage.label(~big)                                    # specks left inside the skin (blush, a crease)
    size = ndimage.sum(np.ones(big.shape), lab, range(n + 1))
    big |= (size[lab] < 14) & ~big & (r > 95) & (gr > .4)
    return np.maximum(mask, np.clip(ndimage.gaussian_filter(big.astype(float), .6) * 1.5, 0, 1) * (big | (mask > 0) | ndimage.binary_dilation(big)))


for who in ('boy', 'girl'):
    im = np.array(Image.open(os.path.join(DIR, who + '.png')).convert('RGBA'))
    h, w = im.shape[:2]
    rgb = im[..., :3].astype(int)
    top = np.zeros((h, w), bool)
    for r in range(2):
        top[int(r * h / 2):int((r + .6) * h / 2)] = True
    # the most common light, warm colour: the character's own lit skin
    warm = top & (im[..., 3] > 250) & (rgb[..., 0] > 215) & (rgb[..., 0] - rgb[..., 2] > 50) & (rgb[..., 1] > 140) & (rgb[..., 0] - rgb[..., 1] > 30) & (rgb[..., 1] - rgb[..., 2] < 60)
    ref = np.median(rgb[warm], axis=0)
    skins.REF = ref.astype(float)
    mask = grow(skins.skin_mask(im) * top, rgb) * top
    for tone, target in TONES.items():
        out = np.zeros_like(im)
        out[..., :3] = np.clip(im[..., :3] * (np.array(target) / ref), 0, 255).round().astype(np.uint8)
        out[..., 3] = (mask * im[..., 3]).round().astype(np.uint8)
        out[out[..., 3] == 0] = 0
        Image.fromarray(out).save(os.path.join(DIR, who + '_' + tone + '.png'))
    print(who, 'skin', ref, round(float(mask.sum() / (im[..., 3] > 0).sum()), 3))
