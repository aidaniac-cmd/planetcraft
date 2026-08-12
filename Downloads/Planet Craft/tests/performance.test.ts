import test from "node:test";
import assert from "node:assert/strict";
import { layeredSphereVolumesInChunk, sphereVolumesInChunk } from "../src/geometry.js";
import { GenerationBudget } from "../src/performance.js";
import { PriorityQueue } from "../src/priority-queue.js";

const layers = [
  { radius: 128, blockId: "crust", leafSize: 4 },
  { radius: 124, blockId: "subsoil", leafSize: 8 },
  { radius: 112, blockId: "mantle", leafSize: 8 },
  { radius: 56, blockId: "core", leafSize: 8 },
] as const;

test("combined layered traversal eliminates overlapping layer writes", () => {
  let legacyOperations = 0;
  let combinedOperations = 0;
  for (let chunkX = -9; chunkX <= 9; chunkX++) for (let chunkZ = -9; chunkZ <= 9; chunkZ++) {
    for (const layer of layers) legacyOperations += [...sphereVolumesInChunk(layer.radius, { x: 5, y: 128, z: 5 }, chunkX, chunkZ, layer.leafSize)].length;
    combinedOperations += [...layeredSphereVolumesInChunk(layers, { x: 5, y: 128, z: 5 }, chunkX, chunkZ)].length;
  }
  assert.ok(combinedOperations < legacyOperations * 0.72, `${combinedOperations} was not substantially below ${legacyOperations}`);
});

test("combined volumes remain chunk-local and have one final material", () => {
  const volumes = [...layeredSphereVolumesInChunk(layers, { x: 3, y: 100, z: -7 }, 0, -1)];
  assert.ok(volumes.length > 0);
  assert.ok(volumes.every((volume) => volume.from.x >= 0 && volume.to.x <= 15 && volume.from.z >= -16 && volume.to.z <= -1));
  assert.ok(volumes.every((volume) => layers.some((layer) => layer.blockId === volume.blockId)));
});

test("generation budget enforces operation, block, and chunk ceilings", () => {
  const budget = new GenerationBudget(3, 100, 2, 60_000);
  assert.equal(budget.canStartChunk(1), true);
  assert.equal(budget.canStartChunk(1), true);
  assert.equal(budget.canStartChunk(1), false);
  assert.equal(budget.recordWrite(1, 30), false);
  assert.equal(budget.recordWrite(1, 30), false);
  assert.equal(budget.recordWrite(1, 30), true);
  assert.equal(budget.canStartChunk(2), true);
});

test("priority queue returns the lowest-cost matching job", () => {
  const queue = new PriorityQueue<{ id: string; loaded: boolean }>();
  queue.push({ id: "far", loaded: true }, 20);
  queue.push({ id: "near-unloaded", loaded: false }, 1);
  queue.push({ id: "near-loaded", loaded: true }, 3);
  assert.equal(queue.popMatching((job) => job.loaded)?.id, "near-loaded");
  assert.equal(queue.peek()?.id, "near-unloaded");
});
