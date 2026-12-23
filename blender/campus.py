"""Builds campus.glb, props.glb and placements.json. Run: python blender/campus.py"""
import json, math, os, random, sys
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np
from shapely.geometry import Polygon, LineString, Point
from shapely.ops import unary_union
from shapely.prepared import prep
from kit import *
import plan as M
from plan import P, Pn, Pw, G, B, polys, deck, bridge_at, LIFT, pd, pn

random.seed(11); np.random.seed(11)
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'world'); os.makedirs(OUT, exist_ok=True)
place = {}
def put(k, x, y, z=G, rot=None, s=1.0, tint=(1, 1, 1)):
    place.setdefault(k, []).append([round(float(v), 3) for v in (x, z, -y, random.uniform(0, math.tau) if rot is None else rot, s, *tint)])

MAROON = (.21, .012, .022); TAN = (1.08, .94, .72); CREAM = (1.0, .95, .86); STONE = (1.12, 1.07, .98); WHITE = (.86, .86, .84); DARK = (.06, .065, .075)

# ---------------------------------------------------------------- ground surfaces
land = M.land
road = M.roads.intersection(land.buffer(1)); lots = M.lots_u.difference(M.roads)
flat('asphalt', road, G + .07)
flat('parking', lots, G + .06)
curb = unary_union([road, lots]).buffer(.28).difference(unary_union([road, lots]).buffer(.02)).difference(M.rattle.buffer(5)).difference(M.parkway.buffer(8))
walk = unary_union([M.paths, M.front_walk]).difference(unary_union([M.roads, M.lots_u, M.built, M.plaza, M.courts]).buffer(.3))
flat('concrete', curb.difference(walk), G + .17, (.95, .95, .93), skirt=.2)
flat('concrete', walk, G + .08, (1.05, 1.03, .98), skirt=.1)
flat('paver', M.plaza.difference(M.built), G + .1, skirt=.12)
apron = M.built.buffer(1.6, join_style=2).difference(unary_union([M.built, M.roads, M.lots_u, M.plaza]))
flat('concrete', apron, G + .06, (.95, .94, .9), skirt=.1)
flat('turf', M.field, G + .05); flat('line', M.field.buffer(-1).difference(M.field.buffer(-1.14)), G + .075)
c = M.field.centroid; flat('line', Point(c.x, c.y).buffer(9.1).difference(Point(c.x, c.y).buffer(8.97)), G + .075)
flat('court', M.courts, G + .07, (.36, .09, .08)); flat('court', M.court2, G + .07, (.36, .09, .08))
for poly, n in ((M.courts, 4), (M.court2, 1)):
    a, b, cc, d = [np.array(q) for q in list(poly.exterior.coords)[:4]]
    for i in range(n):
        u0, v0 = (i % 2) / 2 if n > 1 else 0, (i // 2) / 2 if n > 1 else 0; su = sv = .5 if n > 1 else 1
        def q(u, v): u, v = u0 + u * su, v0 + v * sv; return tuple((a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + cc * u) * v)
        inner = Polygon([q(.12, .1), q(.88, .1), q(.88, .9), q(.12, .9)])
        flat('court', inner, G + .085, (.07, .19, .13)); flat('line', inner.difference(inner.buffer(-.1)), G + .1)
        for v in (.32, .5, .68): flat('line', LineString([q(.12, v), q(.88, v)]).buffer(.05), G + .1)
flat('tilewhite', M.pool.buffer(1.6).difference(M.pool), G + .12, skirt=.1); flat('poolwater', M.pool, G + .02)

# road paint
def dashes(line, off, on, gap, w, m='line', z=G + .095, start=0, end=None):
    ln = line if not off else line.parallel_offset(abs(off), 'left' if off > 0 else 'right')
    t = start; end = end or ln.length
    while t < end:
        a, b = ln.interpolate(t), ln.interpolate(min(t + on, end)); pts = [a] + [ln.interpolate(s) for s in np.linspace(t, min(t + on, end), max(2, int(on // 4)))] + [b]
        flat(m, LineString([(q.x, q.y) for q in pts[1:-1]] or [(a.x, a.y), (b.x, b.y)]).buffer(w / 2, cap_style=2), z); t += on + gap
for o in (-.12, .12): dashes(M.parkway, o, 30, .01, .11, 'yellow')
for o in (-5.3, 5.3): dashes(M.parkway, o, 30, .01, .12)
for ln in (M.clipper, M.pier_road, M.loop): dashes(ln, 0, 3, 5, .11, 'yellow')

ft = M.parkway.project(Point(P(400, 25)))
# parking stalls and cars
CAR = [(.75, .76, .77), (.75, .76, .77), (.9, .9, .9), (.9, .9, .9), (.03, .03, .035), (.03, .03, .035), (.18, .19, .2), (.28, .29, .31), (.3, .02, .02), (.03, .08, .22), (.09, .13, .1), (.4, .34, .25)]
for li, poly in enumerate(M.lots):
    poly = poly.difference(M.roads.buffer(.6))
    if poly.is_empty: continue
    poly = max(getattr(poly, 'geoms', [poly]), key=lambda q: q.area)
    r = poly.minimum_rotated_rectangle; c = list(r.exterior.coords)
    e0, e1 = np.subtract(c[1], c[0]), np.subtract(c[2], c[1])
    if np.linalg.norm(e0) < np.linalg.norm(e1): o, u, v = np.array(c[1]), e1, -e0
    else: o, u, v = np.array(c[0]), e0, e1
    lu, lv = np.linalg.norm(u), np.linalg.norm(v); u, v = u / lu, v / lv; inside = prep(poly.buffer(-.3)); fill = random.uniform(.55, .85)
    y = .5; row = 0
    while y + 5 < lv + .5:
        x = .4
        while x + 2.7 < lu:
            cell = [o + u * (x + a) + v * (y + b) for a, b in ((0, 0), (2.7, 0), (2.7, 5), (0, 5))]
            if inside.contains(Polygon(cell)):
                for a in (0, 2.7): flat('line', LineString([o + u * (x + a) + v * y, o + u * (x + a) + v * (y + 5)]).buffer(.05, cap_style=2), G + .085)
                if random.random() < fill:
                    p = o + u * (x + 1.35) + v * (y + 2.5 + random.uniform(-.25, .25))
                    put(random.choice(['sedan', 'suv', 'suv', 'pickup', 'pickup', 'sedan']), p[0], p[1], G + .08, math.atan2(v[1], v[0]) + (math.pi if random.random() < .5 else 0) + random.uniform(-.03, .03), 1, random.choice(CAR))
            x += 2.7
        row += 1; y += 5 if row % 2 == 0 else 11.5
# cars on the roads
for ln, off, d, n in ((M.parkway, -2.6, 0, 9), (M.parkway, 2.6, math.pi, 9), (M.pier_road, 1.9, 0, 3), (M.clipper, -1.9, math.pi, 4)):
    for _ in range(n):
        t = random.uniform(.05, .82) * ln.length
        while ln is M.parkway and abs(t - ft) < 48: t = random.uniform(.05, .82) * ln.length
        a, b = ln.interpolate(t), ln.interpolate(t + 1); h = math.atan2(b.y - a.y, b.x - a.x)
        put(('moving_' if ln is M.parkway else '') + random.choice(['sedan', 'suv', 'pickup']), a.x - math.sin(h) * off, a.y + math.cos(h) * off, G + .08, h + d, 1, random.choice(CAR))

# spare road scenery
wet = []
for i in range(26):
    q = M.parkway.interpolate(ft + random.uniform(-22, 22)); wet.append(Point(q.x + random.uniform(-8, 8), q.y + random.uniform(-6, 6)).buffer(random.uniform(3, 7.5), 10))
flat('puddle', unary_union(wet).buffer(2).buffer(-2.6).buffer(.6), G + .135, g='highwater')
for t, side in ((ft - 31, 1), (ft + 31, -1)):
    a, b = M.parkway.interpolate(t), M.parkway.interpolate(t + 1); h = math.atan2(b.y - a.y, b.x - a.x); u, v = np.array((math.cos(h), math.sin(h))), np.array((-math.sin(h), math.cos(h)))
    for o in (-3.4, 0, 3.4):
        m = np.array((a.x, a.y)) + v * o
        for zz in (.45, .95):
            for k in range(8): e = m + v * (-1.2 + .3 * k + .15); box('paint', *e, G + zz, .05, .3, .26, h, (.85, .22, .02) if k % 2 else (.92, .92, .9), g='highwater')
        for s in (-1.05, 1.05): e = m + v * s; box('paint', *e, G + .07, .06, .06, 1.35, h, (.85, .85, .83), g='highwater'); box('paint', *e, G + .07, .7, .08, .07, h, (.7, .7, .7), g='highwater'); ball('amber', (*e, G + 1.52), .1, 10, 6, g='highwater')
    m = np.array((a.x, a.y)) - v * 7.4; rod('paint', (*m, G), (*m, G + 2.9), .035, 8, col=(.55, .56, .57), g='highwater'); n_ = u * -side; o3 = np.array((*(m + n_ * .05), G + 2.5)); w_ = np.array((*v, 0)); up = np.array((0, 0, 1)); d_ = .62
    for nn, cc in ((0, (.03, .03, .03)), (.006, (.95, .55, .02))): q = [o3 + np.array((*n_, 0)) * nn + x * (d_ - nn * 6) for x in (w_, up, -w_, -up)]; face('paint', q, cc, 'highwater'); face('paint', q[::-1], cc, 'highwater')
    tu = np.cross(up, (*n_, 0)); text('paint', 'HIGH\nWATER', o3 + np.array((*n_, 0)) * .012 + up * .04, tu, (*n_, 0), .24, col=(.02, .02, .02), depth=.004, g='highwater')

# free event parking: two lit lots with signs, and the drive in from the bridge
EYE = np.array((-292.0, 14.0)); SGN = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'archivo-sign.ttf')
for label, li, low, big in (('P1', 1, 15, 1.0), ('P2', 4, 25, 1.35)):
    park = M.lots[li].difference(M.roads.buffer(.4)); park = max(getattr(park, 'geoms', [park]), key=lambda q: q.area)
    flat('guidefill', park, G + .13, g='guide'); flat('guide', park.buffer(.2).difference(park.buffer(-1.1)), G + .15, g='guide')
    sc = np.array(park.centroid.coords[0]); fw = EYE - sc; fw /= np.linalg.norm(fw); rt = np.array((-fw[1], fw[0]))
    rod('guidewhite', (*(sc - fw * .4), G), (*(sc - fw * .4), low + 1), .28 * big, 12, g='guide')
    for m, w, z0, z1, off in (('guidewhite', 7.4, 0, 15.8, 0), ('signblue', 6.9, .5, 15.3, .08), ('signblue', 6.9, .5, 15.3, -.08)):
        p, q = sc - rt * w * big + fw * off, sc + rt * w * big + fw * off; f = [(*p, low + z0 * big), (*q, low + z0 * big), (*q, low + z1 * big), (*p, low + z1 * big)]; face(m, f if off >= 0 else f[::-1], g='guide')
    text('guidewhite', label, (*(sc + fw * .16), low + 6.3 * big), (*rt, 0), (*fw, 0), 8.6 * big, 'guide', depth=.01, font=SGN); text('guidewhite', 'FREE', (*(sc + fw * .16), low + 2.1 * big), (*rt, 0), (*fw, 0), 3.5 * big, 'guide', depth=.01, font=SGN)
drive = LineString([P(*q) for q in ((331, 152), (354, 109), (380, 60), (388, 52), (398, 55), (425, 73), (433, 78), (437, 72), (446, 52))])
for t in np.arange(4, drive.length - 3, 10):
    a, m = drive.interpolate(t - 1), drive.interpolate(t + 1); u = np.array((m.x - a.x, m.y - a.y)); u /= np.linalg.norm(u); v = np.array((-u[1], u[0])); o = np.array(drive.interpolate(t).coords[0]) - v * 2.2
    for s in (1, -1):
        q = [o + u * 3.4, o + u * 1.3, o - u * 1.9 + v * s * 2.4, o + u * .2 + v * s * 2.4]; face('guide', [(*p, G + .17) for p in (q[::-1] if s > 0 else q)], g='guide')

# ---------------------------------------------------------------- buildings
z = G + .08
def lerp(a, b, t): return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
def unit(a, b): d = math.dist(a, b); return np.array(((b[0] - a[0]) / d, (b[1] - a[1]) / d))

# Academic Complex: long limestone block with ribbon windows, maroon frame on the quad side, glass head at the entrance
a, b, c, d = B['academic']                # a-b north end, b-c quad side, c-d south end, d-a entrance side
FH = 4.5; e, f = lerp(b, c, .24), lerp(a, d, .24)
rib = dict(win=6.6, gap=1.5, sill=1.0, head=3.1, cols=4, margin=2, col=STONE)
building([e, f, d, c], z, 4, FH, 'limestone', units=9, **rib)
u = unit(b, c); n = np.array((-u[1], u[0]));  n = n if np.dot(n, np.subtract(M.quad_center, e)) > 0 else -n
s0, s1 = np.array(lerp(b, c, .30)), np.array(lerp(b, c, .86)); w = n * 1.5; z0, z1 = z + FH + .5, z + 2 * FH + .9
r = math.atan2(u[1], u[0]); mid = (s0 + s1) / 2 + n * .75; FRONT = [tuple(s0 + n), tuple(s1 + n)]; ll = math.dist(s0, s1)
box('paint', *mid, z0 - .7, ll + 1.4, 1.6, .7, r, MAROON, bottom=True); box('paint', *mid, z1, ll + 1.4, 1.6, .7, r, MAROON, bottom=True)
for q in (s0, s1): q = q + n * .75; box('paint', *q, z0 - .7, .7, 1.6, z1 - z0 + 1.4, r, MAROON)
curtain(tuple(s0 + n * 1.0), tuple(s1 + n * 1.0), z0, z1, 1.6, 2.3, dark=True) if u[0] * n[1] - u[1] * n[0] < 0 else curtain(tuple(s1 + n * 1.0), tuple(s0 + n * 1.0), z0, z1, 1.6, 2.3, dark=True)
# event sign on the glass, inside the maroon frame
sm = (s0 + s1) / 2 + n * 1.24 + np.array((-n[1], n[0])) * 3.6
text('signwhite', 'HarborHack', (*sm, (z0 + z1) / 2 - 1.55), (-n[1], n[0], 0), (*n, 0), 4.5, col=(.66, .66, .65), depth=.09, font=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'archivo-sign.ttf'))
head = ENTRY = ccw([a, b, e, f]); H = 4 * FH + .9
for p, q in zip(head, head[1:] + head[:1]):
    uu = unit(p, q); nn = np.array((uu[1], -uu[0])); LL = math.dist(p, q); rr = math.atan2(uu[1], uu[0]); m = np.add(lerp(p, q, .5), 0)
    for zz, hh in ((z + 2 * FH - .6, 1.1), (z + 4 * FH - .7, 1.6)):
        o3 = m - nn * .3; box('limestone', *o3, zz, LL, .6, hh, rr, STONE, bottom=True)
    ins = nn * .35; curtain(tuple(np.array(p) - ins), tuple(np.array(q) - ins), z + 2 * FH + .5, z + 4 * FH - .7, 1.6, 2)
    for k in range(4 if LL > 20 else 3): t = lerp(p, q, (k + .35) / (3.7 if LL > 20 else 2.7)); t = np.array(t) - nn * 1.1; rod('concrete', (*t, z), (*t, z + 2 * FH - .6), .55, 22, col=(1.1, 1.08, 1.02))
core = list(Polygon(head).buffer(-5, join_style=2).exterior.coords)[:-1]; core = ccw(core)
for p, q in zip(core, core[1:] + core[:1]): curtain(p, q, z, z + 2 * FH - .5, 1.5, 2.4)
flat('limestone', Polygon(head), z + 2 * FH - .58, (.7, .67, .62)); flat('roofgravel', Polygon(head).buffer(-.4), z + 4 * FH + .2)
# stair tower of glass between the two parts
t0, t1 = np.array(lerp(b, c, .225)), np.array(lerp(b, c, .29))
q0, q1 = (t0 + n * .9, t1 + n * .9) if u[0] * n[1] - u[1] * n[0] < 0 else (t1 + n * .9, t0 + n * .9); curtain(tuple(q0), tuple(q1), z, z + H + 1.4, 1.5, 2.2); box('limestone', *((t0 + t1) / 2 - n * 2), z + H + .8, math.dist(t0, t1), 5.6, .6, r, STONE)

# Pavilion: glass and limestone hall under one thin overhanging roof
pv = HALL = ccw(B['pavilion']); ph = 12.4
for i, (p, q) in enumerate(zip(pv, pv[1:] + pv[:1])):
    uu = unit(p, q); nn = np.array((uu[1], -uu[0])); LL = math.dist(p, q); rr = math.atan2(uu[1], uu[0]); k = max(3, round(LL / 7)); faces_quad = np.dot(nn, np.subtract(M.quad_center, lerp(p, q, .5))) > 0
    for j in range(k):
        g0, g1 = lerp(p, q, j / k), lerp(p, q, (j + 1) / k)
        if faces_quad or j % 2: curtain(g0, g1, z + (4.2 if faces_quad else .6), z + ph, 1.5, 2.05); (box('limestone', *lerp(g0, g1, .5), z, 7, .5, .6, rr, STONE) if not faces_quad else None)
        else:
            quad('limestone', (*g0, z), (*g1, z), (*g1, z + ph), (*g0, z + ph), STONE)
            for t in (.2, .75): m = np.array(lerp(g0, g1, t)) + nn * .05; box('paint', *m, z + random.choice((1, 3, 5)), .9, .12, random.uniform(4, 7), rr, MAROON)
        if faces_quad: m = np.array(g0) - nn * .4; rod('concrete', (*m, z), (*m, z + 4.2), .4, 18, col=(1.1, 1.08, 1.04))
    if faces_quad: o3 = np.array(lerp(p, q, .5)); ins = nn * 4; curtain(tuple(np.array(p) - ins), tuple(np.array(q) - ins), z, z + 4.2, 1.6, 2.1)
pp = Polygon(pv); flat('limestone', pp, z + 4.15, (.8, .77, .7)); over = pp.buffer(3.2, join_style=2)
flat('paint', over, z + ph + 1.0, (.42, .43, .45), skirt=.55)
c4 = ccw(list(over.exterior.coords)[:-1])[::-1]; face('paint', [(*q, z + ph + .45) for q in c4], (.7, .62, .5))

# campus buildings with the tan brick used across Pelican Island
building(B['student'], z, 2, 4.6, 'brick', col=TAN, win=2.6, gap=2.4, head=3.2, cols=2, band='concrete', units=8)
building(B['classroom'], z, 3, 4.0, 'brick', col=TAN, win=1.5, gap=1.9, sill=1, head=2.9, cols=1, band='concrete', units=6)
building(B['library'], z, 2, 5.0, 'brick', col=TAN, win=1.2, gap=3.2, sill=.7, head=3.9, cols=1, rows=3, band='concrete', units=6)
building(B['kirham'], z, 2, 3.7, 'brick', col=TAN, win=1.6, gap=2, units=4)
building(B['powell'], z, 2, 4.8, 'stucco', col=(.92, .86, .74), win=3.2, gap=3, sill=1.1, head=3.3, cols=3, base='brick', units=14)
px, py = P(470, 186); building([(px - 9, py - 8), (px + 9, py - 8), (px + 9, py + 8), (px - 9, py + 8)], z + 9.6, 1, 6, 'stucco', col=(1, .99, .96), win=0, units=1)
building(B['ocsb'], z, 4, 4.3, 'brick', col=(1.02, .84, .64), win=2.2, gap=2.1, sill=1.0, head=3.1, cols=2, band='concrete', units=7)
building(B['facility'], z, 1, 5, 'brick', col=TAN, win=1.6, gap=4, units=3); building(B['waterfront'], z, 1, 4.6, 'brick', col=TAN, win=1.6, gap=3, units=1)
building(B['seaaggie'], z, 2, 4.8, 'corrugated', col=(.62, .66, .72), win=2, gap=5, base='brick', head=3, units=5); building(B['marineops'], z, 2, 4.2, 'corrugated', col=(1.05, 1.02, .94), win=1.8, gap=3.6, base='brick', units=4)
building(B['rec'], z, 2, 5.2, 'brick', col=TAN, win=3, gap=3, sill=.8, head=4, cols=2, rows=2, units=7)
for k in ('atlantic', 'pacific'):
    building(B[k], z, 4, 3.3, 'stucco', base='redbrick', col=(.98, .95, .9), win=1.5, gap=1.7, sill=.8, head=2.6, cols=2, band='concrete', units=10)
    pts = ccw(B[k])
    for p, q in zip(pts, pts[1:] + pts[:1]):                       # projecting red brick bays with maroon caps
        uu = unit(p, q); nn = np.array((uu[1], -uu[0])); LL = math.dist(p, q); rr = math.atan2(uu[1], uu[0])
        for i in range(int(LL // 17)):
            m = np.array(lerp(p, q, (i + .5) / (LL // 17))); w2 = uu * 2.6; o1, o2 = m - w2 + nn * 1.1, m + w2 + nn * 1.1
            wall(tuple(o1), tuple(o2), z, 4, 3.3, 'redbrick', win=1.7, gap=.6, sill=.7, head=2.6, margin=.5)
            quad('redbrick', (*(m - w2), z), (*o1, z), (*o1, z + 14.6), (*(m - w2), z + 14.6)); quad('redbrick', (*o2, z), (*(m + w2), z), (*(m + w2), z + 14.6), (*o2, z + 14.6))
            quad('redbrick', (*o1, z + 13.2), (*o2, z + 13.2), (*o2, z + 14.6), (*o1, z + 14.6)); box('paint', *(m + nn * .3), z + 14.6, 5.9, 2.4, .25, rr, MAROON)
for k in ('polaris', 'polaris2', 'apt4'): building(B[k], z, 3, 3.2, 'stucco', base='redbrick', col=(.95, .9, .8), win=1.5, gap=1.9, units=4)
for k in ('apt1', 'apt2', 'apt3', 'apt5'): building(B[k], z, 3, 3.1, 'stucco', col=random.choice([(.9, .82, .68), (.72, .78, .8), (.92, .88, .78)]), win=1.4, gap=1.8, units=2)
for k in ('reslife', 'admin1', 'admin2'): building(B[k], z, 1, 4.4, 'brick', col=TAN, win=1.6, gap=2, units=2)
building(B['wetlands'], z, 1, 3.8, 'wood', col=(1.1, 1, .9), win=1.6, gap=1.6, roof='corrugated', units=0)

# Bracewell Clock Tower: tapered white stone with a maroon roof
TOWER = cx, cy = M.quad_center; ang = math.atan2(*unit(b, c)[::-1]); ca, sa = math.cos(ang), math.sin(ang)
def sq(h, zz): return [(cx + ca * i * h - sa * j * h, cy + sa * i * h + ca * j * h, zz) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
def frustum(m, h0, z_0, h1, z_1, col=(1, 1, 1)):
    A, C = sq(h0, z_0), sq(h1, z_1)
    for i in range(4): quad(m, A[i], A[(i + 1) % 4], C[(i + 1) % 4], C[i], col)
    face(m, C, col)
TW = (1.2, 1.17, 1.1)
frustum('concrete', 4.6, z, 4.6, z + .35); frustum('concrete', 4.1, z + .35, 4.1, z + .7); frustum('stucco', 3.25, z + .7, 3.15, z + 1.7, TW)
hz = lambda k: 3.0 - 1.15 * k
for i in range(9): k0, k1 = i / 9, (i + 1) / 9; frustum('stucco', hz(k0), z + 1.7 + 17.6 * k0 + .05, hz(k1), z + 1.7 + 17.6 * k1, TW); frustum('stucco', hz(k0) - .07, z + 1.62 + 17.6 * k0, hz(k0) - .07, z + 1.8 + 17.6 * k0, (.7, .68, .64))
top = z + 19.3; frustum('stucco', 1.85, top, 1.82, top + 3.6, TW); frustum('concrete', 2.15, top + 3.6, 2.15, top + 3.95, (1.15, 1.1, 1.05)); frustum('stucco', 1.98, top - .02, 1.98, top + .2, TW)
frustum('seam', 2.5, top + 3.95, .05, top + 7.4, MAROON); rod('paint', (cx, cy, top + 7.3), (cx, cy, top + 8.4), .05, 6, col=(.6, .6, .6))
for dx, dy in ((1, 0), (0, 1), (-1, 0), (0, -1)):
    nn = np.array((ca * dx - sa * dy, sa * dx + ca * dy, 0)); uu = np.array((-nn[1], nn[0], 0)); o3 = np.array((cx, cy, top + 1.95)) + nn * 1.86
    rod('paint', o3, o3 + nn * .09, 1.28, 40, col=(.05, .05, .06)); rod('clockface', o3 + nn * .09, o3 + nn * .12, 1.16, 40)
    up = np.array((0, 0, 1))
    for h in range(12): t = math.tau * h / 12; dd = uu * math.sin(t) + up * math.cos(t); beam('paint', o3 + nn * .14 + dd * .88, o3 + nn * .14 + dd * 1.07, .07 if h % 3 else .12, .02, DARK)
    for t, l, wv in ((math.tau * 7 / 12, .62, .1), (0, .92, .07)): dd = uu * math.sin(t) + up * math.cos(t); beam('paint', o3 + nn * .16 - dd * .15, o3 + nn * .16 + dd * l, wv, .02, DARK)
# the evening's schedule, one line on each stone block of the face that looks at the camera
PLAN = [('7:00', 'Check in'), ('7:20', 'Finalize teams'), ('7:30', 'Start building'), ('10:30', 'Submit project'), ('10:45', 'Demos'), ('11:40', 'Awards')]
nf = max([np.array((ca * dx - sa * dy, sa * dx + ca * dy, 0)) for dx, dy in ((1, 0), (0, 1), (-1, 0), (0, -1))], key=lambda q: np.dot(q[:2], (56, -56))); uf = np.array((-nf[1], nf[0], 0))
slope = math.atan2(1.15, 17.6); nt = nf * math.cos(slope) + np.array((0, 0, math.sin(slope))); vt = np.cross(nt, uf)
for i, (hour, what) in enumerate(PLAN):
    k = (7 - i + .5) / 9; o3 = np.array((cx, cy, z + 1.7 + 17.6 * k)) + nf * (hz(k) + .035)
    text('towertime', hour, o3 + vt * .1, uf, nt, 1.0, depth=.02, font=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'archivo-sign.ttf')); text('towertext', what, o3 - vt * .66, uf, nt, .58, depth=.02, font=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'archivo-sign.ttf'))
# the rest of the evening on the blocks above and below, and the title letters that float in the harbour
SIGN = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'archivo-sign.ttf')
for i, rows in ((8, ('One Friday night', '7 to midnight')), (1, ('Check-in room', 'to be announced')), (0, ('Demos: 3 minutes,', '1 more for questions'))):
    k = (i + .5) / 9; o3 = np.array((cx, cy, z + 1.7 + 17.6 * k)) + nf * (hz(k) + .035)
    for row, dy in zip(rows, (.14, -.56)): text('towertime' if i == 8 else 'towertext', row, o3 + vt * dy, uf, nt, .43 if i == 8 else .54, depth=.02, font=SIGN)
text('signwhite', 'HARBOR HACK', (0, 0, 0), (1, 0, 0), (0, -1, 0), 15.7, 'title', col=(.8, .8, .78), depth=1.0, font=SIGN)
# flag poles and benches in the quad, entrance sign
for i in range(3):  # the cloth itself is animated in src/flags.ts
    x, y = np.add(M.quad_center, unit(b, c) * (16 + i * 4)); h = 12 if i == 2 else 11
    rod('concrete', (x, y, z), (x, y, z + .25), .45, 20); rod('paint', (x, y, z), (x, y, z + h), .085, 14, .045, (.8, .8, .82)); ball('paint', (x, y, z + h + .06), .12, 12, 8, col=(.8, .62, .22))
    rod('cloth', (x + .16, y, z + 1.2), (x + .11, y, z + h - .1), .012, 5, col=(.8, .8, .78)); rod('paint', (x + .1, y, z + 1.2), (x + .2, y, z + 1.2), .03, 6, col=(.6, .6, .6))
for i in range(8): t = i / 8 * math.tau + .3; put('bench', cx + 8.7 * math.cos(t), cy + 8.7 * math.sin(t), z, t + math.pi / 2)
sx, sy = P(497, -14); su = unit(P(470, 5), P(510, -30)); sn = np.array((-su[1], su[0])); r = math.atan2(su[1], su[0])
box('concrete', sx, sy, z, 8.4, 1.6, .7, r); box('paint', sx, sy, z + .7, 7.6, .35, 2.4, r, (.72, .72, .73)); q = np.array((sx, sy)) - su * 4.2; box('paint', *q, z + .3, .5, .7, 4.2, r, MAROON); rod('concrete', (*(q - su * .9), z), (*(q - su * .9), z + 4.4), .42, 24, col=(1.25, 1.25, 1.22))
for sgn in (1, -1): text('paint', 'TEXAS A&M UNIVERSITY\nGALVESTON CAMPUS', (*(np.array((sx, sy)) + sn * sgn * .18), z + 1.95), (*(su * -sgn), 0), (*(sn * sgn), 0), .5, col=MAROON)

# industrial neighbours to the east
def shed(pts, h, col):
    pts = ccw(pts)
    for p, q in zip(pts, pts[1:] + pts[:1]):
        quad('corrugated', (*p, G), (*q, G), (*q, G + h), (*p, G + h), col); L_ = math.dist(p, q); k = int(L_ // 24); uu = unit(p, q); nn = np.array((uu[1], -uu[0]))
        for i in range(k): m = np.array(lerp(p, q, (i + .5) / k)) + nn * .06; box('corrugated', *m, G, 6, .12, 6, math.atan2(uu[1], uu[0]), (.45, .47, .5))
    p = pts; L0, L1 = math.dist(p[0], p[1]), math.dist(p[1], p[2])
    if L0 < L1: p = p[1:] + p[:1]
    m0, m1 = lerp(p[1], p[2], .5), lerp(p[3], p[0], .5); rh = G + h + min(L0, L1) * .09
    cr = [x * .9 for x in col]
    quad('corrugated', (*p[0], G + h), (*p[1], G + h), (*m0, rh), (*m1, rh), cr); quad('corrugated', (*p[2], G + h), (*p[3], G + h), (*m1, rh), (*m0, rh), cr)
    face('corrugated', [(*p[1], G + h), (*p[2], G + h), (*m0, rh)], col); face('corrugated', [(*p[3], G + h), (*p[0], G + h), (*m1, rh)], col)
shed(B['warehouse'], 13, (.88, .88, .85)); shed(B['warehouse2'], 11, (.7, .73, .75))
for x, y, rr in M.tanks:
    rod('paint', (x, y, G), (x, y, G + 13), rr, 48, col=(.8, .8, .76), caps=False); ball('paint', (x, y, G + 13), rr, 48, 4, .12, (.76, .76, .72), half=True)
    for i in range(1, 6): rod('paint', (x, y, G + i * 2.3), (x, y, G + i * 2.3 + .12), rr + .05, 48, col=(.62, .62, .58), caps=False)
    for i in range(14): t = i / 14 * 1.6; box('paint', x + (rr + .5) * math.cos(t), y + (rr + .5) * math.sin(t), G + i * .93, 1.9, .9, .12, t + 1.57, (.55, .55, .52))

# ---------------------------------------------------------------- Pelican Island bridge
def span(t0, t1, g='static', base=(0, 0, 0)):
    n = max(1, round((t1 - t0) / 12))
    for i in range(n):
        a, b = t0 + (t1 - t0) * i / n, t0 + (t1 - t0) * (i + 1) / n; za, zb = deck(a), deck(b)
        def q(t, o, h): x, y = bridge_at(t, o); return (x - base[0], y - base[1], h - base[2])
        quad('asphalt', q(a, 5.2, za), q(a, -5.2, za), q(b, -5.2, zb), q(b, 5.2, zb), (1.05, 1.05, 1.05), g)
        for o in (-.12, .12): quad('yellow', q(a, o + .05, za + .03), q(a, o - .05, za + .03), q(b, o - .05, zb + .03), q(b, o + .05, zb + .03), g=g)
        for o in (-4.6, 4.6): quad('line', q(a, o + .06, za + .03), q(a, o - .06, za + .03), q(b, o - .06, zb + .03), q(b, o + .06, zb + .03), g=g)
        for s in (-1, 1):
            beam('concrete', q(a, s * 5.35, za - .1), q(b, s * 5.35, zb - .1), .45, .7, (.98, .96, .92), g); beam('concrete', q(a, s * 5.4, za + .82), q(b, s * 5.4, zb + .82), .28, .24, (1, .98, .94), g)
            for k in range(4): t = a + (b - a) * (k + .5) / 4; h = deck(t); beam('concrete', q(t, s * 5.4, h + .2), q(t, s * 5.4, h + .75), .24, .24, g=g)
        for o in (-3.6, -1.2, 1.2, 3.6): beam('concrete' if g == 'static' else 'paint', q(a, o, za - .75), q(b, o, zb - .75), .5, 1.1, (.8, .79, .75) if g == 'static' else (.28, .32, .33), g)
        quad('concrete', q(b, 5.2, zb - .22), q(b, -5.2, zb - .22), q(a, -5.2, za - .22), q(a, 5.2, za - .22), (.7, .69, .66), g)
span(0, LIFT[0]); span(LIFT[1], M.blen)
for t in np.arange(12, M.blen, 12):
    if LIFT[0] - 6 < t < LIFT[1] + 6: continue
    h = deck(t); p0, p1 = bridge_at(t, 5.2), bridge_at(t, -5.2); beam('concrete', (*p0, h - 1.75), (*p1, h - 1.75), 1.1, 1, (.88, .86, .82))
    for o in (-4.2, -1.4, 1.4, 4.2): x, y = bridge_at(t, o); rod('concrete', (x, y, -5), (x, y, h - 2.2), .4, 10, col=(.82, .8, .75), caps=False); rod('concrete', (x, y, -.4), (x, y, .7), .42, 10, col=(.3, .31, .26), caps=False)
rr = math.atan2(M.bdir[1], M.bdir[0])
for t in (LIFT[0] - 3, LIFT[1] + 3):
    x, y = bridge_at(t); box('concrete', x, y, -5, 6.4, 13.5, deck(t) + 3.7, rr, (.9, .88, .84))
    for s in (-1, 1): q = bridge_at(t, s * 8.6); box('concrete', *q, -5, 7, 4, 8.2, rr, (.8, .78, .74))
hx, hy = bridge_at(LIFT[0] - 3, -9.2); zz = deck(480); box('concrete', hx, hy, 2, 5, 4.6, zz - 1.2, rr, (.9, .88, .84)); cr, sr = math.cos(rr), math.sin(rr)
hc = [(hx + cr * i * 2.6 - sr * j * 2.4, hy + sr * i * 2.6 + cr * j * 2.4) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
building(hc, zz + .8, 1, 2.6, 'stucco', col=CREAM, win=0, units=0, parapet=.1)
for p, q in zip(hc, hc[1:] + hc[:1]): curtain(p, q, zz + 3.5, zz + 5.4, 1.2, 1.9)
hp = Polygon(hc).buffer(.9, join_style=2); flat('seam', hp, zz + 5.7, MAROON, skirt=.3)
base = (*bridge_at(LIFT[0]), deck(LIFT[0])); span(LIFT[0], LIFT[1], 'leaf', base)
def lq(t, o, h): x, y = bridge_at(t, o); return (x - base[0], y - base[1], h)
for s in (-1, 1):
    T = np.linspace(LIFT[0], LIFT[1], 9)
    for i in range(8):
        hh = lambda k: 1.2 + 3.4 * math.sin(math.pi * (k + .6) / 9.2)
        beam('paint', lq(T[i], s * 5.9, hh(i)), lq(T[i + 1], s * 5.9, hh(i + 1)), .4, .4, (.3, .36, .36), 'leaf'); beam('paint', lq(T[i], s * 5.9, -1), lq(T[i + 1], s * 5.9, -1), .45, .5, (.3, .36, .36), 'leaf')
        beam('paint', lq(T[i], s * 5.9, -1), lq(T[i], s * 5.9, hh(i)), .28, .28, (.3, .36, .36), 'leaf'); j = i if i % 2 else i + 1; beam('paint', lq(T[i], s * 5.9, -1 if i % 2 else hh(i)), lq(T[i + 1], s * 5.9, hh(i + 1) if i % 2 else -1), .24, .24, (.3, .36, .36), 'leaf')
for t in (LIFT[0] - 9, LIFT[1] + 9):
    for s in (-1, 1): x, y = bridge_at(t, s * 6); h = deck(t); rod('paint', (x, y, h), (x, y, h + 4.6), .11, 8, col=(.25, .25, .26)); box('paint', x, y, h + 3.6, .3, .9, 1.1, rr, (.05, .05, .05)); ball('redlamp', (x + .18 * cr, y + .18 * sr, h + 4.3), .14, 8, 5); ball('redlamp', (x - .18 * cr, y - .18 * sr, h + 4.3), .14, 8, 5)
for i, t in enumerate(np.arange(40, 760, 46)):
    h = deck(t) + .08; s = 1 if i % 2 else -1
    if LIFT[0] - 14 < t < LIFT[1] + 14: continue
    put('moving_' + random.choice(['sedan', 'suv', 'pickup']), *bridge_at(t + random.uniform(-9, 9), 2.4 * s), h, rr + (0 if s > 0 else math.pi), 1, random.choice(CAR))
for t in np.arange(30, 900, 48):
    if LIFT[0] - 10 < t < LIFT[1] + 10: continue
    x, y = bridge_at(t, 5.6); h = deck(t); ax, ay = bridge_at(t, 3.2); rod('paint', (x, y, h), (x, y, h + 8.4), .1, 8, .06, (.6, .61, .62)); beam('paint', (x, y, h + 8.4), (ax, ay, h + 8.7), .08, .08, (.6, .61, .62)); box('paint', ax, ay, h + 8.6, .7, .3, .12, rr, (.5, .5, .5))

# ---------------------------------------------------------------- piers, basin and bulkheads
def deckpier(a, b, w, top, m='concrete', step=9, col=(.95, .93, .88), th=.8):
    u = unit(a, b); L_ = math.dist(a, b); r = math.atan2(u[1], u[0]); c = lerp(a, b, .5); box(m, *c, top - th, L_, w, th, r, col, bottom=True); v = np.array((-u[1], u[0]))
    for t in np.arange(step / 2, L_, step):
        p = np.array(a) + u * t; q = [p + v * o for o in np.linspace(-w / 2 + .6, w / 2 - .6, max(2, int(w // 4)))]; beam('concrete', (*q[0], top - th - .35), (*q[-1], top - th - .35), .7, .7, (.75, .73, .7))
        for s in q: rod('concrete', (*s, -5), (*s, top - th - .3), .33, 9, col=(.62, .6, .55), caps=False); rod('concrete', (*s, -.5), (*s, .55), .35, 9, col=(.2, .21, .17), caps=False)
PA, PB = M.pier_a, M.pier_b; TOP = 3.0
deckpier(PA, PB, 10, TOP)
for a_, b_ in (('482,306', '478,334'), ('594,318', '588,360'), ('624,328', '616,367')): deckpier(P(*map(float, a_.split(','))), P(*map(float, b_.split(','))), 7.5, TOP, step=7)
rp = math.atan2(pd[1], pd[0]); plen = math.dist(PA, PB)
def on(t, o, z_=TOP): return (PA[0] + pd[0] * t + pn[0] * o, PA[1] + pd[1] * t + pn[1] * o, z_)
for t in np.arange(4, plen, 11): q = on(t, 4.2); rod('paint', q, (q[0], q[1], q[2] + .55), .22, 12, col=DARK); rod('paint', (q[0], q[1], q[2] + .55), (q[0], q[1], q[2] + .75), .36, 12, col=DARK)
for t in np.arange(3, plen, 8): q = on(t, 5.35, .4); box('paint', q[0], q[1], .4, 1.2, .7, 2.3, rp, (.035, .035, .04))
for t in np.arange(10, plen, 26): q = on(t, -4.3); rod('paint', q, (q[0], q[1], q[2] + 9), .11, 8, .07, (.55, .56, .57)); box('paint', q[0], q[1], q[2] + 9, .4, 1.4, .16, rp, (.4, .4, .4))
for t, cc in ((26, (.03, .1, .2)), (39, (.03, .1, .2)), (52, (.28, .05, .03)), (150, (.7, .7, .68))): q = on(t, -2.6); box('corrugated', q[0], q[1], TOP, 12.2, 2.44, 2.6, rp, tuple(3.2 * k for k in cc))
for t in np.arange(1, plen, 2.5):
    p, q = on(t, -4.8), on(min(t + 2.5, plen), -4.8); beam('paint', p, (p[0], p[1], TOP + 1.1), .06, .06, (.75, .75, .72))
    for h in (.55, 1.1): beam('paint', (p[0], p[1], TOP + h), (q[0], q[1], TOP + h), .05, .05, (.75, .75, .72))
# concrete bulkhead along the basin and marine operations quay
for ln in getattr(M.bulkhead, 'geoms', [M.bulkhead]):
    flat('concrete', ln.buffer(.55, cap_style=2, join_style=2), G + .35, (.95, .93, .88), skirt=6)
    for t in np.arange(3, ln.length, 9): q = ln.interpolate(t); rod('paint', (q.x, q.y, G + .3), (q.x, q.y, G + .95), .18, 10, col=DARK)
# floating docks in the small boat basin
fa, fb = P(722, 283), P(715, 345); fu = unit(fa, fb); fv = np.array((-fu[1], fu[0])); rf = math.atan2(fu[1], fu[0]); mid = lerp(fa, fb, .5)
box('wood', *mid, .15, math.dist(fa, fb), 2.4, .45, rf, bottom=True); slips = []
for i in range(6):
    q = np.array(fa) + fu * (6 + i * 10.5)
    for s in (-1, 1):
        e2 = q + fv * s * 6.2; box('wood', *e2, .15, 1.1, 10, .4, rf, bottom=True); pe = q + fv * s * 11; rod('wood', (*pe, -4), (*pe, 3), .2, 9, col=(.7, .6, .5)); slips.append((q + fu * 5.2 + fv * s * 6.6, rf + math.pi / 2 * s))
deckpier(P(364, 315), P(364, 354), 2.6, 1.9, 'wood', 5, (1, 1, 1), .2); deckpier(P(343, 354), P(386, 354), 2.6, 1.9, 'wood', 5, (1, 1, 1), .2)
# wetlands boardwalk
bw = [P(*q) for q in ((250, 128), (262, 160), (276, 186))]
for a_, b_ in zip(bw, bw[1:]): deckpier(a_, b_, 2, 2.3, 'wood', 4, (1, 1, 1), .2)

# ---------------------------------------------------------------- street furniture, power line
LAMPS = []
def lamp(x, y, h=8.5, r=0): LAMPS.append((x, y, h, 1.0)); [box('lampglow', x + math.cos(r) * s * .7, y + math.sin(r) * s * .7, G + h - .03, .8, .28, .04, r, bottom=True) for s in (-1, 1)]; rod('paint', (x, y, G), (x, y, G + h), .1, 8, .06, (.13, .13, .14)); rod('concrete', (x, y, G), (x, y, G + .6), .28, 12); [box('paint', x + math.cos(r) * s * .7, y + math.sin(r) * s * .7, G + h, .9, .34, .12, r, (.2, .2, .21)) for s in (-1, 1)]
for ln, step, off in ((M.loop, 38, 6.2), (M.pier_road, 38, 6), (M.clipper, 45, -7)):
    q = ln.parallel_offset(abs(off), 'left' if off > 0 else 'right')
    for t in np.arange(12, q.length, step):
        p, p2 = q.interpolate(t), q.interpolate(t + 1); lamp(p.x, p.y, 8.5, math.atan2(p2.y - p.y, p2.x - p.x) + math.pi / 2)
for poly in M.lots:
    for i in range(int(poly.area // 1500)):
        x0, y0, x1, y1 = poly.bounds; x, y = random.uniform(x0, x1), random.uniform(y0, y1)
        if poly.buffer(-2).contains(Point(x, y)): lamp(x, y, 9.5)
pl = M.parkway.parallel_offset(11, 'left'); prev = None
for t in np.arange(0, pl.length, 46):
    q, q2 = pl.interpolate(t), pl.interpolate(min(t + 1, pl.length)); h = math.atan2(q2.y - q.y, q2.x - q.x) + math.pi / 2; A = (q.x, q.y); rod('wood', (*A, G - .5), (*A, G + 12.5), .19, 9, .13, (.75, .62, .5)); box('wood', *A, G + 11.4, 2.6, .14, .16, h, (.7, .6, .5)); ends = [(q.x + math.cos(h) * o, q.y + math.sin(h) * o, G + 11.8) for o in (-1.2, 0, 1.2)]
    for w_ in ends: rod('paint', (w_[0], w_[1], G + 11.5), w_, .06, 6, col=(.3, .2, .15))
    if prev:
        for u0, u1 in zip(prev, ends):
            for k in range(8): f_ = lambda s: (u0[0] + (u1[0] - u0[0]) * s, u0[1] + (u1[1] - u0[1]) * s, u0[2] - 4 * .9 * s * (1 - s)); beam('paint', f_(k / 8), f_((k + 1) / 8), .035, .035, (.04, .04, .04))
    prev = ends
for _ in range(16):
    while True:
        x, y = random.uniform(-130, 110), random.uniform(80, 330); pt = Point(x, y)
        if not M.hard.buffer(3).contains(pt) and M.paths.buffer(9).contains(pt): break
    put(random.choice(('picnic', 'bench')), x, y)

exec(open(os.path.join(os.path.dirname(__file__), 'harbor.py')).read())
exec(open(os.path.join(os.path.dirname(__file__), 'nature.py')).read())
exec(open(os.path.join(os.path.dirname(__file__), 'night.py')).read())
# the road that src/traffic.ts drives: parkway, then bridge, one point every 6 m, and where cars wait for the drawbridge
way = [(p.x, G + .08, -p.y) for p in (M.parkway.interpolate(t) for t in np.arange(0, M.parkway.length, 6))]
way += [(bridge_at(t)[0], deck(t) + .08, -bridge_at(t)[1]) for t in np.arange((-M.parkway.length) % 6, M.blen, 6)]
place['route'] = [[round(float(v), 2) for v in p] for p in way]; place['gates'] = [[round(M.parkway.length + LIFT[0] - 12, 1), round(M.parkway.length + LIFT[1] + 12, 1)]]
json.dump(place, open(f'{OUT}/placements.json', 'w'), separators=(',', ':'))
print({k: len(v) for k, v in place.items()})
ORIGINS['title'] = ((0, 0, 0), 0)
export(f'{OUT}/campus.glb', ORIGINS)
exec(open(os.path.join(os.path.dirname(__file__), 'props.py')).read())
