import { BlockVolume, type Dimension, type Vector3 } from "@minecraft/server";
import { layeredSphereVolumesInChunk, sphereVolumes, sphereVolumesInChunk, type MaterialLayer } from "./geometry.js";

export interface FillObserver {
  onWrite(blocks: number): boolean;
}

function blockCount(from: Vector3, to: Vector3): number {
  return (to.x - from.x + 1) * (to.y - from.y + 1) * (to.z - from.z + 1);
}

export function* fillSphere(
  dimension: Dimension,
  center: Vector3,
  radius: number,
  blockId: string,
  leafSize = 4,
): Generator<void, void, void> {
  for (const volume of sphereVolumes(radius, leafSize)) {
    const from = { x: center.x + volume.from.x, y: center.y + volume.from.y, z: center.z + volume.from.z };
    const to = { x: center.x + volume.to.x, y: center.y + volume.to.y, z: center.z + volume.to.z };
    let filled = false;
    for (let attempt = 0; attempt < 8 && !filled; attempt++) {
      try {
        dimension.fillBlocks(new BlockVolume(from, to), blockId, { ignoreChunkBoundErrors: true });
        filled = true;
      } catch {
        yield;
      }
    }
    if (!filled) throw new Error(`Unable to fill ${blockId}; target chunks did not load.`);
    yield;
  }
}

export function fillBox(dimension: Dimension, from: Vector3, to: Vector3, blockId: string): void {
  dimension.fillBlocks(new BlockVolume(from, to), blockId, { ignoreChunkBoundErrors: true });
}

export function* fillSphereChunk(
  dimension: Dimension,
  center: Vector3,
  radius: number,
  blockId: string,
  chunkX: number,
  chunkZ: number,
  leafSize = 4,
  observer?: FillObserver,
): Generator<void, void, void> {
  let operations = 0;
  for (const volume of sphereVolumesInChunk(radius, center, chunkX, chunkZ, leafSize)) {
    dimension.fillBlocks(new BlockVolume(volume.from, volume.to), blockId, { ignoreChunkBoundErrors: true });
    // A runJob yield lasts one game tick. Batching small, chunk-clipped fills keeps
    // generation responsive without stretching a single planet over many minutes.
    const budgetReached = observer?.onWrite(blockCount(volume.from, volume.to)) ?? false;
    if (++operations % 256 === 0 || budgetReached) yield;
  }
  // Do not force a one-tick pause for small spheres/layers. The owning chunk
  // job has its own cooperative yield, while large layers still yield above.
}


export function* fillLayeredSphereChunk(
  dimension: Dimension,
  center: Vector3,
  layers: readonly MaterialLayer[],
  chunkX: number,
  chunkZ: number,
  observer?: FillObserver,
): Generator<void, void, void> {
  for (const volume of layeredSphereVolumesInChunk(layers, center, chunkX, chunkZ)) {
    dimension.fillBlocks(new BlockVolume(volume.from, volume.to), volume.blockId, { ignoreChunkBoundErrors: true });
    if (observer?.onWrite(blockCount(volume.from, volume.to))) yield;
  }
}

export function fillBoxChunk(
  dimension: Dimension,
  from: Vector3,
  to: Vector3,
  blockId: string,
  chunkX: number,
  chunkZ: number,
): void {
  const minX = chunkX * 16;
  const minZ = chunkZ * 16;
  const clippedFrom = { x: Math.max(minX, from.x), y: from.y, z: Math.max(minZ, from.z) };
  const clippedTo = { x: Math.min(minX + 15, to.x), y: to.y, z: Math.min(minZ + 15, to.z) };
  if (clippedFrom.x <= clippedTo.x && clippedFrom.z <= clippedTo.z) {
    dimension.fillBlocks(new BlockVolume(clippedFrom, clippedTo), blockId, { ignoreChunkBoundErrors: true });
  }
}
export { sphereVolumes } from "./geometry.js";
