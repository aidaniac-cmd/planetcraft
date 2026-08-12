# Planet Craft — Minecraft Bedrock Add-On

Planet Craft creates a dedicated Script API custom dimension: a deterministic pure-void universe populated only by spherical biome planets, structure planets, and deepslate ore meteors. The layout is stable per world and revisiting completed chunks does not overwrite player changes.

## Install and play

1. Import `dist/PlanetCraft.mcaddon` by opening it with Minecraft Bedrock 26.30 or newer (26.34 is the current stable release this build targets).
2. Create a world and enable **Beta APIs** under Experiments for the current biome registry scripting surface.
3. Activate both Planet Craft packs. The behavior pack declares the resource-pack dependency, so Bedrock normally enables both together.
4. Enter the world. Planet Craft immediately routes each player into the custom void dimension on a deterministic random lush spawn planet.
5. A temporary landing platform appears while the radius-128 solid planet materializes, then removes itself. Nearby sectors generate automatically as you travel; the **Star Map** manually rescans the local sector.

`planetcraft:space` is the playable custom dimension. Nether and End portal travel is redirected back into space. Local chunks always take priority, while one managed remote ticking area progressively loads and generates intersecting planetary chunks 20 chunks in every direction—ten times the original range.

Generation uses Bedrock's pack-scoped ticking-area manager, waits for its fully-loaded promise, prioritizes nearby chunk jobs, and batches chunk-aligned adaptive sphere fills. A shared per-tick budget limits fill calls, requested block writes, newly started chunks, and elapsed generation time. Terrain becomes playable before deterministic features and decoration finish.

Large planets contain roughly 8.8 million blocks. Generation is chunk-native: only loaded 16×16 slices within the full-detail LOD radius are built, using non-overlapping final-material cuboids inside each slice. This avoids cross-chunk writes and lets planets materialize safely as players explore without requiring a high simulation distance. See [PERFORMANCE.md](PERFORMANCE.md) for profiling and benchmark results.

## What is generated

- Solid radius-128 biome planets with layered crust, subsoil, mantle, core, trees or biome vegetation, sealed summit lakes where appropriate, animals on lush worlds, and embedded survival ores.
- Every biome ID exposed by `BiomeTypes.getAll()`, including IDs registered by other packs. Known biome families receive hand-tuned palettes; unknown IDs receive a deterministic fallback palette.
- At least one radius-8 or radius-16 deepslate meteor per planet, with a Star Map coordinate signal and coal, iron, copper, gold, redstone, emerald, lapis, or diamond deposits.
- Lower-orbit stronghold, mineshaft, trial chamber, and deep-dark planets with corrected interiors, loot chests, rails, vaults, spawners, sculk systems, and themed hostile encounters.
- Imported `.mcstructure` assets from other active behavior packs when they fit inside the protected structure chamber (maximum 100×70×100 blocks).
- A cinematic 360° panorama rendered by an inward-facing, fullbright player-following sky shell. This avoids particles and works around Bedrock's restriction that resource-pack cubemaps only replace the Overworld sky.
- Stable sand and stable red sand terrain blocks; player-placed vanilla sand is automatically converted so planetary deserts do not collapse into the void.

### Bedrock engine limits

The Script API can enumerate installed biome IDs but cannot repaint biome metadata per planetary block. Planet Craft therefore converts each ID into its own block and ecology theme. Vanilla structures are represented by purpose-built planetary interiors because Bedrock does not expose their templates through `getPackStructureIds`; custom pack `.mcstructure` files are discovered and placed directly when they fit.

## Development

Use Node.js 20+ and pnpm:

```text
pnpm install
pnpm check
```

`pnpm check` performs strict TypeScript validation, runs the deterministic layout/geometry unit tests, bundles the Bedrock script, validates manifests, and produces `.mcpack` and `.mcaddon` imports in `dist/`.

`pnpm benchmark` compares the legacy layered traversal with the optimized generator at radii 32, 64, 128, and 256.

The sky source was generated with OpenAI's built-in image-generation tool using the prompt recorded in `ART_ASSETS.md`, then converted locally by `tools/build_skybox.py`.
