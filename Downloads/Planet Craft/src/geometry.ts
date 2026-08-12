export interface IntVolume {
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
}

interface Cube { x0: number; y0: number; z0: number; size: number }
interface Rect { x0: number; y0: number; z0: number; sx: number; sy: number; sz: number }

export interface MaterialLayer {
  radius: number;
  blockId: string;
  leafSize: number;
}

export interface MaterialVolume extends IntVolume {
  blockId: string;
}

function axisMinDistance(a: number, b: number): number {
  if (a <= 0 && b >= 0) return 0;
  return Math.min(Math.abs(a), Math.abs(b));
}

function cubeDistanceBounds(cube: Cube): { min2: number; max2: number } {
  const x1 = cube.x0 + cube.size - 1;
  const y1 = cube.y0 + cube.size - 1;
  const z1 = cube.z0 + cube.size - 1;
  const minX = axisMinDistance(cube.x0, x1);
  const minY = axisMinDistance(cube.y0, y1);
  const minZ = axisMinDistance(cube.z0, z1);
  const maxX = Math.max(Math.abs(cube.x0), Math.abs(x1));
  const maxY = Math.max(Math.abs(cube.y0), Math.abs(y1));
  const maxZ = Math.max(Math.abs(cube.z0), Math.abs(z1));
  return {
    min2: minX * minX + minY * minY + minZ * minZ,
    max2: maxX * maxX + maxY * maxY + maxZ * maxZ,
  };
}

function rectDistanceBounds(rect: Rect): { min2: number; max2: number } {
  const x1 = rect.x0 + rect.sx - 1;
  const y1 = rect.y0 + rect.sy - 1;
  const z1 = rect.z0 + rect.sz - 1;
  const minX = axisMinDistance(rect.x0, x1);
  const minY = axisMinDistance(rect.y0, y1);
  const minZ = axisMinDistance(rect.z0, z1);
  const maxX = Math.max(Math.abs(rect.x0), Math.abs(x1));
  const maxY = Math.max(Math.abs(rect.y0), Math.abs(y1));
  const maxZ = Math.max(Math.abs(rect.z0), Math.abs(z1));
  return {
    min2: minX * minX + minY * minY + minZ * minZ,
    max2: maxX * maxX + maxY * maxY + maxZ * maxZ,
  };
}

export function* sphereVolumes(radius: number, leafSize = 4): Generator<IntVolume> {
  let size = 1;
  while (size < radius * 2) size *= 2;
  const stack: Cube[] = [{ x0: -size / 2, y0: -size / 2, z0: -size / 2, size }];
  const radius2 = radius * radius;
  while (stack.length) {
    const cube = stack.pop()!;
    const bounds = cubeDistanceBounds(cube);
    if (bounds.min2 > radius2) continue;
    if (bounds.max2 <= radius2 || cube.size <= leafSize) {
      yield {
        from: { x: cube.x0, y: cube.y0, z: cube.z0 },
        to: { x: cube.x0 + cube.size - 1, y: cube.y0 + cube.size - 1, z: cube.z0 + cube.size - 1 },
      };
      continue;
    }
    const half = cube.size / 2;
    for (const dx of [0, half]) for (const dy of [0, half]) for (const dz of [0, half]) {
      stack.push({ x0: cube.x0 + dx, y0: cube.y0 + dy, z0: cube.z0 + dz, size: half });
    }
  }
}

export function clipVolumeToChunk(volume: IntVolume, center: { x: number; y: number; z: number }, chunkX: number, chunkZ: number): IntVolume | null {
  const minX = chunkX * 16;
  const maxX = minX + 15;
  const minZ = chunkZ * 16;
  const maxZ = minZ + 15;
  const shifted = {
    from: { x: center.x + volume.from.x, y: center.y + volume.from.y, z: center.z + volume.from.z },
    to: { x: center.x + volume.to.x, y: center.y + volume.to.y, z: center.z + volume.to.z },
  };
  const clipped: IntVolume = {
    from: { x: Math.max(minX, shifted.from.x), y: shifted.from.y, z: Math.max(minZ, shifted.from.z) },
    to: { x: Math.min(maxX, shifted.to.x), y: shifted.to.y, z: Math.min(maxZ, shifted.to.z) },
  };
  if (clipped.from.x > clipped.to.x || clipped.from.z > clipped.to.z) return null;
  return clipped;
}

export function chunkIntersectsCircle(chunkX: number, chunkZ: number, centerX: number, centerZ: number, radius: number): boolean {
  const minX = chunkX * 16;
  const minZ = chunkZ * 16;
  const closestX = Math.max(minX, Math.min(centerX, minX + 15));
  const closestZ = Math.max(minZ, Math.min(centerZ, minZ + 15));
  const dx = closestX - centerX;
  const dz = closestZ - centerZ;
  return dx * dx + dz * dz <= radius * radius;
}

