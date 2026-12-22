"""Mesh helpers: faces are collected per (group, material) and written once as Blender meshes."""
import math, random
import bpy, bmesh
import numpy as np
import mapbox_earcut as earcut
from shapely.geometry import Polygon

GROUPS = {}


def face(mat, pts, col=(1, 1, 1), g='static'):
    GROUPS.setdefault((g, mat), []).append((np.array(pts, float), col))


def quad(mat, a, b, c, d, col=(1, 1, 1), g='static'):
    face(mat, (a, b, c, d), col, g)


def box(mat, x, y, z, sx, sy, sz, rot=0, col=(1, 1, 1), g='static', bottom=False):
    """Box centred on x,y with its base at z."""
    c, s = math.cos(rot), math.sin(rot)
    p = [(x + c * i * sx / 2 - s * j * sy / 2, y + s * i * sx / 2 + c * j * sy / 2, z + k * sz)
         for k in (0, 1) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for f in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)) + (((3, 2, 1, 0),) if bottom else ()):
        face(mat, [p[i] for i in f], col, g)


def beam(mat, a, b, w, h=None, col=(1, 1, 1), g='static'):
    """Square bar between two points."""
    h = h or w
    a, b = np.array(a, float), np.array(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    s = np.cross(d, (0, 0, 1))
    s = np.array((1.0, 0, 0)) if np.linalg.norm(s) < 1e-4 else s / np.linalg.norm(s)
    u = np.cross(s, d)
    r = [s * i * w / 2 + u * j * h / 2 for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for i in range(4):
        j = (i + 1) % 4
        quad(mat, a + r[i], a + r[j], b + r[j], b + r[i], col, g)
    face(mat, [a + r[i] for i in (3, 2, 1, 0)], col, g)
    face(mat, [b + r[i] for i in range(4)], col, g)


def rod(mat, a, b, r, seg=10, r2=None, col=(1, 1, 1), g='static', caps=True):
    r2 = r if r2 is None else r2
    a, b = np.array(a, float), np.array(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    s = np.cross(d, (0, 0, 1))
    s = np.array((1.0, 0, 0)) if np.linalg.norm(s) < 1e-4 else s / np.linalg.norm(s)
    u = np.cross(s, d)
    ring = [(s * math.cos(t) + u * math.sin(t)) for t in np.linspace(0, math.tau, seg, False)]
    for i in range(seg):
        j = (i + 1) % seg
        quad(mat, a + ring[i] * r, a + ring[j] * r, b + ring[j] * r2, b + ring[i] * r2, col, g)
    if caps:
        face(mat, [b + v * r2 for v in ring], col, g)
        face(mat, [a + v * r for v in ring[::-1]], col, g)


def ball(mat, c, r, seg=12, rings=7, squash=1, col=(1, 1, 1), g='static', half=False):
    c = np.array(c, float)
    lo = 0 if half else -math.pi / 2
    def p(i, j):
        a, b = math.tau * i / seg, lo + (math.pi / 2 - lo) * j / rings
        return c + r * np.array((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b) * squash))
    for j in range(rings):
        for i in range(seg):
            q = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]
            if j == rings - 1: q = q[:3]
            elif j == 0 and not half: q = [q[0], q[2], q[3]]
            face(mat, q, col, g)


def blob(mat, c, r, rot=0, seg=14, rings=8, col=(1, 1, 1), g='static'):
    """Ellipsoid with radii r, turned about z."""
    cs, sn = math.cos(rot), math.sin(rot)
    def p(i, j):
        a, b = math.tau * i / seg, math.pi * (j / rings - .5)
        x, y, z = r[0] * math.cos(a) * math.cos(b), r[1] * math.sin(a) * math.cos(b), r[2] * math.sin(b)
        return (c[0] + cs * x - sn * y, c[1] + sn * x + cs * y, c[2] + z)
    for j in range(rings):
        for i in range(seg):
            q = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]
            face(mat, q[:3] if j == rings - 1 else [q[0], q[2], q[3]] if j == 0 else q, col, g)


