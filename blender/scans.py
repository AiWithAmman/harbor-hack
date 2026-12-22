import bpy,math
from mathutils import Matrix
T=dict(buoy=('ocean_buoy',2500,None,0),marker=('lateral_sea_marker',2500,None,0),picnic=('wooden_picnic_table',1600,None,0),
 bench=('modular_street_seating',1800,['seat','seat_back','back_support_l','back_support_r','legs_single','legs_double','crossbar'],1.16),
 rock_a=('namaqualand_boulders_01',260,['namaqualand_rocks_01_a'],None),rock_b=('namaqualand_boulders_01',260,['namaqualand_rocks_01_b'],None),
 bottle=('plastic_bottle_gallon',500,None,0),tyre=('old_tyre',600,None,0),crate=('plastic_crate_02',1500,None,0),jerrycan=('plastic_jerrycan',500,None,0),drum=('Barrel_02',700,None,0))
bpy.ops.wm.read_factory_settings(use_empty=True)
for name,(src,tgt,nodes,dx) in T.items():
    before=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=f'mod/{src}/{src}.gltf');new=[o for o in bpy.data.objects if o not in before]
    ms=[o for o in new if o.type=='MESH' and (nodes is None or o.name.split('.')[0] in nodes)]
    print(name,[o.name for o in ms])
    for o in ms:
        w=o.matrix_world.copy();o.parent=None
        if dx is None: w=Matrix.Rotation(math.pi/2,4,'X') if False else w.to_3x3().to_4x4()
        elif dx: w=Matrix.Translation((dx,0,0))@w
        o.data=o.data.copy();o.data.transform(w);o.matrix_world=Matrix()
    for o in new:
        if o not in ms: bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms:o.select_set(True)
    bpy.context.view_layer.objects.active=ms[0]
    if len(ms)>1: bpy.ops.object.join()
    o=ms[0];o.name=name;n=sum(len(p.vertices)-2 for p in o.data.polygons)
    m=o.modifiers.new('d','DECIMATE');m.ratio=min(1,tgt/n);bpy.ops.object.modifier_apply(modifier='d')
    for s in o.data.materials: s.blend_method='OPAQUE' if hasattr(s,'blend_method') else None
bpy.ops.export_scene.gltf(filepath='out/scan.glb',export_format='GLB',export_yup=True)
