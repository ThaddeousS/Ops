# Makes a backdrop repeat sideways: its left and right edges are brought together in the middle, the join is painted over by
# the local ComfyUI (Z-Image Turbo with ControlNet inpainting; it must be running), and the picture is turned back, so its
# framing stays as it was and only its two edges change.
# Usage (the ComfyUI venv's Python):
#   python scripts/make-seamless.py try <farm|mountains|forest> <out folder> <seed ...>   candidates, the join in the middle
#   python scripts/make-seamless.py draft ...                                              the same, quicker and less crisp
#   python scripts/make-seamless.py keep <name> <candidate.png>                           writes it to assets/
# then npm run backgrounds, npm run fruitdrop and npm run wingit. Run it on the picture as painted, not on a finished one.
import io, json, os, sys, uuid, time, urllib.parse, urllib.request
import numpy as np
from PIL import Image, ImageFilter
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
URL = os.environ.get('COMFY_URL', 'http://127.0.0.1:8188')
FLAT = 'flat cartoon game background illustration, clean shapes, soft colours, '
# file, prompt, what to repaint: (left, right) as shares of the width at the top, middle and bottom
PICS = {
    'farm': ('fruitdrop/backdrop.jpg', 'Cartoon game background: a clear blue sky with one wide puffy white cloud, soft rolling green hills with one continuous smooth ridge line, an unbroken straight wooden fence running across the whole picture, a wide meadow of grass with a few small flowers in front', [(.40, .60), (.36, .64), (.40, .60)]),
    'mountains': ('backgrounds/mountains.jpg', FLAT + 'layers of misty teal and blue mountains fading into haze, green foothills, and dark pine forest hills along the bottom, continuous ridge lines, pale turquoise sky', [(.40, .60), (.36, .64), (.34, .66)]),
    'forest': ('backgrounds/forest.jpg', FLAT + 'a deep misty forest, tall straight tree trunks fading into teal haze, round bushes, ferns and mossy ground, a brown earth path along the bottom edge', [(.38, .56), (.38, .54), (.36, .56)], .02, .8),
}

def req(path, data=None, kind='application/json'):
    r = urllib.request.Request(URL + path, data=data)
    if data is not None: r.add_header('Content-Type', kind)
    return urllib.request.urlopen(r, timeout=120).read()

def upload(im):
    b = io.BytesIO(); im.save(b, 'PNG'); m = uuid.uuid4().hex
    body = ('--%s\r\nContent-Disposition: form-data; name="image"; filename="seam_%s.png"\r\nContent-Type: image/png\r\n\r\n' % (m, m[:8])).encode() + b.getvalue() + ('\r\n--%s--\r\n' % m).encode()
    return json.loads(req('/upload/image', body, 'multipart/form-data; boundary=' + m))['name']

def node(kind, **i): return {'class_type': kind, 'inputs': i}

def paint(im, mask, prompt, seed, denoise=1.0):
    g = {'u': node('UNETLoader', unet_name='z_image_turbo_fp8_e4m3fn.safetensors', weight_dtype='default'),
         'c': node('CLIPLoader', clip_name='qwen_3_4b.safetensors', type='lumina2', device='default'),
         'v': node('VAELoader', vae_name='ae.safetensors'), 'm': node('ModelSamplingAuraFlow', model=['u', 0], shift=3.0),
         'p': node('CLIPTextEncode', text=prompt, clip=['c', 0]), 'n': node('ConditioningZeroOut', conditioning=['p', 0]),
         'i': node('LoadImage', image=upload(im)), 'mi': node('LoadImage', image=upload(mask.convert('RGB'))), 'mm': node('ImageToMask', image=['mi', 0], channel='red'),
         'cp': node('ModelPatchLoader', name='Z-Image-Turbo-Fun-Controlnet-Union-2.1.safetensors'),
         'cn': node('ZImageFunControlnet', model=['m', 0], model_patch=['cp', 0], vae=['v', 0], strength=.9, inpaint_image=['i', 0], mask=['mm', 0]),
         'e': node('VAEEncode', pixels=['i', 0], vae=['v', 0]), 'l': node('SetLatentNoiseMask', samples=['e', 0], mask=['mm', 0]),
         'k': node('KSampler', seed=seed, steps=9, cfg=1.0, sampler_name='res_multistep', scheduler='simple', denoise=denoise, model=['cn', 0], positive=['p', 0], negative=['n', 0], latent_image=['l', 0]),
         'd': node('VAEDecode', samples=['k', 0], vae=['v', 0]), 'o': node('PreviewImage', images=['d', 0])}
    pid = json.loads(req('/prompt', json.dumps({'prompt': g, 'client_id': 'seam'}).encode()))['prompt_id']
    for _ in range(1200):
        h = json.loads(req('/history/' + pid)).get(pid)
        if h:
            if h['status']['status_str'] != 'success': raise RuntimeError(h['status']['messages'])
            e = h['outputs']['o']['images'][0]
            return Image.open(io.BytesIO(req('/view?' + urllib.parse.urlencode(e)))).convert('RGB')
        time.sleep(.5)
    raise RuntimeError('timed out')