def rail(pts, h=1.05, g='static', col=(.8, .8, .78), step=2.2, mat='paint'):
    """Open handrail along a list of 3D points."""
    for a, b in zip(pts, pts[1:]):
        a, b = np.array(a, float), np.array(b, float); n = max(1, int(np.linalg.norm(b - a) // step))
        for k in (.36, .7, 1): beam(mat, a + (0, 0, h * k), b + (0, 0, h * k), .045, .045, col, g)
        for i in range(n + 1): q = a + (b - a) * i / n; beam(mat, q, q + (0, 0, h), .05, .05, col, g)


def ccw(pts):
    a = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1]))
    return list(pts) if a > 0 else list(pts)[::-1]


def flat(mat, poly, z, col=(1, 1, 1), skirt=0, g='static'):
    """Fill a shapely polygon at height z, with an optional vertical edge."""
    for p in getattr(poly, 'geoms', [poly]):
        if p.geom_type != 'Polygon' or p.area < .05: continue
        rings = [ccw(list(p.exterior.coords)[:-1])] + [ccw(list(r.coords)[:-1])[::-1] for r in p.interiors]
        v = np.array([q[:2] for r in rings for q in r], float)
        ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
        t = earcut.triangulate_float64(v, ends).reshape(-1, 3)
        for a, b, c in t:
            tri = [v[a], v[b], v[c]]
            if np.cross(np.append(tri[1] - tri[0], 0), np.append(tri[2] - tri[0], 0))[2] < 0: tri = tri[::-1]
            face(mat, [(q[0], q[1], z) for q in tri], col, g)
        if skirt:
            for r in rings:
                for a, b in zip(r, r[1:] + r[:1]):
                    quad(mat, (a[0], a[1], z - skirt), (b[0], b[1], z - skirt), (b[0], b[1], z), (a[0], a[1], z), col, g)


GLASS = [(.75, .89, .86), (.6, .77, .74), (.85, .99, .95), (.5, .65, .62), (1.25, 1.2, 1.1)]  # green above blue marks rooms that light up at night


def window(o, u, n, x, z, w, h, frame='frame', cols=2, rows=1, depth=.28, wall='limestone', col=(1, 1, 1), g='static', bar=.07):
    """Recessed window: reveal, glass and frame bars. o is the wall origin, u runs along it, n points out."""
    def p(a, b, d=0): return o + u * (x + a) + np.array((0, 0, z + b)) - n * d
    quad(wall, p(0, 0), p(w, 0), p(w, 0, depth), p(0, 0, depth), col, g)
    quad(wall, p(0, h, depth), p(w, h, depth), p(w, h), p(0, h), col, g)
    quad(wall, p(0, 0), p(0, 0, depth), p(0, h, depth), p(0, h), col, g)
    quad(wall, p(w, 0, depth), p(w, 0), p(w, h), p(w, h, depth), col, g)
    for i in range(cols):
        a, b = w * i / cols, w * (i + 1) / cols
        blind = random.random()
        quad('glass', p(a, 0, depth), p(b, 0, depth), p(b, h, depth), p(a, h, depth), random.choice(GLASS), g)
        if blind < .22:
            t = h * random.uniform(.55, .85)
            quad('blind', p(a, t, depth - .01), p(b, t, depth - .01), p(b, h, depth - .01), p(a, h, depth - .01), (1, 1, 1), g)
    e = depth - .06
    def bar_(a0, b0, a1, b1):
        quad(frame, p(a0, b0, e), p(a1, b0, e), p(a1, b1, e), p(a0, b1, e), (1, 1, 1), g)
    t = bar
    for i in range(cols + 1):
        a = min(max(w * i / cols, t / 2), w - t / 2); bar_(a - t / 2, 0, a + t / 2, h)
    for i in range(rows + 1):
        b = min(max(h * i / rows, t / 2), h - t / 2); bar_(0, b - t / 2, w, b + t / 2)


