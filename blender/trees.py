import bpy,sys,numpy as np,random,math,cv2,os
from mathutils import Vector,Matrix
S=dict(
 oak=dict(src='island_tree_02',pick='',scale=2.6,r=.42,cards=620,size=.62,trunk=1500,branch=2600,leafmat='leaves',diff='island_tree_02_leaves_diff_1k.jpg'),
 bush=dict(src='searsia_burchellii',pick='large',scale=1.0,r=.42,cards=420,size=.6,trunk=0,branch=1400,leafmat='leaves',diff='searsia_burchellii_diff_2k.jpg'),
 shrub=dict(src='searsia_lucida',pick='lucida_a',scale=1.0,r=.3,cards=150,size=.42,trunk=0,branch=900,leafmat='leaves',diff='searsia_lucida_diff_2k.jpg'))
name=sys.argv[1];s=S[name];rng=np.random.default_rng(5)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=f'mod/{s["src"]}/{s["src"]}.gltf')
obs=[o for o in bpy.data.objects if o.type=='MESH']
keep=[o for o in obs if s['pick'] in o.name]
for o in obs:
    if o not in keep: bpy.data.objects.remove(o)
bpy.ops.object.select_all(action='DESELECT')
for o in keep: o.select_set(True)
bpy.context.view_layer.objects.active=keep[0]
for o in keep: o.location=(0,0,0)
bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
bpy.ops.mesh.separate(type='MATERIAL')
obs=[o for o in bpy.context.scene.objects if o.type=='MESH']
def mn(o): return o.data.materials[o.data.polygons[0].material_index].name
leaves=[o for o in obs if 'leaves' in mn(o) or 'twigs' in mn(o)]
wood=[o for o in obs if o not in leaves]
print([ (mn(o),len(o.data.polygons)) for o in obs])
# leaf centres
L=[o for o in leaves if 'leaves' in mn(o)][0]
n=len(L.data.polygons);C=np.empty(n*3,'f');L.data.polygons.foreach_get('center',C);C=C.reshape(-1,3)
lo,hi=C.min(0),C.max(0);cen=(lo+hi)/2;ext=(hi-lo)/2
print('leaf bounds',lo,hi)
# emissive cutout materials
img=bpy.data.images.load(os.path.abspath(f'mod/{s["src"]}/textures/{s["diff"]}'));al=bpy.data.images.load(os.path.abspath(f'mod/{s["src"]}/alpha.png'));al.colorspace_settings.name='Non-Color'
m=bpy.data.materials.new('leafemit');m.use_nodes=True;N=m.node_tree.nodes;K=m.node_tree.links;N.clear()
t=N.new('ShaderNodeTexImage');t.image=img;a=N.new('ShaderNodeTexImage');a.image=al
e=N.new('ShaderNodeEmission');tr=N.new('ShaderNodeBsdfTransparent');mx=N.new('ShaderNodeMixShader');g=N.new('ShaderNodeMath');g.operation='GREATER_THAN';g.inputs[1].default_value=.4;o=N.new('ShaderNodeOutputMaterial')
ao=N.new('ShaderNodeAmbientOcclusion');ao.inputs['Distance'].default_value=.12;ao.samples=8
mu=N.new('ShaderNodeMix');mu.data_type='RGBA';mu.blend_type='MULTIPLY';mu.inputs[0].default_value=.75
K.new(t.outputs[0],mu.inputs[6]);K.new(ao.outputs['Color'],mu.inputs[7]);K.new(mu.outputs[2],e.inputs[0]);K.new(a.outputs[0],g.inputs[0]);K.new(g.outputs[0],mx.inputs[0]);K.new(tr.outputs[0],mx.inputs[1]);K.new(e.outputs[0],mx.inputs[2]);K.new(mx.outputs[0],o.inputs[0])
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=24;sc.cycles.use_denoising=False;sc.render.film_transparent=True;sc.render.resolution_x=sc.render.resolution_y=512
sc.view_settings.view_transform='Standard';sc.cycles.transparent_max_bounces=32
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam'));sc.collection.objects.link(cam);sc.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=s['r']*2.1
for w in wood: w.hide_render=True
src=[]
for l in leaves: l.hide_render=True
d=(C-cen)/ext;outer=np.where((np.linalg.norm(d,axis=1)>.7)&(d[:,2]>-.3))[0]
from scipy.spatial import cKDTree
kt=cKDTree(C);cand=rng.choice(outer,1500);dens=np.array([len(kt.query_ball_point(C[i],s['r']*.75)) for i in cand]);best=cand[np.argsort(-dens)]
picks=[]
for i in best:
    if all(np.linalg.norm(C[i]-C[j])>s['r']*1.1 for j in picks): picks.append(i)
    if len(picks)==4: break
