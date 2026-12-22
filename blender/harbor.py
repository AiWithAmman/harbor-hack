# Part of campus.py: the training ship, work boats, buoys and the port across the channel
ORIGINS = {'leaf': (base, 0)}
HULL, RED, HW, ORANGE = (.012, .013, .016), (.27, .045, .03), (.84, .85, .84), (.85, .16, .02)

def hull(g, Ls, Lb, half, zs, sheer, deck_z, colors, fore=.72, p0=1.5, p1=3.2, rake=.75, n=56, mat='hull', aft=.9, bw=None):
    """Lofted hull. zs are heights, colors one tint per strake. Returns the deck edge."""
    top = zs[-1]
    def pt(s, zi, side):
        z_ = zs[zi]; f = z_ / top; lift = sheer * max(0, (s - .62) / .38) ** 1.7
        zz_ = z_ + lift * max(0, f) ** 1.5 if zi else z_
        x0, x1 = Ls - max(0, z_) * .12, Lb + max(-1.5, zz_) * rake; x = x0 + (x1 - x0) * s
        a = max(0, (s - fore) / (1 - fore)); p_ = p0 + (p1 - p0) * max(0, f); h = half * (1 - a ** p_)
        if s < .12: h *= aft + (1 - aft) * (s / .12) if f < .5 else 1 - .05 * (1 - s / .12)
        if z_ < 0: h *= .9
        return (x, side * max(h, .02), zz_)
    S = [i / n for i in range(n + 1)]
    for side in (1, -1):
        for k in range(len(zs) - 1):
            for a, b in zip(S, S[1:]):
                q = [pt(a, k, side), pt(b, k, side), pt(b, k + 1, side), pt(a, k + 1, side)]
                quad(mat, *(q if side < 0 else q[::-1]), colors[k], g)
    for k in range(len(zs) - 1): quad(mat, pt(0, k, 1), pt(0, k, -1), pt(0, k + 1, -1), pt(0, k + 1, 1), colors[k], g)
    T = len(zs) - 1; port = [pt(s, T, 1) for s in S]; star = [pt(s, T, -1) for s in S]
    for i in range(n):
        dz = lambda v: (v[0], v[1] * .985, v[2] - deck_z)
        quad('deck', dz(star[i]), dz(star[i + 1]), dz(port[i + 1]), dz(port[i]), (.3, .2, .18), g)
        for e in (port, star): c0 = [dz(e[i]), dz(e[i + 1]), e[i + 1], e[i]]; quad('paint', *(c0 if e is port else c0[::-1]), HW, g); beam('paint', e[i], e[i + 1], .28, .12, HW, g)
    return port, star, pt

# ---- TS Lone Star State, moored on the channel side of the Texas Clipper Pier
g = 'ship'; mid_t = plen * .47; sp = on(mid_t, 5 + 1.6 + 13.6, 0); ORIGINS[g] = ((*sp[:2], 0), math.atan2(pd[1], pd[0]) + math.pi)
zs = [-1.6, .55, .95, 3.2, 6, 8.6, 10.6]
port, star, pt = hull(g, -79, 69, 13.5, zs, 3.6, 1.1, [RED, (.7, .7, .68), HULL, HULL, HULL, HULL], fore=.77, p0=1.7, p1=4.2)
D = 9.5
def hside(x0, x1, z0, z1, y=13.35, rows=1, step=2.4, w=.75, h=.85, skip=()):
    for s in (1, -1):
        a, b = (x1, x0) if s > 0 else (x0, x1); quad('paint', (a, s * y, z0), (b, s * y, z0), (b, s * y, z1), (a, s * y, z1), HW, g)
        for r_ in range(rows):
            zc = z0 + (z1 - z0) * (r_ + .55) / rows
            for x in np.arange(x0 + 1.4, x1 - 1, step):
                if any(k0 < x < k1 for k0, k1 in skip): continue
                a, b = (x + w / 2, x - w / 2) if s > 0 else (x - w / 2, x + w / 2); yy = s * (y + .03)
                quad('paint', (a + .12 * s, yy, zc - h / 2 - .12), (b - .12 * s, yy, zc - h / 2 - .12), (b - .12 * s, yy, zc + h / 2 + .12), (a + .12 * s, yy, zc + h / 2 + .12), (.55, .56, .56), g)
                yy = s * (y + .05); quad('glass', (a, yy, zc - h / 2), (b, yy, zc - h / 2), (b, yy, zc + h / 2), (a, yy, zc + h / 2), (.35, .43, .41), g)
