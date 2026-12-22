import bpy,bmesh,math,random
from mathutils import Vector,Matrix
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
MATS={}
def mat(name,hexc,rough=.8,metal=0,emit=None,strength=1):
    if name not in MATS:
        m=bpy.data.materials.new(name); m.use_nodes=True
        b=m.node_tree.nodes['Principled BSDF']
        def lin(h): return [((int(h[i:i+2],16)/255)/12.92 if int(h[i:i+2],16)/255<=.04045 else (((int(h[i:i+2],16)/255)+.055)/1.055)**2.4) for i in (0,2,4)]+[1]
        b.inputs['Base Color'].default_value=lin(hexc); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
        if emit: b.inputs['Emission Color'].default_value=lin(emit); b.inputs['Emission Strength'].default_value=strength
        m.use_backface_culling=False
        MATS[name]=m
    return MATS[name]
M=dict(
 sand=mat('sand','d8b98a',.95),stone=mat('stone','8d8780',.9),road=mat('road','4a4650',.9),grass=mat('grass','5f7d4a',.95),
 wood=mat('wood','8a5a3c',.85),dwood=mat('dwood','4b3326',.9),white=mat('white','f1e8da',.6),trim=mat('trim','e8dcc4',.7),
 brick=mat('brick','a4503a',.9),brick2=mat('brick2','c07a4e',.9),cream=mat('cream','dcc69a',.85),sage=mat('sage','8ea58c',.8),
 pink=mat('pink','e58f86',.8),aqua=mat('aqua','63b5b0',.8),yellow=mat('yellow','edbc55',.8),blue=mat('blue','5a7fb5',.8),
 roof=mat('roof','5d3f45',.85),maroon=mat('maroon','6e1f2c',.8),metal=mat('metal','c9ccd2',.35,.8),dmetal=mat('dmetal','333844',.5,.7),
 red=mat('red','c73f35',.5),navy=mat('navy','1c2a4a',.5),hull=mat('hull','232733',.55),sail=mat('sail','efe3c8',.9),
 leaf=mat('leaf','3f6b3a',.8),trunk=mat('trunk','8c6a48',.95),glass=mat('glass','27384f',.15,.6),
 lit=mat('lit','ffd58a',.5,0,'ffb65c',2.1),bulb=mat('bulb','fff1c4',.5,0,'ffcf7a',7),rbulb=mat('rbulb','ff8a7a',.5,0,'ff5a4a',5),tbulb=mat('tbulb','9ffff0',.5,0,'3fe8d8',5))

def add(name,bm,m,parent=None):
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(m)
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o)
    if parent: o.parent=parent
    return o
def box(x,y,z,sx,sy,sz,m,rz=0,p=None,bev=0):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
    bmesh.ops.scale(bm,vec=(sx,sy,sz),verts=bm.verts)
    if bev: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=1,affect='EDGES')
    bmesh.ops.transform(bm,matrix=Matrix.Translation((x,y,z))@Matrix.Rotation(rz,4,'Z'),verts=bm.verts)
    return add('b',bm,m,p)
def rod(a,b,r,m,seg=6,p=None,r2=None):
    a,b=Vector(a),Vector(b); d=b-a; bm=bmesh.new()
    bmesh.ops.create_cone(bm,cap_ends=True,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=d.length)
    bmesh.ops.transform(bm,matrix=Matrix.Translation((a+b)/2)@d.to_track_quat('Z','Y').to_matrix().to_4x4(),verts=bm.verts)
    return add('r',bm,m,p)
def ball(x,y,z,r,m,p=None,sub=1):
    bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=r)
    bmesh.ops.translate(bm,vec=(x,y,z),verts=bm.verts); return add('s',bm,m,p)
def mesh(verts,faces,m,p=None):
    bm=bmesh.new(); vs=[bm.verts.new(v) for v in verts]
    for f in faces: bm.faces.new([vs[i] for i in f])
    return add('m',bm,m,p)
def gable(x,y,z,w,d,h,m,p=None):
    a,b=w/2,d/2
    mesh([(x-a,y-b,z),(x+a,y-b,z),(x+a,y+b,z),(x-a,y+b,z),(x-a,y,z+h),(x+a,y,z+h)],
         [(0,1,5,4),(2,3,4,5),(1,2,5),(3,0,4),(0,3,2,1)],m,p)

def empty(n,loc):
    e=bpy.data.objects.new(n,None); e.location=loc; bpy.context.collection.objects.link(e); return e
