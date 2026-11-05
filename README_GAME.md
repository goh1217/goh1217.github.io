# Portfolio Quest — 3D Game Portfolio

A walkable 3D world where visitors meet characters (NPCs) that tell them about
Goh Chang Zhe's projects, skills, and achievements. Built with React Three Fiber.
The classic HTML portfolio lives on as a fallback at **/classic/**.

## Run locally
```bash
npm install        # first time only
npm run dev        # http://localhost:5173
npm run build      # production build into dist/
npm run verify:seo # verify crawlable content, metadata and sitemap after building
npm run preview    # preview the production build
```

The homepage includes a readable portfolio generated from `src/data/portfolio.js`.
The 3D game loads when a visitor chooses **Enter the courtyard**. See
[SEO_SETUP.md](SEO_SETUP.md) for publishing, Google Search Console verification,
sitemap submission and the remaining steps that require the owner.

## How it deploys
Pushing to `main` triggers `.github/workflows/deploy.yml`, which builds and deploys
`dist/` to GitHub Pages. **One-time setup:** in the repo on GitHub →
*Settings → Pages → Build and deployment → Source = "GitHub Actions"*.

## Project structure
```
index.html                 game entry (was the classic homepage)
src/
  data/portfolio.js        ← ALL your real info (edit text here)
  config/world.js          ← NPC casting, positions, dialogue (recast models here)
  store.js                 game/dialogue state
  components/  World, Player, NPC
  ui/          DialogueBox, Panel, HUD, StartScreen, Loader, TouchControls
public/
  models/                  compressed .glb characters (18 MB total)
  classic/                 the original HTML portfolio (fallback)
3dmodels/                  original uncompressed models (git-ignored, 241 MB)
tools/compress-models.sh   re-run compression: npm run compress-models
```

## Adding / recasting a character
1. Drop a `.glb` into `public/models/`.
2. In `src/config/world.js`, set that NPC's `model:` to `M('yourfile.glb')`.
3. Tune `heightHint` (target height in metres) and `position: [x, y, z]` if needed.
   Models are auto-scaled to `heightHint` and grounded automatically.

`model: null` renders a glowing placeholder totem (currently the Forgemaster & Keeper).

## Animation note
The supplied models have **no rig/skeleton**, so NPCs use **procedural motion**
(idle bob, turn-to-face-player, talk bob) done in code — works on any model.
True walking limbs would require rigging a humanoid model in Mixamo first.

## Still open (see NPC_SCRIPT.md)
- Need 2 more models: **Forgemaster** (blacksmith) and **Keeper** (world-spirit finale).
- Confirm the **FBX** identity; the player avatar is a placeholder capsule for now.
- Later: per-NPC voice/soundtrack + background music.
