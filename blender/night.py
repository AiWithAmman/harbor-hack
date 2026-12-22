# Part of campus.py: walkway lamps, and a map of where light falls after dark
import cv2
from scipy.ndimage import distance_transform_edt
blocked = M.hard.buffer(.7); posts = []
for p_ in M.paths_l:
    ln = LineString(p_)
    for t in np.arange(9, ln.length, 24):
        a, b = ln.interpolate(t), ln.interpolate(min(t + 1, ln.length)); d_ = math.dist(a.coords[0], b.coords[0]) or 1
        for s in (1, -1):
            x, y = a.x - (b.y - a.y) / d_ * 2.6 * s, a.y + (b.x - a.x) / d_ * 2.6 * s
            if blocked.contains(Point(x, y)) or math.dist((x, y), M.quad_center) < 13 or any(math.dist((x, y), q) < 17 for q in posts) or any(math.dist((x, y), q) < 2.4 for q in taken): continue
            posts.append((x, y)); break
for x, y in posts:
    put('post', x, y, rot=0)
    rod('concrete', (x, y, G - .1), (x, y, G + .3), .2, 12); rod('paint', (x, y, G), (x, y, G + 3.7), .065, 10, .05, (.05, .05, .055)); rod('paint', (x, y, G + 3.68), (x, y, G + 3.76), .17, 14, col=(.05, .05, .055))
    rod('lampglow', (x, y, G + 3.76), (x, y, G + 4.16), .13, 14, .15); rod('paint', (x, y, G + 4.16), (x, y, G + 4.24), .25, 16, .06, (.05, .05, .055)); LAMPS.append((x, y, 3.9, .3))
# red: lamp pools, green: floodlit fronts, blue: light spilling out of the buildings. One metre per pixel, square-root coded
GW, GH = 1200, 890; gx, gy = np.meshgrid(np.arange(GW) - 560 + .5, 560 - np.arange(GH) - .5); glow = np.zeros((GH, GW, 3), np.float32)
for x, y, h_, k in LAMPS: d2 = (gx - x) ** 2 + (gy - y) ** 2; glow[..., 0] += k * h_ ** 3 / (d2 + h_ * h_) ** 1.5 * (d2 < 3600)
def fill(poly, v=1):
    im = np.zeros((GH, GW), np.float32)
    for q in getattr(poly, 'geoms', [poly]): cv2.fillPoly(im, [np.int32([((x + 560) * 8, (560 - y) * 8) for x, y in q.exterior.coords])], v, cv2.LINE_AA, 3)
    return im
far_ = distance_transform_edt(fill(M.built) < .5); glow[..., 2] = np.exp(-far_ / 4.5) * .42
glow[..., 2] = np.maximum(glow[..., 2], fill(Polygon(ENTRY).buffer(3)) * .8)
o_, t_ = ORIGINS['ship']; u_ = np.array((math.cos(t_), math.sin(t_))); w_ = np.array((-u_[1], u_[0]))
ship_ = Polygon([tuple(np.array(o_[:2]) + u_ * a + w_ * b) for a, b in ((-85, -16), (90, -16), (90, 16), (-85, 16))])
front = LineString(FRONT).buffer(3.4)
glow[..., 1] = np.maximum.reduce([fill(Point(TOWER).buffer(8)), fill(front) * .6, fill(ship_) * .5, fill(Polygon(HALL).buffer(1.5)) * .3])
glow[..., 1] = cv2.GaussianBlur(glow[..., 1], (0, 0), 1.6)
cv2.imwrite(f'{OUT}/glow.png', (np.sqrt(np.clip(glow, 0, 1)) * 255).astype(np.uint8)[..., ::-1]); print('lamps', len(LAMPS), 'on paths', len(posts))