M.update(dict(
 stucco=mat('stucco','e6d6b8',.85),stucco2=mat('stucco2','d4bf99',.85),aggie=mat('aggie','6b1a2a',.7),
 marsh=mat('marsh','6f7a44',.95),reed=mat('reed','a39a5a',.95),conc=mat('conc','b9b2a6',.9),
 field=mat('field','4f7a3c',.95),track=mat('track','a8452f',.9),oak=mat('oak','35522e',.85),
 shiphull=mat('shiphull','1f2c44',.5),boot=mat('boot','8e2a24',.6),ywork=mat('ywork','e2a23a',.6),
 clock=mat('clock','fff4d6',.4,0,'ffe7b0',4),water2=mat('water2','27485a',.3)))
Z=1.6
def land(x0,x1,y0,y1,m=M['grass'],top=Z):
    box((x0+x1)/2,(y0+y1)/2,top-2.2,x1-x0,y1-y0,4.4,m)
# Pelican Island campus land with the small boat basin cut out
land(-110,-52,10,112); land(-38,110,10,112); land(-52,-38,34,112)
for x0,x1 in ((-110,-52),(-38,110)): box((x0+x1)/2,10.2,.9,x1-x0,.6,2.6,M['conc'])
box(-52.2,22,.9,.6,24,2.6,M['conc']); box(-37.8,22,.9,.6,24,2.6,M['conc']); box(-45,33.8,.9,14,.6,2.6,M['conc'])
# wetlands around the campus
land(110,190,-10,140,M['marsh'],.9); land(-190,-110,-10,140,M['marsh'],.9); land(-110,110,112,170,M['marsh'],.9)
for i in range(420):
    x=random.uniform(-185,185); y=random.uniform(-6,165)
    if -108<x<108 and y<110: continue
    h=random.uniform(.6,1.4); r=random.uniform(.6,1.6)
    mesh([(x-r,y,.9),(x+r,y,.9),(x,y+r*.3,.9+h)],[(0,1,2)],M['reed']); mesh([(x,y-r,.9),(x,y+r,.9),(x+r*.3,y,.9+h)],[(0,1,2)],M['reed'])
for i in range(26):
    x=random.choice([random.uniform(-180,-115),random.uniform(115,180)]); y=random.uniform(0,130)
    box(x,y,.93,random.uniform(8,20),random.uniform(3,7),.06,M['water2'],rz=random.random()*3)
# Seawolf Parkway through campus
box(-72,36,Z+.08,9,52,.14,M['road']); box(9,62,Z+.08,162,9,.14,M['road'])
for i in range(16): box(-72,12+i*3.2,Z+.17,.2,1.5,.02,M['trim'])
for i in range(40): box(-70+i*4,62,Z+.17,1.6,.2,.02,M['trim'])
# Pelican Island bridge with movable span
def deckz(y):
    if y>-20: return Z+.2+(10-y)/30*10
    if y>-95: return 12.2
    return 12.2-(-95-y)/55*10.4
ys=list(range(10,-151,-5))
for a,b in zip(ys,ys[1:]):
    if -60<=b<-44 or -60<a<=-44: continue
    za,zb=deckz(a),deckz(b)
    mesh([(-77,a,za),(-67,a,za),(-67,b,zb),(-77,b,zb)],[(0,1,2,3)],M['road']); mesh([(-77,a,za-1),(-67,a,za-1),(-67,b,zb-1),(-77,b,zb-1)],[(3,2,1,0)],M['conc'])
    for s in (-77,-67): mesh([(s,a,za-1),(s,b,zb-1),(s,b,zb),(s,a,za)],[(0,1,2,3)],M['conc'])
    for s in (-76.8,-67.2): rod((s,a,za+.1),(s,b,zb+.1),.12,M['white'],4)
    if a%10==0:
        for s in (-75,-69): rod((s,a,-3),(s,a,za-1),.55,M['conc'],8)
        ball(-77,a,za+2.3,.3,M['bulb']); rod((-77,a,za),(-77,a,za+2.1),.07,M['dmetal'])
for y in (-62,-42):
    box(-72,y,6,12,4,14.4,M['conc'])