def block(x0, x1, y, z0, z1, col=HW, m='paint'): box(m, (x0 + x1) / 2, 0, z0, x1 - x0, 2 * y, z1 - z0, col=col, g=g)
# main house with the lifeboat recess
A0, A1, ZB, ZT = -24, 47, D, 25.4
hside(A0, A1, D, D + 4.2, rows=1, step=3.1, w=.55, h=.55); R0, R1 = -14, 20
for s in (1, -1):
    for x0, x1 in ((A0, R0), (R1, A1)):
        a, b = (x1, x0) if s > 0 else (x0, x1); y = 13.35
        quad('paint', (a, s * y, D + 4.2), (b, s * y, D + 4.2), (b, s * y, D + 8.6), (a, s * y, D + 8.6), HW, g)
        for x in np.arange(x0 + 1.4, x1 - 1, 2.4): a, b = (x + .38, x - .38) if s > 0 else (x - .38, x + .38); quad('glass', (a, s * 13.4, D + 6), (b, s * 13.4, D + 6), (b, s * 13.4, D + 6.9), (a, s * 13.4, D + 6.9), (.35, .43, .41), g)
    a, b = (R1, R0) if s > 0 else (R0, R1); yi = 9.6
    quad('paint', (a, s * yi, D + 4.2), (b, s * yi, D + 4.2), (b, s * yi, D + 8.6), (a, s * yi, D + 8.6), (.7, .71, .7), g)
    face('deck', [(R0, s * yi, D + 4.2), (R1, s * yi, D + 4.2), (R1, s * 13.35, D + 4.2), (R0, s * 13.35, D + 4.2)][::1 if s > 0 else -1], (.3, .2, .18), g); face('paint', [(R0, s * yi, D + 8.6), (R1, s * yi, D + 8.6), (R1, s * 13.35, D + 8.6), (R0, s * 13.35, D + 8.6)][::-1 if s > 0 else 1], (.6, .6, .6), g)
    for x in (R0, R1): q = [(x, s * yi, D + 4.2), (x, s * 13.35, D + 4.2), (x, s * 13.35, D + 8.6), (x, s * yi, D + 8.6)]; face('paint', q, (.7, .71, .7), g); face('paint', q[::-1], (.7, .71, .7), g)
    for i in range(3):
        x = -8 + i * 11; blob('paint', (x, s * 12.2, D + 6.1), (4.3, 1.45, 1.25), col=ORANGE, g=g, seg=18, rings=10); box('paint', x - .6, s * 12.2, D + 6.7, 4, 1.7, .9, col=ORANGE, g=g); box('glass', x - .6, s * 12.2, D + 7, 4.06, 1.76, .35, col=(.3, .3, .35), g=g)
        for dx in (-3.1, 3.1): beam('paint', (x + dx, s * 10.4, D + 4.3), (x + dx, s * 12.4, D + 8.4), .3, .34, (.75, .76, .75), g)
hside(A0 + 2, A1, D + 8.6, ZT, rows=2, step=2.4); block(A0 + .02, A1, 13.34, ZT - .02, ZT, (.42, .44, .43)); block(A0, A0 + 2.01, 13.34, D + 8.5, D + 8.62, (.42, .44, .43))
for x, z0, z1, nrm in ((A1, D, ZT, 1), (A0, D, D + 8.6, -1), (A0 + 2, D + 8.6, ZT, -1)):
    q = [(x, -13.35, z0), (x, 13.35, z0), (x, 13.35, z1), (x, -13.35, z1)]; face('paint', q[::nrm], HW, g)
