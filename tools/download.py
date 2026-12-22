import json,os,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
def api(a): return json.loads(subprocess.check_output(['curl','-s',f'https://api.polyhaven.com/files/{a}']))
def get(u,p):
    os.makedirs(os.path.dirname(p),exist_ok=True)
    if not os.path.exists(p): subprocess.run(['curl','-s','--fail','-o',p,u],check=True)
tex=dict(l.split(':') for l in '''beige_wall_001:1k exterior_wall_cladding:1k red_brick_03:1k white_stucco:1k concrete_wall_008:1k concrete_floor_worn_001:1k aerial_asphalt_01:1k asphalt_04:1k red_brick_pavers:1k corrugated_iron_02:1k blue_metal_plate:1k wood_planks_grey:1k gravel_floor_02:1k palm_tree_bark:1k forrest_ground_01:2k leafy_grass:2k coast_sand_01:2k aerial_beach_01:1k brown_mud_leaves_01:1k aerial_grass_rock:2k rusty_metal_02:1k'''.split())
jobs=[]
for a,r in tex.items():
    d=api(a)
    for k in ('Diffuse','nor_gl','arm'):
        if k in d: jobs.append((d[k][r]['jpg']['url'],f'tex/{a}_{k}.jpg'))
        else: print('missing',a,k,list(d))
mods='island_tree_02:1k jacaranda_tree:1k searsia_burchellii:2k searsia_lucida:2k ocean_buoy:1k lateral_sea_marker:1k modular_street_seating:1k wooden_picnic_table:1k namaqualand_boulders_01:1k plastic_bottle_gallon:1k old_tyre:1k plastic_crate_02:1k plastic_jerrycan:1k Barrel_02:1k lifebuoy:1k concrete_road_barrier_02:1k grass_medium_01:1k'.split()
for m in mods:
    a,r=m.split(':');g=api(a)['gltf'][r]['gltf'];b=f'mod/{a}/'
    jobs.append((g['url'],b+a+'.gltf'))
    for k,v in g['include'].items(): jobs.append((v['url'],b+k))
h=api('kloofendal_48d_partly_cloudy_puresky')['hdri']
jobs.append((h['8k']['hdr']['url'],'hdr/sky8k.hdr'));jobs.append((h['1k']['hdr']['url'],'hdr/sky1k.hdr'))
with ThreadPoolExecutor(8) as e: list(e.map(lambda j:get(*j),jobs))
