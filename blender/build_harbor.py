import bpy,bmesh,math
from mathutils import Matrix,Vector

old=bpy.data.scenes.get('HarborHack')
if old:
    for o in list(old.collection.all_objects):
        bpy.data.objects.remove(o,do_unlink=True)
    sc=old
else:
    sc=bpy.data.scenes.new('HarborHack')

mats={}
def mat(name,hexc,emit=0):
    m=mats.get(name) or bpy.data.materials.get('HH_'+name) or bpy.data.materials.new('HH_'+name)
    rgb=[int(hexc[i:i+2],16)/255 for i in (1,3,5)]
    lin=[c/12.92 if c<=0.04045 else ((c+0.055)/1.055)**2.4 for c in rgb]
    m.use_nodes=True
    b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*lin,1)
    b.inputs['Roughness'].default_value=0.8
    if emit:
        b.inputs['Emission Color'].default_value=(*lin,1)
        b.inputs['Emission Strength'].default_value=emit
    m.diffuse_color=(*lin,1)
    mats[name]=m
    return m

class Model:
    def __init__(self):
        self.bm=bmesh.new()
        self.slots=[]

    def put(self,m,fn):
        if m not in self.slots:
            self.slots.append(m)
        before=set(self.bm.faces)
        fn()
        for f in set(self.bm.faces)-before:
            f.material_index=self.slots.index(m)

    def box(self,m,size,at,rz=0):
        mx=Matrix.Translation(at)@Matrix.Rotation(rz,4,'Z')@Matrix.Diagonal((*size,1))
        self.put(m,lambda:bmesh.ops.create_cube(self.bm,size=1,matrix=mx))

    def cone(self,m,r1,r2,h,at,seg=14,rz=0):
        mx=Matrix.Translation(at)@Matrix.Rotation(rz,4,'Z')
        self.put(m,lambda:bmesh.ops.create_cone(self.bm,cap_ends=True,segments=seg,radius1=r1,radius2=r2,depth=h,matrix=mx))

    def ball(self,m,r,at,sub=2,scale=(1,1,1)):
        mx=Matrix.Translation(at)@Matrix.Diagonal((*scale,1))
        self.put(m,lambda:bmesh.ops.create_icosphere(self.bm,subdivisions=sub,radius=r,matrix=mx))

    def hull(self,m,outline,z0,z1,width):
        def make():
            low=[self.bm.verts.new((x*0.85,y*width*0.6,z0)) for x,y in outline]
            top=[self.bm.verts.new((x,y*width,z1)) for x,y in outline]
            n=len(outline)
            self.bm.faces.new(list(reversed(low)))
            self.bm.faces.new(top)
            for i in range(n):
                self.bm.faces.new((low[i],low[(i+1)%n],top[(i+1)%n],top[i]))
        self.put(m,make)

    def done(self,name,at=(0,0,0),scale=1,rz=0):
        me=bpy.data.meshes.new(name)
        bmesh.ops.recalc_face_normals(self.bm,faces=self.bm.faces)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.slots:
            me.materials.append(m)
        o=bpy.data.objects.new(name,me)
        o.location=at
        o.scale=(scale,)*3
        o.rotation_euler.z=rz
        sc.collection.objects.link(o)
        return o

navy=mat('navy','#0B2545')
white=mat('white','#FFF6E8')
coral=mat('coral','#FF6B4A')
yellow=mat('yellow','#FFD23F')
teal=mat('teal','#13A89E')
pink=mat('pink','#FF8FA3')
wood=mat('wood','#B7834F')
dark=mat('darkwood','#6D4A2F')
rock=mat('rock','#7D8494')
glass=mat('glass','#FFF3A8',1.5)
green=mat('green','#3E9B5F')

m=Model()
for r,x,y,z in [(3.4,0,0,-0.9),(2.2,2.6,0.8,-0.6),(1.8,-2.7,-0.7,-0.4),(1.5,0.8,-2.7,-0.5),(1.3,-1.4,2.6,-0.4)]:
    m.ball(rock,r,(x,y,z),1,(1,1,0.7))
for i in range(5):
    m.cone(coral if i%2 else white,1.55-0.14*i,1.55-0.14*(i+1),1.7,(0,0,2.2+i*1.7))
for z in (3.3,6.7):
    m.box(navy,(0.45,0.2,0.7),(0,-1.34 if z<5 else -1.06,z))
m.box(dark,(0.9,0.25,1.5),(0,-1.5,1.9))
m.cone(navy,1.35,1.35,0.22,(0,0,9.95))
for k in range(12):
    a=k*math.tau/12
    m.box(navy,(0.08,0.08,0.6),(1.22*math.cos(a),1.22*math.sin(a),10.35))