# the painted strip's tint is a little off: shift it so it agrees with the picture along both of its sides
def match(big, crop, L, R):
    b, c = np.asarray(big).astype(float), np.asarray(crop).astype(float); H, W = b.shape[:2]; n = int(.03 * W); ds = []
    for edge, side in ((L, 1), (R, -1)):
        cols = np.clip(edge[:, None].astype(int) + side * np.arange(n)[None], 0, W - 1); d = np.median((c - b)[np.arange(H)[:, None], cols], 1)
        k = int(.03 * H); at = np.arange(H)[:, None] + np.arange(2 * k + 1)[None]; one = np.ones(2 * k + 1) / (2 * k + 1)
        d = np.stack([np.median(np.pad(d[:, i], k, 'edge')[at], 1) for i in range(3)], 1)
        ds.append(np.stack([np.convolve(np.pad(d[:, i], k, 'edge'), one, 'valid') for i in range(3)], 1))
    t = np.clip((np.arange(W)[None] - L[:, None]) / (R - L)[:, None], 0, 1)[..., None]
    return Image.fromarray(np.clip(b + ds[0][:, None] * (1 - t) + ds[1][:, None] * t, 0, 255).round().astype(np.uint8))

name = sys.argv[2]; file, prompt, band, *start = PICS[name]; path = os.path.join(ROOT, file)
if sys.argv[1] == 'keep':
    a = np.asarray(Image.open(sys.argv[3]).convert('RGB'))
    Image.fromarray(np.roll(a, -(a.shape[1] // 2), 1)).save(path, quality=88 if name != 'farm' else 92); print(path, os.path.getsize(path))
else:
    a = np.asarray(Image.open(path).convert('RGB')); a = np.roll(a, a.shape[1] // 2, 1); H, W = a.shape[:2]
    x0 = max(0, (W - H) // 2); crop = Image.fromarray(a[:, x0:x0 + min(W, H)]); cw = crop.width     # a square round the join
    y = np.linspace(0, 1, H); L = np.interp(y, [.15, .5, .85], [b[0] for b in band]) * W - x0; R = np.interp(y, [.15, .5, .85], [b[1] for b in band]) * W - x0; x = np.arange(cw)[None]
    hard = Image.fromarray((((x > L[:, None]) & (x < R[:, None])) * 255).astype(np.uint8))
    f = .02 * W; soft = np.clip(np.minimum(x - L[:, None], R[:, None] - x) / f, 0, 1)[..., None]; soft = soft * soft * (3 - 2 * soft)
    first = crop
    if start:                                              # begin from another stretch of the picture, mirrored, instead of from nothing
        lo, hi = min(b[0] for b in band), max(b[1] for b in band); w = int((hi - lo) * W) + 2; at = int(lo * W); s0 = int(start[0] * W)
        p = a.copy(); p[:, at:at + w] = a[:, s0:s0 + w][:, ::-1]; p = p[:, x0:x0 + cw]
        first = Image.fromarray((p * soft + np.asarray(crop) * (1 - soft)).round().astype(np.uint8))
    for seed in map(int, sys.argv[4:]):
        small = paint(first.resize((1024, 1024), Image.LANCZOS), hard.resize((1024, 1024)), prompt, seed, start[1] if start else 1.0)
        big = match(small.resize(crop.size, Image.LANCZOS), crop, L, R)
        if cw > 1100 and sys.argv[1] == 'try':                                      # drawn again at full size, for crisp edges
            s = cw // 16 * 16; mix = Image.fromarray((np.asarray(big) * soft + np.asarray(crop) * (1 - soft)).round().astype(np.uint8))
            big = paint(mix.resize((s, s), Image.LANCZOS), hard.resize((s, s)), prompt, seed, .35).resize(crop.size, Image.LANCZOS); big = match(big, crop, L, R)
        out = a.copy(); out[:, x0:x0 + cw] = (np.asarray(big) * soft + np.asarray(crop) * (1 - soft)).round().astype(np.uint8)
        Image.fromarray(out).save(os.path.join(sys.argv[3], '%s_%d.png' % (name, seed))); print(name, seed, flush=True)
