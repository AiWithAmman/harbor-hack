"""Packs Poly Haven textures and the HDRI sky for the web. Run: python tools/textures.py <source folder>"""
import math, os, sys
import cv2
import numpy as np
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(__file__), '..', 'public'); TEX = f'{OUT}/textures'
os.makedirs(TEX, exist_ok=True)
def save(name, im, q): cv2.imwrite(f'{TEX}/{name}.webp', im, [cv2.IMWRITE_WEBP_QUALITY, q])
SETS = dict(limestone='beige_wall_001', brick='exterior_wall_cladding', redbrick='red_brick_03', stucco='white_stucco', concrete='concrete_wall_008', slab='concrete_floor_worn_001',
            asphalt='aerial_asphalt_01', parking='asphalt_04', paver='red_brick_pavers', corrugated='corrugated_iron_02', metal='blue_metal_plate', wood='wood_planks_grey',
            roof='gravel_floor_02', palmbark='palm_tree_bark', lawn='forrest_ground_01', lawn2='leafy_grass', sand='coast_sand_01', mud='brown_mud_leaves_01')
for name, src in SETS.items():
    size = 1024
    for k, suf, q in (('Diffuse', 'color', 82), ('nor_gl', 'normal', 88), ('arm', 'arm', 80)):
        p = f'{SRC}/tex/{src}_{k}.jpg'
        if name in ('lawn', 'lawn2', 'sand', 'mud') and k == 'arm' or name == 'metal' and k == 'Diffuse': continue
        im = cv2.imread(p); im = cv2.resize(im, (size // 2,) * 2 if k == 'arm' else (size, size), interpolation=cv2.INTER_AREA)
        if name in ('limestone', 'brick', 'stucco', 'concrete', 'slab', 'corrugated', 'wood') and k == 'Diffuse':   # neutral base so model tints read true
            f = im.astype(np.float32) / 255; lin = f ** 2.2; m = lin.reshape(-1, 3).mean(0); target = .52 if name in ('limestone', 'stucco', 'concrete') else .42
            lin = lin / m * target; im = (np.clip(lin, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
        save(f'{name}_{suf}', im, q)
for t in ('oak', 'bush', 'shrub'):
    im = cv2.imread(f'{SRC}/out/{t}_leaf.png', -1); cv2.imwrite(f'{TEX}/{t}_leaf.webp', im, [cv2.IMWRITE_WEBP_QUALITY, 88])

# sky: turn the panorama so its sun stands where it is over Galveston at 7 PM on April 2: due west, keep the upper part as a square-root coded picture
AZ = math.atan2(-.03, -1)                                        # three.js x = east, z = south
def turn(im):
    h, w = im.shape[:2]; lum = im.sum(2); y, x = np.unravel_index(np.argmax(cv2.GaussianBlur(lum, (0, 0), w / 1024)), lum.shape)
    want = (AZ / math.tau + .5) % 1 * w; return np.roll(im, int(round(want - x)), 1), math.pi / 2 - (y + .5) / h * math.pi
sky, el = turn(cv2.imread(f'{SRC}/hdr/dusk8k.hdr', -1)); print('sun elevation', math.degrees(el))
print('sun direction', [round(v, 4) for v in (math.cos(el) * math.cos(AZ), math.sin(el), math.cos(el) * math.sin(AZ))])
h, w = sky.shape[:2]; top = sky[:int(h * .53)]; hz = sky[int(h * .485):int(h * .497)].reshape(-1, 3).mean(0)[::-1]; print('horizon colour', hz, 'mean', top.reshape(-1, 3).mean(0)[::-1])
enc = np.sqrt(np.clip(top / 4, 0, 1)) * 255 + np.random.default_rng(0).uniform(0, 1, top.shape[:2])[..., None]
enc = np.clip(enc, 0, 255).astype(np.uint8); print(enc.shape)
for n, ww in (('sky', 8192), ('sky_small', 4096)): cv2.imwrite(f'{TEX}/{n}.webp', cv2.resize(enc, (ww, enc.shape[0] * ww // w), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 95])
env, _ = turn(cv2.imread(f'{SRC}/hdr/dusk1k.hdr', -1)); env = cv2.resize(env, (512, 256), interpolation=cv2.INTER_AREA); lum = env.max(2, keepdims=True); env = env * np.minimum(1, 9 / np.maximum(lum, 1e-6))
g = np.array((.07, .085, .09), np.float32); v = (np.arange(256) + .5) / 256; k = np.clip((v - .5) / .02, 0, 1)[:, None, None]; env = env * (1 - k) + g * k
cv2.imwrite(f'{TEX}/env.hdr', env.astype(np.float32))

# ocean normal map from a directional wave spectrum
N = 512; rng = np.random.default_rng(3); f = np.fft.fftfreq(N) * N; kx, ky = np.meshgrid(f, f); kk = np.hypot(kx, ky); kk[0, 0] = 1
ang = np.arctan2(ky, kx) - .6; S = np.exp(-(3.2 / kk) ** 2) / kk ** 3.35 * (np.cos(ang / 1) ** 2 * .8 + .2); S[kk > 170] = 0; S[0, 0] = 0
H = np.fft.ifft2((rng.normal(size=(N, N)) + 1j * rng.normal(size=(N, N))) * np.sqrt(S)).real; H /= H.std()
gx, gy = (np.roll(H, -1, 1) - np.roll(H, 1, 1)), (np.roll(H, -1, 0) - np.roll(H, 1, 0)); s = 1 / np.sqrt((gx ** 2 + gy ** 2).mean()) * .42; n = np.dstack([-gx * s, -gy * s, np.ones_like(H)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
save('waves', ((np.dstack([np.clip(H * .16 + .5, 0, 1) * 2 - 1, n[..., 1], n[..., 0]]) * .5 + .5) * 255).astype(np.uint8), 95)
r = np.zeros((256, 256)); 
for o in range(1, 6): a = rng.normal(size=(2 ** (o + 1),) * 2); a = np.pad(a, 2, mode='wrap'); big = cv2.resize(a, None, fx=256 / 2 ** (o + 1), fy=256 / 2 ** (o + 1), interpolation=cv2.INTER_CUBIC); c = int(2 * 256 / 2 ** (o + 1)); r += big[c:c + 256, c:c + 256] * .62 ** o
r = (r - r.min()) / (r.max() - r.min()); save('noise', cv2.merge([(r * 255).astype(np.uint8)] * 3), 90)
for m in ('ground', 'depth', 'glow'): im = cv2.imread(f'{OUT}/world/{m}.png', -1); cv2.imwrite(f'{TEX}/{m}.webp', im, [cv2.IMWRITE_WEBP_QUALITY, 90]); 
