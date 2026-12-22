# Part of campus.py: terrain, ground mask, shoreline depth and planting
import cv2
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
X0, X1, Y0_, Y1 = -560, 640, -330, 560
W, H_ = X1 - X0, Y1 - Y0_
def raster(poly, res=1):
    im = np.zeros((int(H_ * res), int(W * res)), np.uint8); f_ = lambda r: np.round((np.array(r.coords) - (X0, Y0_)) * res * 16).astype(np.int32)
    for p in getattr(poly, 'geoms', [poly]):
        if p.geom_type != 'Polygon': continue
        cv2.fillPoly(im, [f_(p.exterior)] + [f_(r) for r in p.interiors], 255, cv2.LINE_8, 4)
    return im > 0
def noise(size, seed, amp=.55, oct_=5):
    r_ = np.random.default_rng(seed); out = np.zeros((H_, W)); a = 1
    for o in range(oct_):
        n = max(2, int(size / 2 ** o)); g_ = r_.normal(size=(H_ // n + 4, W // n + 4)); yy, xx = np.mgrid[0:H_, 0:W] / n; out += a * map_coordinates(g_, (yy, xx), order=3, mode='wrap'); a *= amp
    return out / out.std()
region = Polygon([(X0, Y0_), (X1, Y0_), (X1, Y1), (X0, Y1)])
inside = raster(M.land.intersection(region)); dist = distance_transform_edt(inside) - distance_transform_edt(~inside)
hard_d = distance_transform_edt(~raster(M.bulkhead.buffer(1))); hardw = hard_d < 16
marsh_poly = unary_union([Polygon(M.L(P, '172,0 185,75 198,145 222,180 235,240 240,290 262,315 300,323 340,335 362,347 385,328 410,318 425,316 412,262 392,225 388,195 372,190 330,262 300,255 270,225 262,190 292,130 340,60 360,30 300,-20 262,-110 270,-215 120,-215')),
                          M.pond.buffer(16)]).difference(M.roads.buffer(7))
marsh = gaussian_filter(raster(marsh_poly).astype(float), 5)
n1, n2, n3 = noise(46, 1), noise(17, 2), noise(120, 3)
flat_zone = gaussian_filter(raster(M.hard.buffer(7).intersection(region)).astype(float), 3)
soft = np.where(dist > 0, np.minimum(G, .04 + dist * .13 + .02 * np.sin(dist)), np.maximum(-4.2, dist * .09))
low = np.where(dist > 0, np.minimum(soft, .62 + .42 * n1 + .16 * n2), soft)
h = soft * (1 - marsh) + low * marsh
north = gaussian_filter(raster(M.land.intersection(region).difference(M.parkway.buffer(400, single_sided=True) if False else Polygon(M.L(P, '383,55 440,-48 545,-188 740,-254 930,-303 1300,-420 1300,900 -400,900')))).astype(float), 6)
h += np.where(dist > 8, .22 * n1 * np.clip(north, 0, 1), 0) * (1 - marsh)
h = np.where(hardw, np.where(dist > 4.5, G, np.where(dist > 0, -1, -4.2)), h)
fz_ = np.clip(flat_zone * 1.6, 0, 1); h = np.where(dist > 1, h * (1 - fz_) + (G) * fz_, h)
hsm = gaussian_filter(h, 1.2); h = np.where(hardw, h, hsm)
flat('concrete', M.bulkhead.buffer(6.5).intersection(M.land).difference(unary_union([M.roads, M.lots_u, M.built])), G + .05, (.92, .9, .86))
def ground(x, y): i, j = int(np.clip(y - Y0_, 0, H_ - 1)), int(np.clip(x - X0, 0, W - 1)); return h[i, j]
STEP = 4; gx, gy = np.arange(0, W + 1, STEP), np.arange(0, H_ + 1, STEP); hg = h[np.clip(gy, 0, H_ - 1)][:, np.clip(gx, 0, W - 1)]
for i in range(len(gy) - 1):
    for j in range(len(gx) - 1):
        z4 = hg[i, j], hg[i, j + 1], hg[i + 1, j + 1], hg[i + 1, j]
        if max(z4) < -1.6: continue
        x, y = X0 + gx[j], Y0_ + gy[i]; quad('terrain', (x, y, z4[0]), (x + STEP, y, z4[1]), (x + STEP, y + STEP, z4[2]), (x, y + STEP, z4[3]))
flat('terrain', M.island.difference(region.buffer(-.1)), G - .02)
# mask: R sand, G wild growth, B worn dirt
sand = np.clip(1.25 - (dist + 2.2 * n2) / 11, 0, 1) * (dist > -30) * ~hardw; sand = np.where(marsh > .4, np.clip(1.1 - (dist + 2 * n2) / 7, 0, 1), sand)
wild = np.clip(np.maximum(marsh * 1.2, np.clip(north + .25 * n2 * (north > .1), 0, 1)), 0, 1); east = np.zeros_like(h); east[:, int(330 - X0):] = 1; wild = np.maximum(wild, gaussian_filter(east, 6) * np.clip(.7 + .4 * n1, 0, 1))
dirt = np.clip((n1 * .7 + n2 * .5 - 1.5) * .8, 0, 1) * .8; dirt = np.maximum(dirt, np.clip(1 - distance_transform_edt(~raster(M.hard.intersection(region))) / 1.6, 0, .6)); near_wet = np.clip(1 - np.abs(h - .1) / .35, 0, 1) * marsh; dirt = np.maximum(dirt, near_wet)
im = np.dstack([dirt, wild, sand]); im = (np.clip(im, 0, 1) * 255).astype(np.uint8)[::-1]
cv2.imwrite(f'{OUT}/ground.png', cv2.resize(im, (1200, 890), interpolation=cv2.INTER_AREA))
dep = (np.clip(-h / 4, 0, 1) * 254 + 1).astype(np.uint8); dep[h > 0] = 0; cv2.imwrite(f'{OUT}/depth.png', dep[::-1])

# ---- planting
no_tree = prep(M.hard.buffer(3.2)); nobush = prep(unary_union([M.hard.buffer(1.3), M.parkway.interpolate(ft).buffer(20)])); landp = prep(M.land.buffer(-3)); quad_free = Point(M.quad_center).buffer(26); wildp = prep(Polygon(M.L(P, '383,55 440,-48 545,-188 740,-254 930,-303 1300,-420 1300,900 -400,900')).buffer(4))
taken = []
def free(x, y, d_): return all((x - a_) ** 2 + (y - b_) ** 2 > d_ * d_ for a_, b_ in taken)
def green(v=.12): t = random.uniform(-v, v); return (1 + t * .9, 1 + t * .5, 1 + t * .7)
near_path = prep(unary_union([M.paths, M.front_walk, M.lots_u, M.loop, M.pier_road, M.clipper, M.parkway]).buffer(11))
sight = unary_union([quad_free, LineString([M.quad_center, P(545, 95)]).buffer(14), LineString([P(640, 175), M.quad_center]).buffer(13), LineString([P(470, 300), P(470, 240)]).buffer(9), LineString([(-224, 194), (-196, 252)]).buffer(17), Polygon([(262, 368), (120, 500), (90, 430)]).buffer(-6), LineString([(-27, 197), (-84, 208)]).buffer(9), LineString([(48, 146), (-16, 208)]).buffer(15), LineString([(104, 58), (0, 160)]).buffer(7)])
nosight = prep(sight)
def oaks(n, test, d_, s0, s1):
    k = 0
    for _ in range(60000):
        if k >= n: break
        x, y = random.uniform(-430, 420), random.uniform(-90, 520); p = Point(x, y)
        if not test(p) or no_tree.contains(p) or nosight.contains(p) or not landp.contains(p) or ground(x, y) < .95 or not free(x, y, d_): continue
        taken.append((x, y)); k += 1; put('oak', x, y, ground(x, y) - .12, s=random.uniform(s0, s1), tint=green())
grove = Polygon(M.L(P, '388,190 400,240 425,268 470,296 560,322 480,318 410,312 385,262 372,215')).buffer(3)
oaks(42, lambda p: grove.contains(p), 5.5, .75, 1.25)
oaks(150, lambda p: near_path.contains(p) and wildp.contains(p), 10.5, .8, 1.3)
oaks(90, lambda p: not wildp.contains(p), 13, .6, 1.05)
# palms: entrance, loop road, residence halls and waterfront
nopalm = prep(LineString([(-24, 196), (-80, 206)]).buffer(16))
def palms(line, step, off=0, jitter=.6):
    q = line if not off else line.parallel_offset(abs(off), 'left' if off > 0 else 'right')
    for t in np.arange(step / 2, q.length, step):
        p = q.interpolate(t); x, y = p.x + random.uniform(-jitter, jitter), p.y + random.uniform(-jitter, jitter)
        if nobush.contains(Point(x, y)) or not landp.contains(Point(x, y)) or ground(x, y) < 1.2 or nopalm.contains(Point(x, y)): continue
        taken.append((x, y)); put(random.choice(('palm', 'palm2')), x, y, ground(x, y) - .05, s=random.uniform(.85, 1.2), tint=green(.08))
palms(M.loop, 13, 9.8); palms(LineString(M.L(P, '505,-20 540,30 548,60')), 8); palms(M.pier_road, 16, -7.4)
for k in ('atlantic', 'pacific'): palms(LineString(polys[k].buffer(5).exterior.coords), 13)
palms(LineString(polys['ocsb'].buffer(6).exterior.coords), 11); palms(LineString(polys['library'].buffer(6).exterior.coords), 17)
for a_, b_ in ((604, 20), (606, 40), (604, 70), (590, 80), (560, 20)): x, y = P(a_, b_); put('palm', x, y, s=random.uniform(1, 1.2))
# shrubs against the buildings
for k, poly in polys.items():
    if k in ('warehouse', 'warehouse2', 'seaaggie', 'marineops', 'wetlands'): continue
    ln = poly.buffer(1.1, join_style=2).exterior
    for t in np.arange(0, ln.length, 1.15):
        p = ln.interpolate(t)
        if (int(t / 13) + len(k)) % 3 == 0 or M.plaza.contains(p) or M.lots_u.buffer(1).contains(p): continue
        put('shrub', p.x + random.uniform(-.3, .3), p.y + random.uniform(-.3, .3), G, s=random.uniform(.6, 1.0), tint=green(.15))
# wild scrub and marsh
k = 0
for _ in range(90000):
    if k > 620: break
    x, y = random.uniform(-470, 420), random.uniform(-95, 540); p = Point(x, y); g_ = ground(x, y)
    if wildp.contains(p) and marsh[int(np.clip(y - Y0_, 0, H_ - 1)), int(x - X0)] < .4 and not grove.contains(p): continue
    if g_ < .75 or nobush.contains(p) or not landp.contains(p) or n1[int(np.clip(y - Y0_, 0, H_ - 1)), int(x - X0)] < -.1: continue
    k += 1; put(random.choice(('bush', 'bush', 'shrub')), x, y, g_ - .15, s=random.uniform(.6, 1.35), tint=green(.18))
k = 0
for _ in range(200000):
    if k > 9000: break
    x, y = random.uniform(-450, -170), random.uniform(-100, 280); i, j = int(np.clip(y - Y0_, 0, H_ - 1)), int(x - X0); g_ = h[i, j]
    if marsh[i, j] < .35 or g_ < .12 or g_ > 1.5 or sand[i, j] > .55 + random.random() * .4 or nobush.contains(Point(x, y)) or n2[i, j] < random.uniform(-1.6, .6): continue
    k += 1; t = random.random(); put('reed', x, y, g_ - .04, s=random.uniform(.7, 1.5), tint=(1 + .35 * t, 1 + .12 * t, .9 - .2 * t))
# riprap on the exposed corners
for ln in (LineString(M.L(P, '470,319 530,325 590,330 625,334')), LineString(M.L(P, '318,163 332,170 346,178')), LineString(M.L(P, '262,315 240,290'))):
    for t in np.arange(0, ln.length, .8):
        p = ln.interpolate(t); o_ = random.gauss(-1, 1.7); put(random.choice(('rock_a', 'rock_b')), p.x + random.uniform(-1, 1), p.y + o_, .1 + random.uniform(-.3, .5), s=random.uniform(1.6, 4.2))
# trash along the tide line for the marine debris stop
tide = LineString(M.L(P, '280,320 300,321 340,333 362,344 385,326 410,316 440,313'))
for _ in range(130):
    p = tide.interpolate(random.random() * tide.length); x, y = p.x + random.uniform(-1, 3), p.y + random.uniform(-1, 8)
    if .05 < ground(x, y) < 1.4: put(random.choice(('bottle', 'bottle', 'jerrycan', 'crate', 'tyre', 'bottle')), x, y, ground(x, y) + .04, s=random.uniform(1, 1.5))
for a_, b_ in ((408, 309), (392, 318), (378, 326), (345, 328)): x, y = P(a_, b_); put('drum', x + 1, y + 3, ground(x + 1, y + 3), s=1.05)
