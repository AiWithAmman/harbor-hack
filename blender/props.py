# Part of campus.py: cars, palms and marsh grass, one group per model
def car(g, L_, W_, r, belt, house, bed=None, pillars=()):
    """Lofted car body. belt: waistline as (x, z). house: glass house height above it as (x, height)."""
    fx, rx = L_ * .315, -L_ * .305; arch = r + .07; hx = [h_[0] for h_ in house]
    X = sorted({round(v, 3) for v in [*np.linspace(-L_ / 2 + .22, L_ / 2 - .22, 15), -L_ / 2, L_ / 2, -L_ / 2 + .07, L_ / 2 - .07, *hx, *[c_ + d_ for c_ in (fx, rx) for d_ in (-arch, -arch * .8, -arch * .4, arch * .4, arch * .8, arch)], *[q + d_ for q in pillars for d_ in (-.05, .05)], *([bed[0], bed[0] + .02, bed[1] - .02, bed[1]] if bed else [])]})
    X = [x for k, x in enumerate(X) if k == 0 or x - X[k - 1] > .012]
    def sec(x):
        u = abs(x) / (L_ / 2); w = W_ / 2 * (1 - .13 * u ** 7 - .03 * u ** 2); zb = float(np.interp(x, *zip(*belt))) - .07 * max(0, u - .94) / .06; lo = .23 + .1 * max(0, u - .85) / .15
        for c_ in (fx, rx): lo = max(lo, r + math.sqrt(arch ** 2 - (x - c_) ** 2)) if abs(x - c_) < arch else lo
        lo = min(lo, zb - .12); h = zb - lo; k = float(np.interp(x, *zip(*house))) if hx[0] <= x <= hx[-1] else 0
        q = [(w * .95, lo), (w, lo + .3 * h), (w * .995, lo + .62 * h), (w * .955, zb - .035), (w * .9, zb)]
        if bed and bed[0] + .01 < x < bed[1] - .01: q += [(w * .86, zb), (w * .84, zb - .42), (w * .5, zb - .42), (0, zb - .42)]
        elif k > .015: q += [(w * .88, zb + .03 * k), (w * (.88 - .19 * min(1, k / .5)), zb + .86 * k), (w * (.88 - .27 * min(1, k / .5)), zb + .975 * k), (0, zb + k + .012)]
        else: q += [(w * .86, zb + .008), (w * .62, zb + .02), (w * .4, zb + .026), (0, zb + .03)]
        return [(x, *v) for v in q]
    top_ = max(h_[1] for h_ in house)
    for a, b in zip(X, X[1:]):
        A, B_ = sec(a), sec(b); m = (a + b) / 2; hm = float(np.interp(m, *zip(*house))) if hx[0] < m < hx[-1] else 0; slope = abs(np.interp(a, *zip(*house)) - np.interp(b, *zip(*house))) / (b - a) if hm else 0; pil = any(abs(m - q) < .055 for q in pillars)
        for k in range(8):
            mat = 'carpaint'
            if hm and k == 5 and not pil: mat = 'carglass'
            if hm and k == 7 and slope > .22: mat = 'carglass'
            if bed and bed[0] < m < bed[1] and k > 4: mat = 'trim'
            for s in (1, -1): q = [(x_, y_ * s, z_) for x_, y_, z_ in (A[k], B_[k], B_[k + 1], A[k + 1])]; quad(mat, *(q if s < 0 else q[::-1]), col=(.035, .035, .038) if mat == 'trim' else (1, 1, 1), g=g)
        quad('trim', (a, -W_ * .4, .24), (a, W_ * .4, .24), (b, W_ * .4, .24), (b, -W_ * .4, .24), (.02, .02, .02), g)
        if min(abs(m - fx), abs(m - rx)) < arch:                            # dark wheel wells
            for s in (1, -1): quad('trim', *((a, s * W_ * .37, .24), (b, s * W_ * .37, .24), (b, s * W_ * .37, .8), (a, s * W_ * .37, .8))[::-s], (.012, .012, .012), g)
    for x, d_ in ((X[0], -1), (X[-1], 1)):
        S_ = sec(x); q = [(x, y_, z_) for _, y_, z_ in S_] + [(x, -y_, z_) for _, y_, z_ in S_[-2::-1]]; face('carpaint', q if d_ > 0 else q[::-1], g=g)
    for x in (fx, rx):
        for s in (1, -1):
            y = s * (W_ / 2 - .13); rod('trim', (x, y - s * .1, r), (x, y + s * .11, r), r, 20, col=(.028, .028, .03), g=g); rod('trim', (x, y + s * .1, r), (x, y + s * .118, r), r * .66, 16, col=(.34, .34, .36), g=g); rod('trim', (x, y + s * .11, r), (x, y + s * .124, r), r * .18, 8, col=(.08, .08, .08), g=g)
            for k in range(5): t = k * math.tau / 5; beam('trim', (x + math.cos(t) * r * .2, y + s * .122, r + math.sin(t) * r * .2), (x + math.cos(t) * r * .62, y + s * .122, r + math.sin(t) * r * .62), .05, .01, (.5, .5, .52), g)
    f, b = L_ / 2, -L_ / 2; zf, zr = (float(np.interp(v, *zip(*belt))) for v in (f, b))
    for s in (1, -1):
        beam('trim', (f - .12, s * W_ * .45, zf - .13), (f + .005, s * W_ * .29, zf - .16), .06, .13, (1.5, 1.5, 1.55), g); beam('trim', (b + .09, s * W_ * .452, zr - .16), (b - .005, s * W_ * .3, zr - .17), .05, .15, (.42, .012, .012), g); x = house[-1][0] - .45; box('carpaint', x, s * (W_ / 2 + .07), float(np.interp(x, *zip(*belt))) + .02, .12, .2, .13, g=g)
    box('trim', f - .005, 0, .34, .04, W_ * .62, .2, col=(.02, .02, .022), g=g); box('trim', f, 0, zf - .2, .03, W_ * .46, .09, col=(.03, .03, .032), g=g); box('trim', b, 0, .32, .04, W_ * .7, .14, col=(.03, .03, .03), g=g); box('trim', b - .01, 0, .56, .02, .32, .15, col=(1.1, 1.1, 1.05), g=g)
