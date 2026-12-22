# keep only the biggest branches of the bushes
import bpy,sys
for n,keep in (('bush',900),('shrub',260)):
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=f'out/{n}.glb')
    b=[o for o in bpy.data.objects if o.name.startswith('bark')][0]
    import bmesh
    bm=bmesh.new();bm.from_mesh(b.data);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.004);seen=set();isl=[]
    for f in bm.faces:
        if f in seen: continue
        st=[f];seen.add(f);cur=[]
        while st:
            q=st.pop();cur.append(q)
            for e in q.edges:
                for g in e.link_faces:
                    if g not in seen: seen.add(g);st.append(g)
        isl.append(cur)
    isl.sort(key=lambda c:-sum(f.calc_area() for f in c));t=0;kill=[]
    for c in isl:
        if t>keep*3: kill+=c
        else: t+=len(c)
    bmesh.ops.delete(bm,geom=kill,context='FACES');bm.to_mesh(b.data);bm.free()
    bpy.context.view_layer.objects.active=b;m=b.modifiers.new('d','DECIMATE');m.ratio=min(1,keep/max(1,len(b.data.polygons)));bpy.ops.object.modifier_apply(modifier='d');print(n,len(b.data.polygons))
    bpy.ops.export_scene.gltf(filepath=f'out/{n}.glb',export_format='GLB',export_yup=True,export_vertex_color='ACTIVE',export_all_vertex_colors=True)
