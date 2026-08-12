# Planet generation performance

This document records the profiling pass and the architectural changes made in
August 2026. `pnpm benchmark` is the repeatable CPU-side benchmark. It compares
the previous independent-layer traversal with the optimized final-material
traversal without requiring a running Bedrock world.

## Bottlenecks found

1. **Overlapping sphere fills were the dominant terrain cost.** A radius-128
   biome planet contains about 8.78 million ideal sphere voxels, but the old
   crust/subsoil/mantle/core passes wrote 26.00 million block positions. Deep
   material was overwritten up to four times. The four adaptive traversals also
   produced 33,122 separate `fillBlocks` calls per planet.
2. **Far terrain was eagerly requested.** Every scan considered a 41×41 area
   (1,681 chunks) and replanned nine nearby cells per chunk: up to 15,129
   deterministic `BodyPlan` constructions and temporary objects per scan. Most
   chunks contained no planetary terrain.
3. **The effective tick budget was multiplied by worker count.** Each of four
   jobs could issue 256 fill calls before yielding, allowing roughly 1,024 bulk
   calls in one tick. There was no shared operation, block, chunk, or elapsed
   time ceiling.
4. **Queue operations and registry lookups allocated in routine paths.** Scan
   offsets were rebuilt and sorted on each scan, `biomeAt` copied the entire
   biome map on each lookup, and the FIFO queue did linear insertion/removal.
5. **Structure and feature work was coupled to geometry completion.** A chunk
   did not become basic terrain until ores, vegetation, interiors, and optional
   entities had also run.

There is no terrain noise implementation in the current add-on, so measured
noise evaluations are correctly zero. Caves and procedural crater fields are
also not currently present; inventing those systems during an optimization pass
would change planet behavior rather than preserve it.

The existing implementation was already chunk-local and used adaptive cuboids,
so it did not scan the full 256×256×256 bounding cube voxel by voxel. It also
used squared-distance rejection in its geometry traversal. Those good properties
were retained.

## Changes made

- `layeredSphereVolumesInChunk` traverses a chunk slice once and emits its final
  material. Nodes wholly inside one material band are committed immediately;
  only boundary nodes subdivide. This removes overlapping deep-interior writes.
- Generation has persistent `terrain` and `features` stages. Geometry completes
  first; deterministic ore, decoration, structures, and ecology run afterward.
  Old `c4` completed-chunk properties remain recognized, so upgraded worlds do
  not regenerate existing planets.
- Analytical LOD scans remain 20 chunks wide, but full block terrain is queued
  only within 12 chunks. Planet metadata continues to be deterministic at any
  distance, and detail upgrades automatically as a player approaches.
- A shared budget caps work at 96 bulk fills, 196,608 requested block writes,
  two newly started chunk stages, or 8 ms per tick. Generators yield and resume
  on later ticks. All Bedrock world mutations remain on the server thread.
- The priority queue scores player distance, travel direction, and generation
  stage. Nearby geometry precedes distant features. A loaded ticking-area match
  is still required before a job starts.
- Scan offsets are cached once per radius, biome registry entries are snapshotted
  on refresh, and deterministic cell plans use a bounded 512-entry cache.
- Completed stages use world dynamic properties as the generated-region
  registry. No full-planet in-memory voxel representation is created.
- The Star Map prints live radius, seed, completed/waiting chunks, average/worst
  chunk latency, noise evaluations, evaluated/written blocks, empty coordinates
  skipped, structures, cache hit rate, and current tick generation time.

The outer silhouette retains the previous four-block adaptive boundary. Internal
material boundaries can move within their existing eight-block approximation
because final material is now selected in one traversal. Planet radius, palette,
layer depths, ores, structures, decorations, seeds, and chunk seams are retained.

## Benchmark results

Results from `pnpm benchmark` on this workspace. Times measure geometry planning
only; actual Bedrock write time depends on the device and world state. Estimated
ticks apply the configured fill/block/chunk ceilings and are a deterministic
workload comparison, not a promise of wall-clock game time.

| Radius | Mode | CPU ms | Chunks | Fill calls | Requested block writes | Worst chunk calls | Budget ticks |
|---:|---|---:|---:|---:|---:|---:|---:|
| 32 | before | 3.31 | 22 | 1,636 | 389,696 | 132 | 18 |
| 32 | after | 1.46 | 22 | 602 | 175,104 | 44 | 11 |
| 64 | before | 3.81 | 67 | 7,551 | 3,158,976 | 188 | 79 |
| 64 | after | 1.68 | 67 | 3,349 | 1,238,464 | 79 | 35 |
| 128 | before | 9.85 | 234 | 33,122 | 25,996,672 | 267 | 346 |
| 128 | after | 6.78 | 234 | 15,084 | 9,343,296 | 99 | 158 |
| 256 | before | 34.89 | 867 | 141,044 | 211,956,800 | 366 | 1,470 |
| 256 | after | 18.34 | 867 | 65,425 | 72,494,720 | 143 | 682 |

At radius 128 this is 54.5% fewer world calls and 64.1% less overwritten block
volume. At radius 256 it is 53.6% fewer calls and 65.8% less write volume.
Transient heap deltas were 0–0.83 MiB in this run and showed no growth with a
persistent planet cache because generated volume data is streamed.

## Remaining bottlenecks and next steps

- Bedrock exposes bulk `fillBlocks`, but writes must remain on the server thread.
  Real device profiling should tune the four budget constants; conservative
  defaults prioritize frame/tick responsiveness.
- Large handcrafted structure interiors still issue a burst of clipped box
  writes inside their feature stage. Converting structure recipes to resumable
  command lists would bring every decorative write under the shared block budget.
- Dynamic properties provide durable completion state but have engine-managed
  storage overhead. If future planets become much larger, compact per-planet
  chunk bitsets would reduce property count while preserving durability.
- A future terrain-noise feature should sample low-frequency continental/biome
  fields per chunk grid, interpolate them, and reserve dense 3D noise for a thin
  surface/cave band. The metrics already expose a noise counter for that work.
- An in-game controlled benchmark could record real maximum tick delay and API
  write latency. The Node benchmark intentionally measures deterministic planning
  and write volume because CI cannot simulate the Bedrock server scheduler.