car('sedan', 4.75, 1.86, .335, [(-2.38, .93), (-1.9, 1.02), (-.9, .99), (.9, .93), (1.7, .84), (2.38, .66)], [(-1.95, 0), (-1.45, .27), (-.75, .47), (-.1, .5), (.35, .44), (.75, .24), (1.2, 0)], pillars=(-.32,))
car('suv', 4.75, 1.94, .365, [(-2.38, 1.06), (-1.9, 1.1), (1.0, 1.06), (1.8, .99), (2.38, .8)], [(-2.3, 0), (-2.2, .32), (-1.95, .58), (-1, .66), (-.1, .65), (.35, .56), (.75, .3), (1.15, 0)], pillars=(-1.35, -.25))
car('pickup', 5.85, 2.03, .4, [(-2.93, 1.14), (-.95, 1.14), (1.5, 1.12), (2.3, 1.08), (2.93, .92)], [(-.9, 0), (-.82, .4), (-.62, .68), (.2, .74), (.62, .66), (1.02, .38), (1.42, 0)], (-2.82, -.98), pillars=(.05,))
def palm(g, h_, lean, n, seed, F=26, w_=.052, sides=12):
    r_ = random.Random(seed); N = 12; pts = [np.array((lean * (i / N) ** 2, 0, h_ * i / N)) for i in range(N + 1)]
    for i in range(N): t = i / N; rod('palmtrunk', pts[i], pts[i + 1], .23 - .07 * t + (.09 if i == 0 else 0), sides, .23 - .07 * (t + 1 / N), g=g, caps=False)
    top_ = pts[-1]
    for k in range(n):
        a = k * 2.39996; e = 1.25 - 2.15 * (k / n) + r_.uniform(-.1, .1); L_ = r_.uniform(.95, 1.35); d = np.array((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))); hub = top_ + d * L_ - np.array((0, 0, .12 * L_)); beam('frond', top_, hub, .045, .03, (.55, .6, .3), g)
        s_ = np.array((-math.sin(a), math.cos(a), 0)); up = np.cross(d, s_); up = up if up[2] > 0 else -up; dead = k > n * .86; col = (.62, .5, .3) if dead else (r_.uniform(.8, 1.05),) * 3; R = r_.uniform(1.0, 1.25)
        for j in range(F):
            b = (j / (F - 1) - .5) * 4.3; dd = d * math.cos(b) + s_ * math.sin(b); fold = .16 * (1 if j % 2 else -1); pr = np.cross(dd, up); m0 = hub + dd * R * .55 + up * (.1 + fold * .3); m1 = hub + dd * R * r_.uniform(.9, 1.08) - np.array((0, 0, .34 * R * r_.uniform(.7, 1.3)))
            quad('frond', hub, m0 + pr * w_, m0 + up * .03, m0 - pr * w_, col, g); face('frond', [m0 - pr * w_, m0 + pr * w_, m1], tuple(c_ * 1.12 for c_ in col), g)
palm('palm', 8.4, .7, 40, 3); palm('palm2', 6.3, -.4, 36, 8)
palm('palm_lite', 8.4, .7, 40, 3, 9, .13, 5); palm('palm2_lite', 6.3, -.4, 36, 8, 9, .13, 5)  # seen from far away
palm('palm_tiny', 8.4, .7, 22, 3, 5, .27, 4); palm('palm2_tiny', 6.3, -.4, 20, 8, 5, .27, 4)  # only a few pixels tall
r_ = random.Random(4)
for i in range(38):
    a, q = r_.uniform(0, math.tau), r_.uniform(0, .5); x, y = q * math.cos(a), q * math.sin(a); h_ = r_.uniform(.55, 1.15); la, lb = r_.uniform(0, math.tau), r_.uniform(.12, .5); u_ = np.array((math.cos(la + 1.57), math.sin(la + 1.57), 0)) * .0085; t = np.array((math.cos(la), math.sin(la), 0)) * lb
    p0, p1, p2 = np.array((x, y, 0)), np.array((x, y, h_ * .6)) + t * .35, np.array((x, y, h_)) + t; quad('reed', p0 - u_, p0 + u_, p1 + u_ * .8, p1 - u_ * .8, (.55, .55, .45), 'reed'); face('reed', [p1 - u_ * .8, p1 + u_ * .8, p2], (1.1, 1.05, .85), 'reed')
export(f'{OUT}/props.glb')

