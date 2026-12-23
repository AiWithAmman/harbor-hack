# Harbor Hack

Website for Harbor Hack at TAMUG: a realistic 3D Texas A&M Galveston campus on Pelican Island, built with Blender, three.js and TypeScript.

    npm install
    npm run dev
    npm run build

GitHub Pages serves the `docs` folder.

- Text and camera stops: `src/content.ts`
- The same text on the signs, the entrance wall, the containers and the drones: `src/words.ts`, drawn at full screen resolution by `src/crisp.ts` (on the clock tower: `blender/campus.py`). Change it in both places
- Lighting, shadows, tour and motion: `src/world.ts`
- Smooth scrolling: `src/scroll.ts`
- Wind, waves and floating: `src/nature.ts`
- Moving cars and the drawbridge gates: `src/traffic.ts`
- Sponsors: add a name and an optional logo in `src/sponsors.ts` (logo files in `public/logos`); the screen beside the ship shows them, and an invitation when there are none
- Loading scene: glowing outlines drawn by `src/sketch.worker.ts`, then the wave in `src/world.ts` (timing in `src/reveal.ts`). After changing the opening view run `python3 tools/lines.py` and build again
- Low mist, rim light and the light rippling water throws: `src/air.ts`
- Time of day: `night` on each stop in `src/content.ts` (0 sunset, 1 night); lamps and light map: `blender/night.py`
- Flags: `src/flags.ts`
- Surfaces: `src/materials.ts`, water: `src/water.ts`
- Campus layout: `blender/plan.py`, models: `blender/campus.py` (writes `public/world`)

## Rebuilding the 3D files

Only needed after changing the models. Needs Python with `bpy shapely mapbox_earcut scipy opencv-python`.

1. In an empty work folder run `tools/download.py`, then `blender/trees.py` (once each for `oak`, `bush`, `shrub`), `blender/branches.py` and `blender/scans.py`. The trees also need each plant's alpha map from Poly Haven saved as `mod/<name>/alpha.png`.
2. In this folder run `python blender/campus.py`, `node tools/pack.mjs <work folder>/out` and `python tools/textures.py <work folder>`.
3. Delete the PNG files in `public/world` and run `npm run build`.

## Credits

Sky, textures and scanned models: [Poly Haven](https://polyhaven.com) (CC0). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
