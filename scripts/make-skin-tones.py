# Finds a character's skin by colour, for make-fruitdrop-skins.py (which sets REF to the character's own skin colour first):
# close to REF in chroma, light enough, and clearly redder than green; specks under 12 px are dropped.
# Needs Python with numpy and scipy (the ComfyUI venv has them).
import numpy as np
from scipy import ndimage

REF = np.array([245, 185, 155.])                                    # the skin, lit side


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
