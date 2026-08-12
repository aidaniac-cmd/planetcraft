import { rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { performance } from "node:perf_hooks";

const tsc = path.join(process.cwd(), "node_modules", "typescript", "bin", "tsc");
rmSync(path.join(process.cwd(), ".test-build"), { recursive: true, force: true });
const compile = spawnSync(process.execPath, [tsc, "-p", "tsconfig.test.json"], { stdio: "inherit" });
if (compile.status !== 0) process.exit(compile.status ?? 1);
const { layeredSphereVolumesInChunk, sphereVolumesInChunk } = await import("../.test-build/src/geometry.js");

const volumeBlocks = (volume) => (volume.to.x - volume.from.x + 1) * (volume.to.y - volume.from.y + 1) * (volume.to.z - volume.from.z + 1);
console.log("radius,mode,timeMs,chunks,fillOps,blocksWritten,maxChunkOps,estimatedBudgetTicks,heapDeltaMiB");
for (const radius of [32, 64, 128, 256]) {
  const layers = [
    { radius, blockId: "crust", leafSize: 4 },
    { radius: radius - 4, blockId: "subsoil", leafSize: 8 },
    { radius: radius - 16, blockId: "mantle", leafSize: 8 },
    { radius: Math.max(8, Math.round(radius * 0.4375)), blockId: "core", leafSize: 8 },
  ].filter((layer, index, all) => layer.radius > 0 && (index === 0 || layer.radius < all[index - 1].radius));
  for (const mode of ["legacy", "optimized"]) {
    const beforeHeap = process.memoryUsage().heapUsed;
    const started = performance.now();
    let chunks = 0;
    let fillOps = 0;
    let blocksWritten = 0;
    let maxChunkOps = 0;
    const extent = Math.ceil((radius + 16) / 16);
    for (let chunkX = -extent; chunkX <= extent; chunkX++) for (let chunkZ = -extent; chunkZ <= extent; chunkZ++) {
      let chunkOps = 0;
      if (mode === "legacy") {
        for (const layer of layers) for (const volume of sphereVolumesInChunk(layer.radius, { x: 5, y: 128, z: 5 }, chunkX, chunkZ, layer.leafSize)) {
          chunkOps++;
          blocksWritten += volumeBlocks(volume);
        }
      } else {
        for (const volume of layeredSphereVolumesInChunk(layers, { x: 5, y: 128, z: 5 }, chunkX, chunkZ)) {
          chunkOps++;
          blocksWritten += volumeBlocks(volume);
        }
      }
      if (chunkOps) chunks++;
      fillOps += chunkOps;
      maxChunkOps = Math.max(maxChunkOps, chunkOps);
    }
    const timeMs = performance.now() - started;
    const heapDelta = Math.max(0, process.memoryUsage().heapUsed - beforeHeap) / 1048576;
    const estimatedBudgetTicks = Math.ceil(Math.max(fillOps / 96, blocksWritten / 196608, chunks / 2));
    console.log([radius, mode, timeMs.toFixed(2), chunks, fillOps, blocksWritten, maxChunkOps, estimatedBudgetTicks, heapDelta.toFixed(2)].join(","));
  }
}
rmSync(path.join(process.cwd(), ".test-build"), { recursive: true, force: true });