def wall(p0, p1, z0, floors, fh, mat, win=1.6, gap=1.6, sill=.95, head=2.55, col=(1, 1, 1), frame='frame', cols=2, rows=1,
         margin=1.0, base=None, band=None, g='static', skip=(), depth=.28):
    """One facade with a window grid. gap is the solid pier between windows."""
    a, b = np.array((*p0, 0.0)), np.array((*p1, 0.0))
    L = np.linalg.norm(b - a); u = (b - a) / L; n = np.array((u[1], -u[0], 0))
    count = int((L - 2 * margin + gap) // (win + gap)) if win else 0
    start = (L - (count * win + (count - 1) * gap)) / 2 if count > 0 else 0
    def rect(x0, x1, y0, y1, m=mat, c=col):
        if x1 - x0 > .01 and y1 - y0 > .01:
            quad(m, a + u * x0 + (0, 0, y0), a + u * x1 + (0, 0, y0), a + u * x1 + (0, 0, y1), a + u * x0 + (0, 0, y1), c, g)
    for f in range(floors):
        z = z0 + f * fh
        m = base if (base and f == 0) else mat
        if count <= 0 or f in skip: rect(0, L, z, z + fh, m); continue
        rect(0, L, z, z + sill, m); rect(0, L, z + head, z + fh, m)
        x = 0
        for i in range(count):
            wx = start + i * (win + gap)
            rect(x, wx, z + sill, z + head, m); x = wx + win
            window(a, u, n, wx, z + sill, win, head - sill, frame, cols, rows, depth, m, col, g)
        rect(x, L, z + sill, z + head, m)
        if band and f:
            q = a + u * L / 2 + n * .06; box(band, q[0], q[1], z - .12, L + .1, .14, .24, math.atan2(u[1], u[0]), g=g)
    return a, u, n, L


def curtain(p0, p1, z0, z1, step=1.5, row=1.9, frame='frame', g='static', bar=.09, dark=False):
    """Glass curtain wall with projecting mullions."""
    a, b = np.array((*p0, 0.0)), np.array((*p1, 0.0)); L = np.linalg.norm(b - a); u = (b - a) / L; n = np.array((u[1], -u[0], 0))
    nx, nz = max(1, round(L / step)), max(1, round((z1 - z0) / row))
    for i in range(nx):
        for j in range(nz):
            x0, x1, y0, y1 = L * i / nx, L * (i + 1) / nx, z0 + (z1 - z0) * j / nz, z0 + (z1 - z0) * (j + 1) / nz
            quad('glass', a + u * x0 + (0, 0, y0), a + u * x1 + (0, 0, y0), a + u * x1 + (0, 0, y1), a + u * x0 + (0, 0, y1), (lambda t: (t[0], t[1], t[1] * 1.06) if dark else t)(random.choice(GLASS[:4])), g)
    r = math.atan2(u[1], u[0])
    for i in range(nx + 1):
        q = a + u * L * i / nx + n * .06; box(frame, q[0], q[1], z0, bar, .16, z1 - z0, r, g=g)
    for j in range(nz + 1):
        q = a + u * L / 2 + n * .04; box(frame, q[0], q[1], z0 + (z1 - z0) * j / nz - bar / 2, L, .12, bar, r, g=g)


def building(pts, z, floors, fh, mat, roof='roofgravel', cap='frame', parapet=.9, units=4, g='static', styles=None, **style):
    """Extruded footprint with windows on every side, a parapet and roof plant."""
    pts = ccw(pts); top = z + floors * fh
    for i, (p, q) in enumerate(zip(pts, pts[1:] + pts[:1])):
        s = dict(style); s.update((styles or {}).get(i, {}))
        if math.dist(p, q) < 5: s['win'] = 0
        wall(p, q, z, floors, fh, mat, g=g, **s)
    poly = Polygon(pts); inner = poly.buffer(-.35, join_style=2)
    col = style.get('col', (1, 1, 1))
    for p, q in zip(pts, pts[1:] + pts[:1]): quad(mat, (*p, top), (*q, top), (*q, top + parapet), (*p, top + parapet), col, g)
    flat(cap, poly.buffer(.08, join_style=2).difference(inner), top + parapet + .06, skirt=.14, g=g)
    for r in ([inner] if inner.geom_type == 'Polygon' else inner.geoms):
        c = ccw(list(r.exterior.coords)[:-1])[::-1]
        for p, q in zip(c, c[1:] + c[:1]): quad(mat, (*p, top), (*q, top), (*q, top + parapet), (*p, top + parapet), col, g)
    flat(roof, inner, top + .02, g=g)
    e = pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]; ang = math.atan2(e[1], e[0])
    core = poly.buffer(-3.5)
    for _ in range(units * 6):
        if units <= 0 or core.is_empty: break
        x0, y0, x1, y1 = core.bounds; x, y = random.uniform(x0, x1), random.uniform(y0, y1)
        from shapely.geometry import Point
        if not core.contains(Point(x, y)): continue
        units -= 1; sx, sy, sz = random.uniform(2, 4.5), random.uniform(1.6, 2.6), random.uniform(1.1, 2)
        box('paint', x, y, top + .3, sx, sy, sz, ang, (.72, .74, .74), g)
        box('paint', x, y, top, sx * .8, sy * .8, .3, ang, (.3, .3, .32), g)
        rod('paint', (x, y, top + .3 + sz), (x, y, top + .42 + sz), min(sx, sy) * .36, 14, col=(.2, .2, .22), g=g)
    return top + parapet


