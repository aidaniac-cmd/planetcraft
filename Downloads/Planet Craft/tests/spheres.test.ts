import test from "node:test";
import assert from "node:assert/strict";
import { chunkIntersectsCircle, clipVolumeToChunk, sphereVolumes, sphereVolumesInChunk } from "../src/geometry.js";

test("adaptive sphere covers center and stays within boundary tolerance", () => {
  const volumes = [...sphereVolumes(16, 2)];
  assert.ok(volumes.some((v) => v.from.x <= 0 && v.to.x >= 0 && v.from.y <= 0 && v.to.y >= 0 && v.from.z <= 0 && v.to.z >= 0));
  for (const volume of volumes) {
    for (const x of [volume.from.x, volume.to.x]) for (const y of [volume.from.y, volume.to.y]) for (const z of [volume.from.z, volume.to.z]) {
      assert.ok(Math.sqrt(x * x + y * y + z * z) <= 18);
    }
  }
});

test("radius-128 sphere uses far fewer operations than individual blocks", () => {
  assert.ok([...sphereVolumes(128, 4)].length < 30_000);
});

test("sphere operations clip strictly inside one loaded chunk", () => {
  const clipped = clipVolumeToChunk(
    { from: { x: -20, y: -4, z: -20 }, to: { x: 20, y: 4, z: 20 } },
    { x: 0, y: 64, z: 0 }, 0, -1,
  );
  assert.deepEqual(clipped, {
    from: { x: 0, y: 60, z: -16 },
    to: { x: 15, y: 68, z: -1 },
  });
  assert.equal(chunkIntersectsCircle(9, 9, 0, 0, 128), false);
  assert.equal(chunkIntersectsCircle(7, 0, 0, 0, 128), true);
  const centerSlice = [...sphereVolumesInChunk(128, { x: 0, y: 64, z: 0 }, 0, 0, 4)];
  assert.ok(centerSlice.length < 1_000);
  assert.ok(centerSlice.every((volume) => volume.from.x >= 0 && volume.to.x <= 15 && volume.from.z >= 0 && volume.to.z <= 15));
});

test("a complete layered radius-128 planet stays inside the near-instant generation budget", () => {
  const layers = [[128, 4], [124, 8], [112, 8], [56, 8]] as const;
  for (const [offsetX, offsetZ] of [[0, 0], [5, 5], [15, 15]] as const) {
    let chunks = 0;
    let operations = 0;
    let scheduledWorkerTicks = 0;
    let maximumChunkOperations = 0;
    for (let chunkX = -9; chunkX <= 9; chunkX++) for (let chunkZ = -9; chunkZ <= 9; chunkZ++) {
      let chunkOperations = 0;
      for (const [radius, leafSize] of layers) {
        chunkOperations += [...sphereVolumesInChunk(radius, { x: offsetX, y: 128, z: offsetZ }, chunkX, chunkZ, leafSize)].length;
      }
      if (chunkOperations === 0) continue;
      chunks++;
      operations += chunkOperations;
      maximumChunkOperations = Math.max(maximumChunkOperations, chunkOperations);
      scheduledWorkerTicks += Math.max(1, Math.ceil(chunkOperations / 256));
    }
    assert.ok(chunks <= 234);
    assert.ok(operations < 34_000, `planet required ${operations} fill operations`);
    assert.ok(maximumChunkOperations < 270, `one chunk required ${maximumChunkOperations} operations`);
    assert.ok(scheduledWorkerTicks / 4 / 20 < 3, "four-worker model exceeded 3 seconds");
  }
});