box(-80,-62,15.5,4,4,4,M['white'])
gable(-80,-62,17.5,4.6,4.6,1.6,M['aggie'])
for s in (-1,1): box(-80+s*2.04,-62,15.8,.06,2.6,1.4,M['lit'])
leaf=empty('leaf',(-72,-60,12.2))
box(0,9,-.5,10.4,18,1,M['conc'],p=leaf); box(0,9,.04,10,18,.14,M['road'],p=leaf)
for s in (-5,5):
    for k in range(9): rod((s,k*2,0),(s,k*2+2,1.6),.1,M['red'],4,p=leaf); rod((s,k*2,1.6),(s,k*2+2,0),.1,M['red'],4,p=leaf)
    rod((s,0,1.6),(s,18,1.6),.14,M['red'],5,p=leaf)
ball(-5,18,1.9,.3,M['rbulb'],p=leaf); ball(5,18,1.9,.3,M['rbulb'],p=leaf)

# campus buildings
def hallb(x,y,w,d,floors,wall,rz=0,roof=None,glass_band=False):
    fh=3.2; h=floors*fh
    box(x,y,Z+h/2,w,d,h,wall)
    box(x,y,Z+h+.3,w+.8,d+.8,.5,M['aggie'] if roof is None else roof)
    for side in (-1,1):
        n=max(2,int(w//2.4))
        for f in range(floors):
            for i in range(n):
                wx=x-w/2+(i+.5)*w/n
                if glass_band: box(wx,y+side*(d/2+.03),Z+f*fh+1.7,w/n*.86,.08,2.3,M['lit'] if random.random()<.55 else M['glass'])
                else: box(wx,y+side*(d/2+.03),Z+f*fh+1.8,1.1,.08,1.7,M['lit'] if random.random()<.5 else M['glass'])
        m=max(2,int(d//2.4))
        for f in range(floors):
            for i in range(m):
                wy=y-d/2+(i+.5)*d/m
                box(x+side*(w/2+.03),wy,Z+f*fh+1.8,.08,1.1,1.7,M['lit'] if random.random()<.45 else M['glass'])
    for f in range(1,floors): box(x,y,Z+f*fh,w+.25,d+.25,.18,M['trim'])
# Ocean and Coastal Studies Building beside the small boat basin
hallb(-20,30,26,14,4,M['stucco'],glass_band=True)
box(-20,22.9,Z+6.4,8,.3,12.8,M['glass']); box(-20,22.6,Z+13.4,9,1.2,.5,M['aggie'])
for i in range(8): box(-29+i*2.6,30,Z+13.15,2.2,10,.08,M['navy'])
hallb(-28,48,12,18,3,M['stucco2'])
hallb(8,22,22,10,3,M['stucco'])
hallb(34,30,16,14,2,M['stucco2']); box(34,22.9,Z+3.2,7,.3,6.4,M['lit'])
hallb(26,48,14,22,3,M['stucco'])
# Mitchell statue in front of the academic complex
box(17,48,Z+.5,1.8,1.8,1,M['conc']); rod((17,48,Z+1),(17,48,Z+2.6),.32,M['dmetal'],8); ball(17,48,Z+2.9,.3,M['dmetal'])
# quad and the Bracewell Clock Tower
box(0,45,Z+.1,30,22,.12,M['conc'])
for gx,gy in ((-8,40),(8,40),(-8,50),(8,50)): box(gx,gy,Z+.18,10,7,.1,M['field'])
cx,cy=0,45
box(cx,cy,Z+.6,6,6,1.2,M['conc'])
box(cx,cy,Z+9,4.2,4.2,16,M['brick']); 
for c in ((-1,-1),(1,-1),(1,1),(-1,1)): box(cx+c[0]*2.05,cy+c[1]*2.05,Z+9,.7,.7,16.2,M['stucco'])
box(cx,cy,Z+17.6,5,5,1.2,M['stucco'])
box(cx,cy,Z+20,4.6,4.6,3.6,M['brick'])
for side,(dx,dy) in enumerate(((0,-1),(1,0),(0,1),(-1,0))):
    px,py=cx+dx*2.34,cy+dy*2.34
    bm=bmesh.new(); bmesh.ops.create_circle(bm,cap_ends=True,segments=24,radius=1.35)
    bmesh.ops.transform(bm,matrix=Matrix.Translation((px,py,Z+20))@Vector((dx,dy,0)).to_track_quat('Z','Y').to_matrix().to_4x4(),verts=bm.verts); add('c',bm,M['clock'])
    rod((px+dx*.05,py+dy*.05,Z+20),(px+dx*.05,py+dy*.05,Z+20.9),.06,M['dmetal'],4)
    rod((px+dx*.05,py+dy*.05,Z+20),(px+dx*.05+dy*.6,py+dy*.05-dx*.6,Z+19.8),.06,M['dmetal'],4)
box(cx,cy,Z+22.1,5.2,5.2,.6,M['stucco'])
mesh([(cx-2.7,cy-2.7,Z+22.4),(cx+2.7,cy-2.7,Z+22.4),(cx+2.7,cy+2.7,Z+22.4),(cx-2.7,cy+2.7,Z+22.4),(cx,cy,Z+27.5)],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],M['aggie'])
ball(cx,cy,Z+27.8,.35,M['bulb'])
# residence halls and recreation
for i,(x,y) in enumerate(((-30,84),(-6,88),(18,84))):
    hallb(x,y,18,10,5,M['brick2' if i%2 else 'brick'])
hallb(42,90,22,12,2,M['stucco'])
box(62,84,Z+5,26,20,10,M['stucco']); 
bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=24,radius1=10.5,radius2=10.5,depth=26)
bmesh.ops.scale(bm,vec=(1,1,1),verts=bm.verts); bmesh.ops.transform(bm,matrix=Matrix.Translation((62,84,Z+10))@Matrix.Rotation(math.pi/2,4,'Y')@Matrix.Scale(.35,4,(1,0,0)),verts=bm.verts); add('dome',bm,M['aggie'])
for i in range(9): box(51+i*2.6,73.9,Z+3,1.8,.1,3,M['lit'])
box(66,38,Z+.12,40,24,.12,M['track']); box(66,38,Z+.16,32,16,.12,M['field'])
for k in range(5): box(66,30.5+k*3.75,Z+.24,32,.12,.02,M['white'])
for x in (47,85):
    for y in (27,49): rod((x,y,Z),(x,y,Z+12),.15,M['dmetal'],5); box(x,y,Z+12.3,1.6,.4,.7,M['bulb'])
for i in range(40):
    px=random.uniform(44,90); py=random.choice([16,19.5,56,58]) if random.random()<.6 else random.uniform(14,20)
    col=M[random.choice(['red','white','navy','yellow','aqua','dmetal'])]
    box(px,py,Z+.55,2.6,1.3,.65,col,bev=.2); box(px-.2,py,Z+1.1,1.4,1.2,.55,M['glass'],bev=.2)
# trees and lamps
def palm(x,y,h,z0=1.5):
    lean=Vector((random.uniform(-1,1),random.uniform(-.8,.8),0)); prev=Vector((x,y,z0))
    for i in range(1,8):
        t=i/7; cur=Vector((x,y,z0))+lean*(t*t*1.4)+Vector((0,0,h*t))
        rod(prev,cur,.26-.02*i,M['trunk'],7,r2=.24-.02*i); prev=cur
    for k in range(10):
        a=k*math.tau/10+random.random(); L=random.uniform(2.6,3.6)
        dirv=Vector((math.cos(a),math.sin(a),0)); side=Vector((-dirv.y,dirv.x,0))
        V=[];n=9
        for i in range(n):
            t=i/(n-1); c=prev+dirv*(L*t)+Vector((0,0,1.5*math.sin(t*2.2)-1.5*t*t))
            wd=.55*math.sin(math.pi*min(t*.9+.08,1))*(1 if i%2 else .55)
            V+=[c+side*wd-Vector((0,0,.18)),c,c-side*wd-Vector((0,0,.18))]
        F=[]
        for i in range(n-1):
            b=i*3; F+=[(b,b+3,b+4,b+1),(b+1,b+4,b+5,b+2)]
        mesh(V,F,M['leaf'])
    for k in range(3): ball(prev.x+random.uniform(-.25,.25),prev.y+random.uniform(-.25,.25),prev.z-.2,.2,M['dwood'])
for y in range(16,60,7): palm(-78+random.uniform(-.5,.5),y,random.uniform(6,8),Z); palm(-66+random.uniform(-.5,.5),y,random.uniform(6,8),Z)
for x in range(-60,90,9): palm(x,57,random.uniform(6,8),Z); palm(x+4,67,random.uniform(6,8),Z)
for x,y in ((-14,36),(14,36),(-14,54),(14,54),(-8,14),(20,14),(-34,14),(48,98),(-44,72),(30,72),(-20,72)): palm(x,y,random.uniform(6,8.5),Z)
for i in range(26):
    x=random.uniform(-104,104); y=random.uniform(96,110)
    ball(x,y,Z+3.2,random.uniform(2.2,3.4),M['oak']); rod((x,y,Z),(x,y,Z+2.4),.3,M['trunk'])
for x in range(-60,90,12):
    rod((x,58,Z),(x,58,Z+5.5),.09,M['dmetal']); ball(x,58,Z+5.7,.3,M['bulb'])
for y in range(14,60,10):
    rod((-77.5,y,Z),(-77.5,y,Z+5.5),.09,M['dmetal']); ball(-77.5,y,Z+5.7,.3,M['bulb'])
for x in range(-104,108,8):
    rod((x,11,Z),(x,11,Z+3.2),.08,M['dmetal']); ball(x,11,Z+3.35,.24,M['bulb'])

# training ship TS Lone Star State at the Texas Clipper Pier
def nsmv(cx,cy):
    g=empty('ship',(cx,cy,0))
    n=30; V=[]; F=[]; L=74
    for i in range(n+1):
        t=i/n; X=-L/2+L*t
        bow=max(0,(t-.78)/.22); stern=max(0,(.06-t)/.06)
        w=6.2*(1-bow**1.6)*(1-.25*stern); top=6+1.6*bow**2
        V+=[(X,-w,top),(X,-w*.96,1.2),(X,-w*.75,-1.6),(X,0,-2.2),(X,w*.75,-1.6),(X,w*.96,1.2),(X,w,top)]
    for i in range(n):
        b=i*7
        for k in range(6): F.append((b+k,b+7+k,b+8+k,b+1+k))
    F+=[tuple(range(7)),tuple(n*7+k for k in range(6,-1,-1))]
    mesh(V,F,M['shiphull'],g)
    mesh([v for i in range(n+1) for v in (V[i*7],V[i*7+6])],[(i*2,i*2+1,i*2+3,i*2+2) for i in range(n)],M['conc'],g)
    for i in range(n):
        for k in (1,5):
            a=Vector(V[i*7+k]); b=Vector(V[(i+1)*7+k])
            rod(a-Vector((0,0,.6)),b-Vector((0,0,.6)),.5,M['boot'],4,p=g)
        for k in (0,6):
            a=Vector(V[i*7+k]); b=Vector(V[(i+1)*7+k]); rod(a+Vector((0,0,.5)),b+Vector((0,0,.5)),.08,M['white'],4,p=g)
    # superstructure toward the bow
    for d,(x0,x1,w) in enumerate([(8,27,11.2),(8.5,27,11.2),(9,27,11.2),(10,27,11.2),(12,26.5,10.4),(14,26,9.6)]):
        z=6+d*2.6
        box((x0+x1)/2,0,z+1.3,x1-x0,w,2.6,M['white'],p=g)
        for s in (-1,1):
            for i in range(int((x1-x0)//1.3)):
                box(x0+.65+i*1.3,s*(w/2+.03),z+1.4,.8,.08,1.1,M['lit'] if random.random()<.7 else M['glass'],p=g)
    box(20,0,22.2,13,15,.4,M['white'],p=g)
    box(26.1,0,20.9,.08,9,1.6,M['glass'],p=g)
    for s in (-1,1): box(19.5,s*7.6,21.4,4,.4,1.6,M['white'],p=g)
    rod((17,0,22.4),(17,0,29),.16,M['white'],6,p=g); box(17,0,27,.4,3.4,.2,M['white'],p=g); box(17,0,28.2,.3,2.2,.3,M['dmetal'],p=g)
    ball(17,0,29.3,.25,M['rbulb'],p=g)
    box(9.5,0,24,3.4,4,5,M['white'],p=g); box(9.5,0,26.7,3.6,4.2,.6,M['aggie'],p=g)
    # crane and cargo deck
    rod((-4,0,6),(-4,0,16),.7,M['ywork'],10,p=g); rod((-4,0,15),(-22,-3,21),.4,M['ywork'],6,p=g)
    rod((-22,-3,21),(-22,-3,12),.04,M['dmetal'],3,p=g); box(-4,0,16.6,2.4,2.4,1.6,M['ywork'],p=g)
    for i in range(3):
        for j in (-1,1): box(-14-i*4.6,j*2.6,7.2,3.8,2.2,2.4,M[['red','blue','white'][i]],p=g)
    bm=bmesh.new(); bmesh.ops.create_circle(bm,cap_ends=True,segments=28,radius=4.2)
    bmesh.ops.translate(bm,vec=(-31,0,6.08),verts=bm.verts); add('pad',bm,M['dmetal'],g)
    bm=bmesh.new(); bmesh.ops.create_circle(bm,cap_ends=False,segments=28,radius=3.6)
    bmesh.ops.translate(bm,vec=(-31,0,6.12),verts=bm.verts)
    for e in list(bm.edges): pass
    add('ring',bm,M['white'],g)
    for k in (-1,1): box(-31+k*1.1,0,6.14,.4,3,.04,M['white'],p=g)
    box(-31,0,6.14,2.6,.4,.04,M['white'],p=g)
    for x in range(-34,10,4): ball(x,0,7.6,.2,M['bulb'],p=g)
nsmv(52,1.6)
# quay, bollards, gangway
box(38,11.6,Z+.05,80,3,.1,M['conc'])
for x in range(2,76,6): rod((x,10.9,Z),(x,10.9,Z+.7),.25,M['dmetal'],8); ball(x,10.9,Z+.75,.3,M['dmetal'])
for x in range(4,74,9): box(x,10.05,.8,1.6,.6,1.6,M['dmetal'])
rod((46,11.5,Z+.2),(44,8.2,7),.6,M['metal'],4)
for x in (10,60):
    rod((x,13,Z),(x,13,Z+16),.5,M['ywork'],6); rod((x,13,Z+16),(x,4,Z+18),.35,M['ywork'],5); rod((x,4,Z+18),(x,4,Z+13),.03,M['dmetal'],3); ball(x,13,Z+16.6,.35,M['rbulb'])
# research boats in the small boat basin
def rboat(n,x,y,c,rz,L=1.0):
    g=empty(n,(x,y,0)); g.rotation_euler.z=rz
    mesh([(-3*L,-1.2,1),(1.6*L,-1.2,1),(3.4*L,0,1.2),(1.6*L,1.2,1),(-3*L,1.2,1),(-2.6*L,-.8,0),(1.3*L,-.8,0),(2.6*L,0,0),(1.3*L,.8,0),(-2.6*L,.8,0)],
         [(0,1,6,5),(1,2,7,6),(2,3,8,7),(3,4,9,8),(4,0,5,9),(0,4,3,2,1),(5,6,7,8,9)],M[c],g)
    box(.4*L,0,1.8,2.2*L,1.8,1.4,M['white'],p=g,bev=.15); box(1.5*L,0,2.0,.08,1.6,.7,M['glass'],p=g)
    rod((0,0,2.5),(0,0,4.6),.06,M['metal'],4,p=g); box(0,0,4.0,.1,1.2,.1,M['metal'],p=g); ball(0,0,4.7,.13,M['bulb'],p=g)
    rod((-2.6*L,0,1),(-3.4*L,0,3.4),.08,M['ywork'],4,p=g)
for i,(x,y,c,r) in enumerate(((-48.5,18,'white',math.pi/2),(-41.5,24,'aggie',math.pi/2),(-48.5,28,'navy',math.pi/2),(-41.5,14,'white',math.pi/2))):
    rboat('boat%d'%i,x,y,c,r)
for y in range(14,33,5): box(-45,y,.9,.5,4,.25,M['wood'])
rboat('boat4',-20,-14,'white',.1,1.6)
rboat('boat5',72,-30,'aggie',2.9,1.2)
# tugboat in the channel
g=empty('tug',(0,-42,0))
mesh([(-5,-2.2,1.6),(3,-2.2,1.6),(6,0,1.9),(3,2.2,1.6),(-5,2.2,1.6),(-4.5,-1.6,-.4),(2.6,-1.6,-.4),(5,0,-.4),(2.6,1.6,-.4),(-4.5,1.6,-.4)],
     [(0,1,6,5),(1,2,7,6),(2,3,8,7),(3,4,9,8),(4,0,5,9),(0,4,3,2,1),(5,6,7,8,9)],M['red'],g)
for k,(sx,sz) in enumerate(((4.6,1.6),(3.2,1.4),(2.2,1.2))):
    box(1-k*.3,0,2.4+k*1.5,sx,3.2-k*.6,sz,M['white'],p=g,bev=.1)
    box(1-k*.3+sx/2+.03,0,2.5+k*1.5,.06,2.4-k*.6,.6,M['lit'],p=g)
rod((-1,0,3),(-1,0,7),.4,M['dmetal'],8,p=g); box(0,-2.35,1.5,8,.5,.5,M['dmetal'],p=g); box(0,2.35,1.5,8,.5,.5,M['dmetal'],p=g)
ball(1,0,7.2,.2,M['bulb'],p=g)
# channel markers
for i,(x,y) in enumerate(((-30,-26),(10,-60),(50,-26),(-110,-60),(95,-60))):
    g=empty('buoy%d'%i,(x,y,0))
    rod((0,0,-.3),(0,0,1.3),.8,M['red' if i%2 else 'field'],10,p=g,r2=.45); rod((0,0,1.3),(0,0,2.3),.09,M['dmetal'],p=g); ball(0,0,2.45,.28,M['tbulb' if i%2 else 'rbulb'],p=g)

# Galveston across the channel
land(-260,260,-240,-150,M['sand'])
box(0,-150.2,.9,520,.6,2.6,M['conc'])
x=-250
while x<250:
    w=random.uniform(6,16); h=random.choice([6,8,10,12,16,22,30]) if abs(x+60)<70 else random.choice([5,7,9,12])
    yy=random.uniform(-175,-160); box(x+w/2,yy,Z+h/2,w-1,8,h,M[random.choice(['cream','brick','white','stucco2','brick2','sage'])])
    for f in range(int(h//3)):
        for i in range(int(w//2.2)):
            if random.random()<.45: box(x+1.2+i*2.2,yy+4.04,Z+f*3+1.8,.9,.08,1.3,M['lit'])
    x+=w
for i in range(5):
    x=-30+i*22; rod((x,-153,Z),(x,-153,Z+22),.7,M['red'],6); rod((x,-140,Z+22),(x,-162,Z+22),.6,M['red'],5)
# cruise ship at the Port of Galveston
def cruise(cx,cy):
    box(cx,cy,3,110,14,7,M['white'],bev=1.2); box(cx,cy,.4,110.4,14.4,1.6,M['navy'],bev=.4)
    for d in range(7):
        w=104-d*6; box(cx-2+d,cy,7+d*2.4+1.2,w,12.4-d*.4,2.4,M['white'])
        for s in (-1,1):
            for i in range(int(w//1.6)):
                if random.random()<.8: box(cx-2+d-w/2+.8+i*1.6,cy+s*(6.2-d*.2+.03),7+d*2.4+1.3,.9,.06,.9,M['lit'])
    rod((cx-30,cy,23),(cx-30,cy,30),2.2,M['blue'],12); rod((cx-30,cy,29),(cx-30,cy,30.5),2.25,M['white'],12)
    for i in range(36): ball(cx-54+i*3.1,cy-7.2,9,.2,M['bulb'])
cruise(70,-138)
# Pelican Island industry to the east
for i in range(5):
    x=128+(i%3)*14; y=-2+(i//3)*16; rod((x,y,.9),(x,y,9),5.5,M['white'],20); ball(x,y,9,.25,M['rbulb'])
for x in (160,176):
    rod((x,0,.9),(x,0,30),.8,M['red'],6); rod((x,6,30),(x,-24,30),.6,M['red'],5); ball(x,0,30.8,.45,M['rbulb'])
# merge static meshes by material, and animated meshes per parent
groups={}
for o in list(bpy.data.objects):
    if o.type=='MESH': groups.setdefault((o.parent.name if o.parent else '', o.data.materials[0].name),[]).append(o)
for (p,m),objs in groups.items():
    bm=bmesh.new()
    for o in objs:
        t=bmesh.new(); t.from_mesh(o.data)
        tmp=bpy.data.meshes.new('t'); t.transform(o.matrix_basis); t.to_mesh(tmp); t.free(); bm.from_mesh(tmp); bpy.data.meshes.remove(tmp)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    me=bpy.data.meshes.new(p+m); bm.to_mesh(me); bm.free(); me.materials.append(MATS[m])
    n=bpy.data.objects.new((p or 'static')+'_'+m,me); bpy.context.collection.objects.link(n)
    if p: n.parent=bpy.data.objects[p]
    for o in objs: bpy.data.objects.remove(o)
print(len(bpy.data.objects),sum(len(o.data.polygons) for o in bpy.data.objects if o.type=='MESH'))
bpy.ops.export_scene.gltf(filepath='public/world.glb',export_format='GLB',export_yup=True,export_apply=True)