def text(mat, s, origin, u, n, size, g='static', col=(1, 1, 1), align='CENTER', depth=.06, font=None):
    """Raised lettering on a wall."""
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.font = bpy.data.fonts.load(font, check_existing=True) if font else c.font; c.size = size; c.align_x = align; c.extrude = depth; c.resolution_u = 2
    o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o)
    me = o.to_mesh(); u, n, o3 = np.array(u, float), np.array(n, float), np.array(origin, float); up = np.cross(n, u)
    for p in me.polygons:
        face(mat, [o3 + u * me.vertices[i].co[0] + up * me.vertices[i].co[1] + n * me.vertices[i].co[2] for i in p.vertices], col, g)
    o.to_mesh_clear(); bpy.data.objects.remove(o)


def export(path, origins=None, smooth=35):
    """Write every group: one mesh per material, UVs in metres, tint in vertex colour."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats, parents, tris = {}, {}, 0
    for (g, m), faces in GROUPS.items():
        if m not in mats: mats[m] = bpy.data.materials.new(m)
        if g not in parents:
            parents[g] = e = bpy.data.objects.new(g, None); bpy.context.collection.objects.link(e)
            loc, turn = (origins or {}).get(g, ((0, 0, 0), 0)); e.location = loc; e.rotation_euler.z = turn
        v = np.round(np.concatenate([f[0] for f in faces]) * 1024) / 1024; n = [len(f[0]) for f in faces]; ends = np.cumsum(n); idx = []; k = 0
        for c in n: idx.append(tuple(range(k, k + c))); k += c
        me = bpy.data.meshes.new(f'{g}_{m}'); me.from_pydata(v.tolist(), [], idx); me.materials.append(mats[m])
        uv = np.empty((len(v), 2)); col = np.ones((len(v), 4), np.float32); k = 0
        for p, c in faces:
            nn = np.cross(p[1] - p[0], p[2] - p[0]); ln = np.linalg.norm(nn); nn = nn / ln if ln > 1e-9 else np.array((0, 0, 1.0))
            if abs(nn[2]) > .7: uv[k:k + len(p)] = p[:, :2]
            else:
                t = np.array((-nn[1], nn[0])); t /= np.linalg.norm(t); uv[k:k + len(p), 0] = p[:, :2] @ t; uv[k:k + len(p), 1] = p[:, 2]
            col[k:k + len(p), :3] = c; k += len(p)
        lay = me.uv_layers.new(name='UVMap'); lay.data.foreach_set('uv', (np.round(uv * 256) / 256).astype(np.float32).ravel())
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', (col * (.5, .5, .5, 1)).astype(np.float32).ravel())  # stored at half, doubled in the shader
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.002); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(smooth))
        o = bpy.data.objects.new(f'{g}_{m}', me); o.parent = parents[g]; bpy.context.collection.objects.link(o); tris += len(me.polygons)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True)
    print(path, 'triangles', tris)
    GROUPS.clear()