tiles=[]
import bmesh
for k in range(4):
    p=C[picks[k]]
    parts=[]
    for l in leaves:
        c=l.copy();c.data=l.data.copy();sc.collection.objects.link(c);c.hide_render=False
        bm=bmesh.new();bm.from_mesh(c.data);rr=s['r']
        def out(f):
            q=f.calc_center_median();v=np.array(q)-p;ang=math.atan2(v[2],v[0]);return np.linalg.norm(v)>rr*(.8+.16*math.sin(ang*5+k)+.08*math.sin(ang*11))
        bmesh.ops.delete(bm,geom=[f for f in bm.faces if out(f)],context='FACES');bm.to_mesh(c.data);bm.free()
        c.data.materials.clear();c.data.materials.append(m)
        for pl in c.data.polygons: pl.material_index=0
        parts.append(c)
    v=p-cen;v[2]*=.4;v=v/np.linalg.norm(v)
    cam.location=Vector(p)+Vector(v)*3;cam.rotation_euler=Vector(v).to_track_quat('Z','Y').to_euler()
    sc.render.filepath=f'/tmp/{name}{k}.png';bpy.ops.render.render(write_still=True)
    tiles.append(cv2.imread(sc.render.filepath,-1))
    for c in parts: bpy.data.objects.remove(c)
A=np.vstack([np.hstack(tiles[:2]),np.hstack(tiles[2:])]).astype(np.uint8)
# bleed colour under alpha
rgb=A[...,:3].copy();al_=A[...,3];mask=(al_<128).astype(np.uint8)
f=rgb.astype(np.float32);w=(al_>=128).astype(np.float32)
for r in (3,9,31,101):
    bw=cv2.blur(w,(r,r));bc=cv2.blur(f*w[...,None],(r,r));ok=(w==0)&(bw>0);f[ok]=(bc[ok]/bw[ok][:,None]);w[ok]=1
os.makedirs('out',exist_ok=True)
cv2.imwrite(f'out/{name}_leaf.png',np.dstack([f.clip(0,255).astype(np.uint8),al_]))
# cards
idx=rng.choice(n,min(n,60000),False);P=C[idx];chosen=[];rad=s['size']*.95
while True:
    chosen=[];
    for q in P:
        if not chosen or np.min(np.sum((np.array(chosen)-q)**2,1))>rad*rad: chosen.append(q)
        if len(chosen)>s['cards']*1.3: break
    if len(chosen)>=s['cards']*.85 or rad<.02: break
    rad*=.9
Q=np.array(chosen)[:s['cards']];print('cards',len(Q),'spacing',rad)
V=[];F=[];U=[];NN=[]
for q in Q:
    d=(q-cen)/ext;dn=d/np.linalg.norm(d)
    face=dn*.7+rng.normal(size=3)*.6;face/=np.linalg.norm(face)
    up=np.array([0,0,1.])+rng.normal(size=3)*.5;rt=np.cross(up,face);rt/=np.linalg.norm(rt);up=np.cross(face,rt)
    h=s['size']*rng.uniform(.8,1.25)*.62;b=len(V);tx,ty=rng.integers(2)*.5,rng.integers(2)*.5
    for (i,j) in ((-1,-1),(1,-1),(1,1),(-1,1)):
        pt=q+rt*h*i+up*h*j;V.append(pt);U.append((tx+(i+1)/4,ty+(j+1)/4));nn=(pt-cen)/ext;nn=nn/np.linalg.norm(nn)+np.array([0,0,.35]);NN.append(nn/np.linalg.norm(nn))
    F.append((b,b+1,b+2,b+3))
me=bpy.data.meshes.new('leaf');me.from_pydata([tuple(v*s['scale']) for v in V],[],F);uv=me.uv_layers.new()
for i,l in enumerate(me.loops): uv.data[i].uv=U[l.vertex_index]
me.normals_split_custom_set_from_vertices([tuple(x) for x in NN]);ca=me.color_attributes.new('Color','FLOAT_COLOR','POINT')
for i,v in enumerate(V):
    dd=np.linalg.norm((v-cen)/ext);k=float(np.clip(.38+.62*dd**1.5,0,1.05))*(0.85+.15*float(np.clip((v[2]-lo[2])/(hi[2]-lo[2]),0,1)));ca.data[i].color=(k,k,k,1)
lm=bpy.data.materials.new('leaf');me.materials.append(lm);card=bpy.data.objects.new('leaf',me)
for o in list(bpy.data.objects):
    if o not in wood and o!=card: bpy.data.objects.remove(o)
sc.collection.objects.link(card)
wm=bpy.data.materials.new('bark');wm.use_nodes=True
for w in wood:
    tgt=s['trunk'] if (s['trunk'] and 'branch' not in mn(w)) else s['branch'];w.name='bark'
    bpy.context.view_layer.objects.active=w
    bm=bmesh.new();bm.from_mesh(w.data);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0005);bm.to_mesh(w.data);bm.free()
    md=w.modifiers.new('d','DECIMATE');md.ratio=min(1,tgt/len(w.data.polygons));bpy.ops.object.modifier_apply(modifier='d')
    w.data.materials.clear();w.data.materials.append(wm);w.data.transform(Matrix.Scale(s['scale'],4))
    print('wood',len(w.data.polygons))
for o in sc.objects:o.select_set(True)
bpy.ops.object.shade_smooth_by_angle() if False else None
bpy.ops.export_scene.gltf(filepath=f'out/{name}.glb',export_format='GLB',export_yup=True,export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_materials='EXPORT')
