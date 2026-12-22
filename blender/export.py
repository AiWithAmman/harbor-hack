import bpy,runpy,pathlib
here=pathlib.Path(__file__).parent
bpy.ops.wm.read_factory_settings(use_empty=True)
runpy.run_path(str(here/'build_harbor.py'))
bpy.context.window_manager
sc=bpy.data.scenes['HarborHack']
with bpy.context.temp_override(scene=sc,view_layer=sc.view_layers[0]):
    bpy.ops.export_scene.gltf(filepath=str(here.parent/'public'/'harbor.glb'),export_format='GLB',use_active_scene=True)