for zc in (D + 7, D + 10.5, D + 14):
    for y in np.arange(-11.5, 12, 2.9): face('glass', [(A1 + .05, y - .4, zc - .5), (A1 + .05, y + .4, zc - .5), (A1 + .05, y + .4, zc + .5), (A1 + .05, y - .4, zc + .5)], (.35, .43, .41), g)
# bridge decks with wrap windows and wings
def pilot(x0, x1, y, z0, z1, band, tilt=0.0):
    block(x0, x1, y, z0, z1)
    for s in (1, -1): a, b = (x1 - .5, x0 + 3) if s > 0 else (x0 + 3, x1 - .5); yy = s * (y + .04); quad('glass', (a, yy, z0 + band[0]), (b, yy, z0 + band[0]), (b, yy, z0 + band[1]), (a, yy, z0 + band[1]), (.4, .46, .5), g)
    n = int(2 * y // 1.7)
    for i in range(n): a, b = -y + .3 + (2 * y - .6) * i / n + .1, -y + .3 + (2 * y - .6) * (i + 1) / n - .1; face('glass', [(x1 + .04, a, z0 + band[0]), (x1 + .04, b, z0 + band[0]), (x1 + .04, b, z0 + band[1]), (x1 + .04, a, z0 + band[1])], (.4, .46, .5), g)
pilot(22, 46, 12.2, ZT, ZT + 2.9, (1, 2.2)); pilot(27, 45, 10.8, ZT + 2.9, ZT + 6, (1.05, 2.4)); block(26, 46.2, 11.6, ZT + 6, ZT + 6.3)
for s in (1, -1): box('paint', 40.5, s * 14.2, ZT + 2.7, 6, 5.6, .3, col=HW, g=g, bottom=True); box('paint', 40.5, s * 16.9, ZT + 3, 6, .14, 1.15, col=HW, g=g); box('paint', 43.4, s * 14.2, ZT + 3, .14, 5.6, 1.15, col=HW, g=g); box('paint', 37.6, s * 14.2, ZT + 3, .14, 5.6, 1.15, col=HW, g=g)
Z6 = ZT + 6.3; rail([(26, -11.5, Z6), (46, -11.5, Z6), (46, 11.5, Z6), (26, 11.5, Z6), (26, -11.5, Z6)], g=g); rail([(22, 13, ZT), (A0 + 2, 13, ZT), (A0 + 2, -13, ZT), (22, -13, ZT)], g=g)
rod('paint', (36, 0, Z6), (36, 0, Z6 + 8.5), .45, 12, .2, HW, g); [box('paint', 36, 0, Z6 + h, .4, w_, .22, col=HW, g=g) for h, w_ in ((3, 5), (5.4, 3.4), (7.4, 2))]; box('paint', 37.2, 0, Z6 + 3.5, .3, 3.8, .3, col=HW, g=g); ball('paint', (31, 5, Z6 + 1.6), 1.1, 16, 9, col=HW, g=g); rod('paint', (31, 5, Z6), (31, 5, Z6 + .9), .4, 10, col=HW, g=g); ball('paint', (31, -5.5, Z6 + 1.3), .8, 14, 8, col=HW, g=g)
# foremast on the foredeck, winches
fz = 11.4; rod('paint', (56, 0, fz - 1), (56, 0, fz + 17), .75, 16, .42, HW, g); [rod('paint', (56, 0, fz + h), (56, 0, fz + h + .2), 1.7, 16, col=HW, g=g) for h in (9, 16)]
for h in (9.2, 16.2): rail([(56 + 1.6 * math.cos(a), 1.6 * math.sin(a), fz + h) for a in np.linspace(0, math.tau, 9)], g=g, step=3)
beam('paint', (56, 0, fz + 7), (50.5, 3, fz - 1), .3, .3, HW, g); beam('paint', (56, 0, fz + 7), (50.5, -3, fz - 1), .3, .3, HW, g)
for y in (5.5, -5.5): box('paint', 59, y, 10.6, 3, 2, 1.4, col=(.35, .38, .38), g=g); rod('paint', (59, y - 1.6, 11.8), (59, y + 1.6, 11.8), .75, 14, col=(.3, .33, .33), g=g)
rail([(p_[0], p_[1] * .97, p_[2]) for p_ in port[34:55:2]], .5, g); rail([(p_[0], p_[1] * .97, p_[2]) for p_ in star[34:55:2]], .5, g)
# funnel with exhaust pipes, aft crane, cargo and helicopter deck
block(-16, -4, 5.5, ZT, ZT + 6.4); block(-15.4, -4.6, 5.52, ZT + 3.8, ZT + 5.4, MAROON); block(-14.5, -5.5, 4.6, ZT + 6.4, ZT + 6.8, DARK)
for i, y in enumerate((-3, -1, 1, 3)): rod('paint', (-10 + (i % 2) * 1.6, y, ZT + 6.6), (-11 + (i % 2) * 1.6, y, ZT + 10.2), .55, 14, col=(.07, .07, .075), g=g)
for i in range(9): rod('paint', (-1 + (i % 3) * 5, (i // 3 - 1) * 6, ZT), (-1 + (i % 3) * 5, (i // 3 - 1) * 6, ZT + 1.5), .5, 12, col=HW, g=g)
rod('paint', (-32, 7.5, D), (-32, 7.5, D + 13), 1.35, 18, 1.15, HW, g); box('paint', -32, 7.5, D + 13, 3.4, 3.2, 3, col=HW, g=g); beam('paint', (-32, 7.5, D + 14.5), (-63, 5, D + 20), 1.1, 1.3, HW, g); beam('paint', (-32, 7.5, D + 17.5), (-61, 5.2, D + 20.4), .07, .07, DARK, g); rod('paint', (-32, 7.5, D + 15.8), (-32, 7.5, D + 18), .4, 10, col=HW, g=g); beam('paint', (-63, 5, D + 20), (-63, 5, D + 12), .06, .06, DARK, g)
for i in range(4):
    for j in range(3): box('corrugated', -34 - i * 6.5, -7.5 + j * 2.7, D, 6.1, 2.44, 2.6, col=[(.1, .3, .55), (.6, .12, .08), (.85, .85, .82), (.12, .32, .55), (.55, .3, .1)][(i * 3 + j) % 5], g=g)
Y0 = D + 4; box('paint', -69, 0, Y0 - .3, 19, 25, .5, col=(.17, .19, .19), g=g, bottom=True); C_ = [(-69 + 7.4 * math.cos(a), 7.4 * math.sin(a)) for a in np.linspace(0, math.tau, 49)]
flat('line', LineString(C_).buffer(.18), Y0 + .22, g=g); [flat('line', Polygon([(-69 + x0, y0), (-69 + x1, y0), (-69 + x1, y1), (-69 + x0, y1)]), Y0 + .23, g=g) for x0, x1, y0, y1 in ((-2.6, 2.6, -1.9, -1.3), (-2.6, 2.6, 1.3, 1.9), (-.3, .3, -1.3, 1.3))]
for x in (-76, -69, -62):
    for y in (-11, 0, 11): rod('paint', (x, y, D), (x, y, Y0 - .3), .3, 10, col=HW, g=g)
for s in (1, -1): rail([(-78, s * 13, D + 1), (A0, s * 13.2, D + 1)], .9, g)
rail([(-78.4, 12.4, Y0 + .2), (-78.4, -12.4, Y0 + .2)], g=g)

def bowname(side):
    def surf(sv, zz_):
        k = 4 if zz_ < 8.6 else 5; p0_, p1_ = np.array(pt(sv, k, side)), np.array(pt(sv, k + 1, side)); f = (zz_ - p0_[2]) / (p1_[2] - p0_[2]); return p0_ + (p1_ - p0_) * f
    a, b = surf(.77, 8.9), surf(.88, 9.3); a2 = surf(.82, 10.6); mid_ = surf(.822, 9.1)
    u_ = (a - b) if side > 0 else (b - a); u_ /= np.linalg.norm(u_); n_ = np.cross(u_, a2 - mid_); n_ /= np.linalg.norm(n_); n_ = n_ if n_[1] * side > 0 else -n_
    text('paint', 'LONE STAR STATE', mid_ + n_ * .28, u_, n_, 1.5, g, HW, depth=.03)
bowname(1); bowname(-1); text('paint', 'LONE STAR STATE\nGALVESTON TX', (-80.35, 0, 7), (0, -1, 0), (-1, 0, .1), 1.4, g, HW, depth=.03)
for s in (1, -1): a0 = np.array(pt(.93, 4, s)); blob('paint', a0 + (0, s * .3, .4), (.9, .5, 1.1), col=DARK, g=g); beam('paint', a0 + (0, s * .6, .8), a0 + (0, s * .8, -1.4), .3, .3, DARK, g); beam('paint', a0 + (-1, s * .8, -1.3), a0 + (1, s * .8, -1.3), .35, .3, DARK, g)
# gangway and mooring lines
def shipw(x, y, z_): o_, t_ = ORIGINS['ship']; return (o_[0] + math.cos(t_) * x - math.sin(t_) * y, o_[1] + math.sin(t_) * x + math.cos(t_) * y, z_)
side_ = 1 if math.dist(shipw(0, 13, 0)[:2], on(mid_t, 0)[:2]) < math.dist(shipw(0, -13, 0)[:2], on(mid_t, 0)[:2]) else -1
ga, gb = shipw(-27, side_ * 13.4, D + .4), on(mid_t + 12, 1.5, TOP + .2); beam('paint', gb, ga, 1.3, .2, (.6, .62, .63))
for o_ in (-.6, .6): v_ = np.array((pd[1] * 0, 0, 0)); rail([np.add(gb, (pd[0] * o_, pd[1] * o_, .1)), np.add(ga, (pd[0] * o_, pd[1] * o_, .1))], .95)
for x, t in ((66, 6), (60, 28), (-70, plen - 6), (-76, plen - 26), (40, 40), (-50, plen - 48)):
    a_, b_ = np.array(shipw(x, side_ * (6 if x > 62 else 12.6), 10.6 if x > 0 else 9.8)), np.array(on(t, 4.2, TOP + .6))
    for k in range(10): f_ = lambda s: a_ + (b_ - a_) * s - np.array((0, 0, 3.0 * s * (1 - s))); beam('cloth', f_(k / 10), f_((k + 1) / 10), .1, .1, (.62, .68, .62))

# ---- research boats, tug and the channel ferry
def workboat(g, L_, col, house=True):
    k = L_ / 9; hull(g, -4.2 * k, 3.4 * k, 1.45 * k, [-.35 * k, .12 * k, .5 * k, 1.05 * k], .5 * k, .28 * k, [(.2, .03, .03), col, col], fore=.45, p0=1.6, p1=2.2, rake=.8, n=20)
    if house:
        box('paint', .2 * k, 0, .75 * k, 2.4 * k, 1.9 * k, .75 * k, col=HW, g=g); box('glass', .2 * k, 0, 1.5 * k, 2.36 * k, 1.86 * k, .62 * k, col=(.5, .58, .62), g=g); [box('paint', x * k, y * k, 1.5 * k, .1 * k, .1 * k, .62 * k, col=HW, g=g) for x in (-.95, .2, 1.36) for y in (-.92, .92)]; box('paint', .1 * k, 0, 2.12 * k, 3 * k, 2.2 * k, .12 * k, col=HW, g=g)
        rod('paint', (-.4 * k, 0, 2.2 * k), (-.4 * k, 0, 3.5 * k), .05 * k, 8, col=(.7, .7, .7), g=g); box('paint', -.3 * k, 0, 2.7 * k, .1 * k, 1 * k, .1 * k, col=HW, g=g)
        for s in (1, -1): beam('paint', (-3.8 * k, s * .9 * k, .8 * k), (-3.6 * k, s * .8 * k, 2.7 * k), .1 * k, .1 * k, (.7, .7, .7), g)
        beam('paint', (-3.6 * k, -.85 * k, 2.7 * k), (-3.6 * k, .85 * k, 2.7 * k), .1 * k, .1 * k, (.7, .7, .7), g)
    for s in (1, -1): box('paint', -4.45 * k, s * .45 * k, .1 * k, .4 * k, .34 * k, 1.35 * k, col=(.03, .03, .035), g=g)
pick = [0, 1, 3, 4, 6, 7, 9]
for i, j in enumerate(pick): (bx, by), br = slips[j]; g = f'boat{i}'; ORIGINS[g] = ((bx, by, 0), br); workboat(g, (8, 9.5, 7, 10, 8.5, 7.5, 9)[i], ((.8, .81, .8), MAROON, (.8, .81, .8), (.03, .09, .2), (.8, .81, .8), (.75, .76, .72), (.1, .3, .35))[i])
g = 'tug'; ORIGINS[g] = ((0, -300, 0), 0); hull(g, -14, 13, 5.2, [-1, .3, .7, 1.8, 2.8], 1.8, .8, [RED, (.7, .7, .68), HULL, HULL], fore=.55, p0=1.9, p1=3, rake=.35, n=30)
box('paint', 1, 0, 2, 13, 6.6, 2.7, col=HW, g=g); box('paint', 3, 0, 4.7, 7, 5.4, 2.4, col=HW, g=g); box('paint', 3.6, 0, 7.1, 4.6, 4.4, .7, col=HW, g=g); box('glass', 3.6, 0, 7.8, 4.5, 4.3, 1.2, col=(.5, .56, .6), g=g); box('paint', 3.6, 0, 9, 5.2, 5, .22, col=MAROON, g=g)
for x in (-3, 0, 4, 6.6):
    for s in (1, -1): rod('glass', (x, s * 3.3, 3.5), (x, s * 3.36, 3.5), .3, 12, g=g)
for s in (1, -1): rod('paint', (-3, s * 1.8, 4.7), (-3, s * 1.8, 9), .62, 14, col=(.8, .55, .05), g=g); rod('paint', (-3, s * 1.8, 8.4), (-3, s * 1.8, 9.05), .65, 14, col=DARK, g=g); [blob('paint', (x, s * (5.15 if x < 5 else 4.2), 1.5), (.75, .3, .75), col=(.03, .03, .032), g=g, seg=10, rings=6) for x in range(-12, 9, 2)]
rod('paint', (2, 0, 9.2), (2, 0, 14.5), .14, 8, .08, HW, g); box('paint', 2, 0, 12, .2, 2.4, .12, col=HW, g=g); rod('paint', (-8, -1.3, 3), (-8, 1.3, 3), .9, 16, col=(.3, .32, .32), g=g); blob('paint', (13.4, 0, 3.4), (1.2, 2.6, .9), col=(.03, .03, .032), g=g)

# ---- port of Galveston on the far side
far = Polygon(L_ := M.L(Pw, '-1500,690 0,602 40,598 118,562 120,546 240,520 300,535 300,568 350,565 355,470 366,440 480,368 492,370 485,425 500,420 525,332 563,340 548,435 565,435 580,340 620,342 625,430 660,430 638,345 695,345 672,430 690,430 715,350 738,352 728,378 755,352 800,356 945,353 1060,335 1150,310 2400,60 2400,2200 -1500,2200'))
flat('concrete', far, 2.2, (.72, .7, .64), skirt=5)
blds = []
def tower(x, y, w_, d_, h, m, col, rot=0, fl=3.6, ww=2.2, gp=1.4):
    c0, s0 = math.cos(rot), math.sin(rot); q = [(x + c0 * i * w_ / 2 - s0 * j * d_ / 2, y + s0 * i * w_ / 2 + c0 * j * d_ / 2) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for a_, b_ in zip(q, q[1:] + q[:1]):
        quad(m, (*a_, 2), (*b_, 2), (*b_, h + 2), (*a_, h + 2), col); u_ = unit(a_, b_); n_ = np.array((u_[1], -u_[0])); LL = math.dist(a_, b_)
        if n_[1] < -.4: continue
        for f_ in range(int(h // fl)):
            z0 = 2 + f_ * fl + 1; p0_, p1_ = np.array(a_) + u_ * 1 + n_ * .08, np.array(a_) + u_ * (LL - 1) + n_ * .08; quad('glass', (*p0_, z0), (*p1_, z0), (*p1_, z0 + 1.7), (*p0_, z0 + 1.7), (.45, .54, .51))
    face('roofgravel', [(*p_, h + 2) for p_ in q])
near = far.buffer(-14)
for _ in range(900):
    x, y = random.uniform(-900, 3300), random.uniform(-2200, -330)
    if not near.contains(Point(x, y)) or any(math.dist((x, y), b_) < 42 for b_ in blds): continue
    port_zone = y > -950 - .1 * x * 0; blds.append((x, y))
    if port_zone and random.random() < .6:
        w_, d_ = random.uniform(30, 70), random.uniform(22, 38); r_ = random.uniform(-.3, .3); c0, s0 = math.cos(r_), math.sin(r_); G0 = G; shed([(x + c0 * i * w_ / 2 - s0 * j * d_ / 2, y + s0 * i * w_ / 2 + c0 * j * d_ / 2) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], random.uniform(8, 13), random.choice([(.85, .85, .82), (.6, .68, .74), (.75, .7, .6), (.5, .28, .22)]))
    else: tower(x, y, random.uniform(14, 34), random.uniform(12, 24), random.choice((7, 9, 11, 14, 18)), random.choice(('stucco', 'brick', 'redbrick', 'stucco')), random.choice([(.9, .82, .7), (.95, .93, .88), (.75, .55, .42), (.7, .75, .74)]), random.uniform(-.25, .25))
for x, y, w_, d_, h, c0 in ((2050, -1350, 34, 34, 88, (.9, .88, .84)), (1890, -1240, 40, 22, 46, (.8, .7, .58)), (2230, -1290, 30, 26, 58, (.7, .72, .74)), (2380, -1500, 60, 22, 40, (.92, .85, .7)), (1700, -1500, 38, 20, 34, (.75, .55, .45)), (2600, -1360, 44, 24, 52, (.85, .8, .72))): tower(x, y, w_, d_, h, 'stucco', c0)
ex, ey = Pw(430, 470)                                                 # grain elevator
for i in range(9):
    for j in range(2): rod('concrete', (ex + i * 13, ey + j * 13, 2), (ex + i * 13, ey + j * 13, 46), 6.4, 20, col=(1.1, 1.07, 1))
box('concrete', ex + 52, ey + 6, 46, 100, 12, 9, 0, (1.05, 1.02, .96)); box('concrete', ex - 14, ey + 6, 2, 16, 22, 66, 0, (1.1, 1.07, 1)); beam('corrugated', (ex + 100, ey + 10, 50), (ex + 40, ey + 160, 22), 4, 4, (.8, .8, .76))
for x, y in ((400, 505), (412, 520), (425, 508), (440, 520), (400, 530), (425, 535), (445, 540), (412, 545)): x, y = Pw(x, y); rod('paint', (x, y, 2), (x, y, 18), 17, 36, col=(.82, .82, .78), caps=False); ball('paint', (x, y, 18), 17, 36, 4, .12, (.78, .78, .74), half=True)
def gantry(x, y, h, col, rot=0, boom=42):
    c0, s0 = math.cos(rot), math.sin(rot); q = lambda a_, b_, z_: (x + c0 * a_ - s0 * b_, y + s0 * a_ + c0 * b_, z_)
    for a_ in (-8, 8):
        for b_ in (-9, 9): beam('paint', q(a_, b_, 2), q(a_, b_, h * .62), 1.2, 1.2, col)
        beam('paint', q(a_, -9, h * .62), q(a_, 9, h * .62), 1.2, 1.4, col); beam('paint', q(a_, -9, h * .3), q(a_, 9, h * .3), 1, 1, col); beam('paint', q(a_ * .3, 9, h * .62), q(0, 9, h), 1, 1, col)
    for b_ in (-9, 9): beam('paint', q(-8, b_, h * .62), q(8, b_, h * .62), 1.2, 1.4, col)
    beam('paint', q(0, -22, h * .64), q(0, 9 + boom, h * .64), 1.8, 2, col); beam('paint', q(0, 9, h), q(0, 9 + boom * .9, h * .66), .4, .4, col); beam('paint', q(0, 9, h), q(0, -20, h * .66), .4, .4, col); box('paint', *q(0, -14, 0)[:2], h * .64, 6, 9, 4, rot, col)
for i, (x, y) in enumerate(((530, 345), (600, 350), (668, 352), (770, 362), (860, 364))): gantry(*Pw(x, y), random.uniform(50, 64), random.choice([(.75, .28, .04), (.08, .2, .42), (.6, .06, .05)]), random.uniform(-.1, .1))
def derrick(x, y, z0, h, w_, col=(.55, .56, .55)):
    n_ = 10
    for i in range(n_):
        w0, w1 = w_ * (1 - .72 * i / n_), w_ * (1 - .72 * (i + 1) / n_); h0, h1 = z0 + h * i / n_, z0 + h * (i + 1) / n_; c0 = [(x + a_ * w0, y + b_ * w0, h0) for a_, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; c1 = [(x + a_ * w1, y + b_ * w1, h1) for a_, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for k in range(4): m = (k + 1) % 4; beam('paint', c0[k], c1[k], .7, .7, col); beam('paint', c0[k], c1[m], .4, .4, col); beam('paint', c0[m], c1[k], .4, .4, col); beam('paint', c1[k], c1[m], .45, .45, col)
for x, y in ((1550, 165), (1690, 130)):                               # drillships laid up to the east
    box('paint', x, y - 60, -1, 34, 200, 16, .15, (.1, .18, .3)); box('paint', x + 12, y - 140, 15, 30, 26, 22, .15, HW); derrick(x, y - 55, 15, 76, 9); [gantry(x + 6, y - 55 + o_, 44, (.75, .5, .06), .15, 26) for o_ in (-40, 45)]
for x, y in ((980, 40), (1130, 95)): gantry(x, y, 46, (.72, .4, .06), .4, 30)
# cruise ship at the terminal
g = 'cruise'; ORIGINS[g] = ((*Pw(1000, 341), 0), .12); hull(g, -150, 128, 17, [-2, .6, 1.2, 5, 9, 13], 3, 1, [(.03, .08, .2), HW, HW, HW, HW], n=40, mat='paint', rake=1)
for d_ in range(9):
    x0, x1, y_ = -138 + d_ * 2.5, 100 - d_ * 5, 16.6 - d_ * .25; z0 = 12 + d_ * 3; box('paint', (x0 + x1) / 2, 0, z0, x1 - x0, 2 * y_, 2.8, col=HW, g=g)
    for s in (1, -1):
        a_, b_ = (x1 - 2, x0 + 2) if s > 0 else (x0 + 2, x1 - 2); yy = s * (y_ + .1); quad('glass', (a_, yy, z0 + .7), (b_, yy, z0 + .7), (b_, yy, z0 + 2.2), (a_, yy, z0 + 2.2), (.4, .52, .49), g)
        if d_ > 1: [box('paint', x, s * (y_ + .15), z0, .25, .5, 2.8, col=HW, g=g) for x in np.arange(x0 + 4, x1 - 4, 4.6)]
        if d_ == 1: [blob('paint', (x, s * (y_ + 1), z0 + 1.6), (5, 1.7, 1.5), col=ORANGE, g=g) for x in range(-100, 80, 16)]
box('paint', -60, 0, 39, 26, 12, 12, col=(.05, .13, .32), g=g); box('paint', 60, 0, 39, 16, 26, 4, col=HW, g=g); ball('paint', (30, 0, 42), 4, 16, 8, col=HW, g=g)
# channel markers use the scanned buoys
for i, (x, y, k) in enumerate(((-250, -160, 'buoy'), (-60, -190, 'marker'), (190, -185, 'buoy'), (330, -230, 'marker'), (-190, -330, 'marker'), (20, -360, 'buoy'), (520, -210, 'buoy'))): put(k, x, y, 0, s=2.6 if k == 'buoy' else .9)