export function* sphereVolumesInChunk(
  radius: number,
  center: { x: number; y: number; z: number },
  chunkX: number,
  chunkZ: number,
  leafSize = 4,
): Generator<IntVolume> {
  let size = 1;
  while (size < radius * 2) size *= 2;
  const chunkMinX = chunkX * 16;
  const chunkMinZ = chunkZ * 16;
  const radius2 = radius * radius;
  // Start on the world chunk boundary instead of the planet's octree boundary.
  // This guarantees that no generated volume can straddle two chunks and avoids
  // duplicating clipped operations when the planet center is not chunk-aligned.
  const stack: Rect[] = [{
    x0: chunkMinX - center.x,
    y0: -size / 2,
    z0: chunkMinZ - center.z,
    sx: 16,
    sy: size,
    sz: 16,
  }];
  while (stack.length) {
    const rect = stack.pop()!;
    const bounds = rectDistanceBounds(rect);
    if (bounds.min2 > radius2) continue;
    const largest = Math.max(rect.sx, rect.sy, rect.sz);
    if (bounds.max2 <= radius2 || largest <= leafSize) {
      yield {
        from: { x: center.x + rect.x0, y: center.y + rect.y0, z: center.z + rect.z0 },
        to: { x: center.x + rect.x0 + rect.sx - 1, y: center.y + rect.y0 + rect.sy - 1, z: center.z + rect.z0 + rect.sz - 1 },
      };
      continue;
    }
    const axis: "sx" | "sy" | "sz" = rect.sy > rect.sx && rect.sy >= rect.sz
      ? "sy" : rect.sz > rect.sx && rect.sz > rect.sy ? "sz" : "sx";
    const half = rect[axis] / 2;
    const first = { ...rect, [axis]: half };
    const second = { ...first };
    if (axis === "sx") second.x0 += half;
    else if (axis === "sy") second.y0 += half;
    else second.z0 += half;
    stack.push(first, second);
  }
}

/**
 * Produces the final, non-overlapping material volumes for a layered sphere.
 *
 * The old pipeline walked and filled the same solid volume once per layer
 * (outer crust, subsoil, mantle, core), so deep blocks were written up to four
 * times. This traversal classifies an octree node directly into its final
 * material whenever its distance bounds fit one band. Boundary nodes retain
 * the same adaptive approximation used by sphereVolumesInChunk.
 */
export function* layeredSphereVolumesInChunk(
  layers: readonly MaterialLayer[],
  center: { x: number; y: number; z: number },
  chunkX: number,
  chunkZ: number,
): Generator<MaterialVolume> {
  if (layers.length === 0) return;
  const ordered = [...layers].sort((a, b) => b.radius - a.radius);
  const outerRadius = ordered[0]!.radius;
  let size = 1;
  while (size < outerRadius * 2) size *= 2;
  const stack: Rect[] = [{
    x0: chunkX * 16 - center.x,
    y0: -size / 2,
    z0: chunkZ * 16 - center.z,
    sx: 16,
    sy: size,
    sz: 16,
  }];
  while (stack.length) {
    const rect = stack.pop()!;
    const bounds = rectDistanceBounds(rect);
    if (bounds.min2 > outerRadius * outerRadius) continue;

    let deepestIntersecting = -1;
    let deepestContaining = -1;
    for (let i = 0; i < ordered.length; i++) {
      const radius2 = ordered[i]!.radius * ordered[i]!.radius;
      if (bounds.min2 <= radius2) deepestIntersecting = i;
      if (bounds.max2 <= radius2) deepestContaining = i;
    }
    const largest = Math.max(rect.sx, rect.sy, rect.sz);
    const target = ordered[Math.max(0, deepestIntersecting)]!;
    const uniform = deepestContaining === deepestIntersecting && deepestContaining >= 0;
    if (uniform || largest <= target.leafSize) {
      yield {
        from: { x: center.x + rect.x0, y: center.y + rect.y0, z: center.z + rect.z0 },
        to: { x: center.x + rect.x0 + rect.sx - 1, y: center.y + rect.y0 + rect.sy - 1, z: center.z + rect.z0 + rect.sz - 1 },
        blockId: target.blockId,
      };
      continue;
    }
    const axis: "sx" | "sy" | "sz" = rect.sy > rect.sx && rect.sy >= rect.sz
      ? "sy" : rect.sz > rect.sx && rect.sz > rect.sy ? "sz" : "sx";
    const half = rect[axis] / 2;
    const first = { ...rect, [axis]: half };
    const second = { ...first };
    if (axis === "sx") second.x0 += half;
    else if (axis === "sy") second.y0 += half;
    else second.z0 += half;
    stack.push(first, second);
  }
}