m.cone(glass,0.68,0.68,1.1,(0,0,10.6),8)
m.cone(coral,1.05,0.05,1.1,(0,0,11.7))
m.ball(yellow,0.18,(0,0,12.35))
m.done('lighthouse',(-11,8,0))

m=Model()
for i in range(16):
    m.box(wood if i%3 else dark,(3.2,0.72,0.18),(0,i*0.82-6,1.05))
for i in range(6):
    for x in (-1.45,1.45):
        m.cone(dark,0.2,0.2,3,(x,i*2.45-5.9,0.1),8)
        m.cone(white,0.24,0.24,0.14,(x,i*2.45-5.9,1.65),8)
for x,y in ((-0.8,4.6),(-0.1,5.2),(0.9,4.9)):
    m.box(wood,(0.6,0.6,0.6),(x,y,1.45),x)
m.done('pier',(9,6,0))

def house(name,wall,at,s):
    m=Model()
    for x in (-1.3,1.3):
        for y in (-1,1):
            m.cone(dark,0.16,0.16,3,(x,y,1),8)
    m.box(wood,(3.8,3.4,0.2),(0,-0.2,2.4))
    m.box(wall,(3.2,2.5,2),(0,0,3.5))
    m.cone(navy,2.7,0.05,1.5,(0,0,5.25),4,math.pi/4)
    m.box(white,(0.7,0.12,1.2),(-0.7,-1.3,3.1))
    for x,z in ((0.7,3.7),):
        m.box(white,(0.9,0.1,0.8),(x,-1.29,z))
        m.box(navy,(0.7,0.14,0.6),(x,-1.29,z))
    for x in (-1.75,-0.9,0,0.9,1.75):
        m.box(white,(0.1,0.1,0.7),(x,-1.8,2.85))
    m.box(white,(3.7,0.1,0.1),(0,-1.8,3.2))
    for i in range(6):
        m.box(wood,(0.9,0.35,0.14),(-0.7,-2.1-i*0.3,2.3-i*0.38))
    m.done(name,at,s)

house('house_a',yellow,(12,16,0),1)
house('house_b',teal,(17,18,0),0.95)
house('house_c',pink,(22,20,0),1.05)

outline=[(-2.3,-0.8),(1.6,-0.8),(3.1,0),(1.6,0.8),(-2.3,0.8)]
def boat(name,paint,at,s):
    m=Model()
    m.hull(paint,outline,-0.35,0.75,1)
    m.hull(white,[(x*1.02,y*1.04) for x,y in outline],0.75,0.92,1)
    m.box(white,(1.5,1,0.9),(-0.8,0,1.35))
    m.box(navy,(0.1,0.7,0.35),(-0.03,0,1.5))
    m.box(coral,(1.7,1.15,0.14),(-0.8,0,1.87))
    m.cone(navy,0.07,0.07,2.8,(0.7,0,2.2),8)
    m.box(yellow,(1,0.05,0.62),(1.22,0,3.25))
    for x in (-1.4,0.2):
        m.cone(coral,0.28,0.28,0.16,(x,-0.86,0.6),10)
    m.done(name,at,s)

boat('boat_a',coral,(2,22,0),1.2)
boat('boat_b',navy,(-7,-6,0),0.7)
boat('boat_c',teal,(24,2,0),0.8)

for i,(x,z) in enumerate([(-5,1),(-1,-4),(3,0),(-3,-11),(5,-9)]):
    m=Model()
    body=mat(f'buoy{i}','#FF6B4A')
    m.cone(navy,0.82,0.82,0.3,(0,0,0.05))
    m.cone(body,0.7,0.45,1.1,(0,0,0.65))
    m.cone(white,0.58,0.54,0.24,(0,0,0.7))
    for k in range(4):
        a=k*math.tau/4
        m.box(navy,(0.07,0.07,0.9),(0.25*math.cos(a),0.25*math.sin(a),1.6))
    m.cone(body,0.36,0.36,0.1,(0,0,2.05))
    m.ball(mat(f'lamp{i}','#FFF6E8'),0.24,(0,0,2.3))
    m.done(f'buoy_{i}',(x,-z,0))

m=Model()
m.ball(mat('sand','#F4E3C1'),5,(0,0,-1.6),2,(1.3,1,0.45))
for px,py,h in ((-1.5,0.5,4.2),(2,-0.8,3.2)):
    m.cone(dark,0.28,0.18,h,(px,py,h/2),8)
    for k in range(6):
        a=k*math.tau/6
        m.box(green,(2.1,0.5,0.12),(px+1.0*math.cos(a),py+1.0*math.sin(a),h-0.1),a)
    m.ball(wood,0.3,(px,py,h-0.3),1)
m.done('island',(-26,26,0))

if bpy.context.window:
    bpy.context.window.scene=sc

result={'objects':sorted(o.name for o in sc.collection.objects),'scene':sc.name}
