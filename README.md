# Harbor Hack

Website for Harbor Hack at TAMUG, built with TypeScript, three.js, Vite and Blender.

## Run

    npm install
    npm run dev

## Publish on GitHub Pages

    npm run build

Commit the `docs` folder, then in Settings > Pages choose branch `main` and folder `/docs`.

## Change things

- Text for problems and schedule: `src/content.ts`
- Other text: `index.html`
- 3D models: edit `blender/build_harbor.py`, then export the `HarborHack` scene as GLB to `public/harbor.glb` with "Active Scene" turned on
