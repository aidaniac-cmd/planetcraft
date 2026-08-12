import { BlockVolume, ItemStack, type Dimension, type Vector3, world } from "@minecraft/server";
import { fillBox, fillBoxChunk } from "./spheres.js";

function box(dimension: Dimension, center: Vector3, a: Vector3, b: Vector3, block: string): void {
  fillBox(dimension,
    { x: center.x + a.x, y: center.y + a.y, z: center.z + a.z },
    { x: center.x + b.x, y: center.y + b.y, z: center.z + b.z }, block);
}

function stronghold(d: Dimension, c: Vector3): void {
  box(d, c, { x: -42, y: -20, z: -42 }, { x: 42, y: 22, z: 42 }, "minecraft:air");
  box(d, c, { x: -42, y: -21, z: -42 }, { x: 42, y: -20, z: 42 }, "minecraft:stone_bricks");
  box(d, c, { x: -5, y: -19, z: -42 }, { x: 5, y: -12, z: 42 }, "minecraft:mossy_stone_bricks");
  box(d, c, { x: -42, y: -19, z: -5 }, { x: 42, y: -12, z: 5 }, "minecraft:cracked_stone_bricks");
  box(d, c, { x: -18, y: -19, z: -18 }, { x: 18, y: -18, z: 18 }, "minecraft:stone_bricks");
  box(d, c, { x: -8, y: -17, z: -8 }, { x: 8, y: -17, z: 8 }, "minecraft:end_portal_frame");
  box(d, c, { x: -5, y: -17, z: -5 }, { x: 5, y: -17, z: 5 }, "minecraft:lava");
}

function mineshaft(d: Dimension, c: Vector3): void {
  box(d, c, { x: -48, y: -22, z: -48 }, { x: 48, y: 24, z: 48 }, "minecraft:air");
  for (let y = -18; y <= 18; y += 12) {
    box(d, c, { x: -48, y, z: -3 }, { x: 48, y: y + 5, z: 3 }, "minecraft:air");
    box(d, c, { x: -3, y, z: -48 }, { x: 3, y: y + 5, z: 48 }, "minecraft:air");
    for (let p = -42; p <= 42; p += 12) {
      box(d, c, { x: p, y, z: -4 }, { x: p + 1, y: y + 6, z: 4 }, "minecraft:oak_log");
      box(d, c, { x: -4, y, z: p }, { x: 4, y: y + 6, z: p + 1 }, "minecraft:oak_log");
    }
  }
  box(d, c, { x: -48, y: -23, z: -2 }, { x: 48, y: -23, z: 2 }, "minecraft:oak_planks");
  box(d, c, { x: -2, y: -23, z: -48 }, { x: 2, y: -23, z: 48 }, "minecraft:oak_planks");
}

function trialChambers(d: Dimension, c: Vector3): void {
  box(d, c, { x: -44, y: -24, z: -44 }, { x: 44, y: 24, z: 44 }, "minecraft:air");
  box(d, c, { x: -44, y: -25, z: -44 }, { x: 44, y: -24, z: 44 }, "minecraft:polished_tuff");
  for (const p of [-36, -12, 12, 36]) {
    box(d, c, { x: p, y: -23, z: -44 }, { x: p + 2, y: 20, z: 44 }, "minecraft:tuff_bricks");
    box(d, c, { x: -44, y: -23, z: p }, { x: 44, y: 20, z: p + 2 }, "minecraft:chiseled_tuff");
  }
  box(d, c, { x: -8, y: -23, z: -8 }, { x: 8, y: -22, z: 8 }, "minecraft:oxidized_copper");
  box(d, c, { x: -1, y: -21, z: -1 }, { x: 1, y: -19, z: 1 }, "minecraft:trial_spawner");
  for (const p of [-30, 30]) for (const q of [-30, 30]) {
    box(d, c, { x: p, y: -20, z: q }, { x: p + 2, y: -18, z: q + 2 }, "minecraft:copper_bulb");
  }
}

function deepDark(d: Dimension, c: Vector3): void {
  box(d, c, { x: -52, y: -26, z: -52 }, { x: 52, y: 28, z: 52 }, "minecraft:air");
  box(d, c, { x: -52, y: -27, z: -52 }, { x: 52, y: -24, z: 52 }, "minecraft:sculk");
  box(d, c, { x: -20, y: -23, z: -3 }, { x: 20, y: 20, z: 3 }, "minecraft:reinforced_deepslate");
  box(d, c, { x: -14, y: -17, z: -4 }, { x: 14, y: 15, z: 4 }, "minecraft:air");
  for (const p of [-38, -18, 18, 38]) for (const q of [-38, -18, 18, 38]) {
    box(d, c, { x: p, y: -23, z: q }, { x: p + 1, y: -20, z: q + 1 }, "minecraft:sculk_catalyst");
  }
}

function customStructure(dimension: Dimension, center: Vector3, id: string): void {
  const structure = world.structureManager.get(id);
  if (!structure) return;
  const { x, y, z } = structure.size;
  if (x > 100 || y > 70 || z > 100) return;
  try {
    world.structureManager.place(structure, dimension, {
      x: Math.floor(center.x - x / 2),
      y: Math.floor(center.y - y / 2),
      z: Math.floor(center.z - z / 2),
    }, { includeBlocks: true, includeEntities: true, integrity: 1 });
  } catch { /* incompatible pack structure falls back to its protected chamber */ }
}

export function buildStructureInterior(dimension: Dimension, center: Vector3, structureId: string): void {
  if (structureId === "planetcraft:stronghold") stronghold(dimension, center);
  else if (structureId === "planetcraft:mineshaft") mineshaft(dimension, center);
  else if (structureId === "planetcraft:trial_chambers") trialChambers(dimension, center);
  else if (structureId === "planetcraft:deep_dark") deepDark(dimension, center);
  else customStructure(dimension, center, structureId);
}

export function structureShell(structureId: string): string {
  if (structureId.includes("stronghold")) return "minecraft:stone_bricks";
  if (structureId.includes("mineshaft")) return "minecraft:deepslate";
  if (structureId.includes("trial")) return "minecraft:tuff_bricks";
  if (structureId.includes("deep_dark")) return "minecraft:sculk";
  return "minecraft:deepslate_tiles";
}

export function buildStructureInteriorChunk(
  dimension: Dimension,
  center: Vector3,
  structureId: string,
  chunkX: number,
  chunkZ: number,
): void {
  const f = (a: Vector3, b: Vector3, block: string) => fillBoxChunk(
    dimension,
    { x: center.x + a.x, y: center.y + a.y, z: center.z + a.z },
    { x: center.x + b.x, y: center.y + b.y, z: center.z + b.z },
    block, chunkX, chunkZ,
  );
  const inChunk = (p: Vector3) => Math.floor(p.x / 16) === chunkX && Math.floor(p.z / 16) === chunkZ;
  const lootChest = (offset: Vector3, items: ReadonlyArray<readonly [string, number]>) => {
    const location = { x: center.x + offset.x, y: center.y + offset.y, z: center.z + offset.z };
    if (!inChunk(location)) return;
    try {
      const block = dimension.getBlock(location);
      block?.setType("minecraft:chest");
      const inventory = block?.getComponent("minecraft:inventory");
      for (const [item, amount] of items) inventory?.container?.addItem(new ItemStack(item, amount));
    } catch { /* optional loot should not halt terrain generation */ }
  };
  const spawn = (offset: Vector3, types: readonly string[]) => {
    const location = { x: center.x + offset.x, y: center.y + offset.y, z: center.z + offset.z };
    if (!inChunk(location)) return;
    for (let i = 0; i < types.length; i++) {
      try { dimension.spawnEntity(types[i] as never, { x: location.x + i, y: location.y, z: location.z }); } catch { /* optional encounter */ }
    }
  };

  f({ x: -52, y: -28, z: -52 }, { x: 52, y: 30, z: 52 }, "minecraft:air");
  if (structureId.includes("stronghold")) {
    f({ x: -52, y: -29, z: -52 }, { x: 52, y: -27, z: 52 }, "minecraft:stone_bricks");
    f({ x: -5, y: -26, z: -52 }, { x: 5, y: -19, z: 52 }, "minecraft:mossy_stone_bricks");
    f({ x: -52, y: -26, z: -5 }, { x: 52, y: -19, z: 5 }, "minecraft:cracked_stone_bricks");
    f({ x: -18, y: -26, z: -18 }, { x: 18, y: -25, z: 18 }, "minecraft:stone_bricks");
    f({ x: -3, y: -24, z: -3 }, { x: 3, y: -24, z: -3 }, "minecraft:end_portal_frame");
    f({ x: -3, y: -24, z: 3 }, { x: 3, y: -24, z: 3 }, "minecraft:end_portal_frame");
    f({ x: -3, y: -24, z: -2 }, { x: -3, y: -24, z: 2 }, "minecraft:end_portal_frame");
    f({ x: 3, y: -24, z: -2 }, { x: 3, y: -24, z: 2 }, "minecraft:end_portal_frame");
    f({ x: -2, y: -24, z: -2 }, { x: 2, y: -24, z: 2 }, "minecraft:lava");
    lootChest({ x: 14, y: -25, z: 14 }, [["minecraft:bread", 5], ["minecraft:iron_ingot", 6], ["minecraft:ender_pearl", 2], ["minecraft:diamond", 1]]);
    spawn({ x: 8, y: -25, z: 8 }, ["minecraft:silverfish", "minecraft:silverfish", "minecraft:zombie"]);
  } else if (structureId.includes("mineshaft")) {
    for (let y = -24; y <= 18; y += 12) {
      f({ x: -52, y, z: -3 }, { x: 52, y: y + 5, z: 3 }, "minecraft:air");
      f({ x: -3, y, z: -52 }, { x: 3, y: y + 5, z: 52 }, "minecraft:air");
      for (let p = -48; p <= 48; p += 12) {
        f({ x: p, y, z: -4 }, { x: p + 1, y: y + 6, z: 4 }, "minecraft:oak_log");
        f({ x: -4, y, z: p }, { x: 4, y: y + 6, z: p + 1 }, "minecraft:oak_log");
      }
    }
    f({ x: -52, y: -29, z: -2 }, { x: 52, y: -27, z: 2 }, "minecraft:oak_planks");
    f({ x: -2, y: -29, z: -52 }, { x: 2, y: -27, z: 52 }, "minecraft:oak_planks");
    f({ x: -52, y: -26, z: 0 }, { x: 52, y: -26, z: 0 }, "minecraft:rail");
    f({ x: 0, y: -26, z: -52 }, { x: 0, y: -26, z: 52 }, "minecraft:rail");
    f({ x: 10, y: -20, z: 10 }, { x: 14, y: -17, z: 14 }, "minecraft:web");
    lootChest({ x: 18, y: -26, z: 1 }, [["minecraft:torch", 16], ["minecraft:coal", 12], ["minecraft:iron_ingot", 5], ["minecraft:gold_ingot", 3]]);
    spawn({ x: 12, y: -25, z: 12 }, ["minecraft:cave_spider", "minecraft:cave_spider", "minecraft:skeleton"]);
  } else if (structureId.includes("trial")) {
    f({ x: -52, y: -29, z: -52 }, { x: 52, y: -27, z: 52 }, "minecraft:polished_tuff");
    for (const p of [-42, -14, 14, 42]) {
      f({ x: p, y: -26, z: -52 }, { x: p + 2, y: 24, z: 52 }, "minecraft:tuff_bricks");
      f({ x: -52, y: -26, z: p }, { x: 52, y: 24, z: p + 2 }, "minecraft:chiseled_tuff");
    }
    f({ x: -10, y: -26, z: -10 }, { x: 10, y: -25, z: 10 }, "minecraft:oxidized_copper");
    f({ x: -1, y: -24, z: -1 }, { x: 1, y: -22, z: 1 }, "minecraft:trial_spawner");
    f({ x: 12, y: -25, z: 12 }, { x: 12, y: -24, z: 12 }, "minecraft:vault");
    f({ x: -12, y: -25, z: -12 }, { x: -12, y: -24, z: -12 }, "minecraft:copper_bulb");
    lootChest({ x: 16, y: -25, z: -16 }, [["minecraft:trial_key", 2], ["minecraft:gold_ingot", 8], ["minecraft:arrow", 24], ["minecraft:diamond", 2]]);
    spawn({ x: 8, y: -24, z: 8 }, ["minecraft:breeze", "minecraft:stray", "minecraft:zombie"]);
  } else if (structureId.includes("deep_dark")) {
    f({ x: -52, y: -29, z: -52 }, { x: 52, y: -26, z: 52 }, "minecraft:sculk");
    f({ x: -20, y: -25, z: -3 }, { x: 20, y: 22, z: 3 }, "minecraft:reinforced_deepslate");
    f({ x: -14, y: -19, z: -4 }, { x: 14, y: 17, z: 4 }, "minecraft:air");
    f({ x: -40, y: -25, z: -2 }, { x: 40, y: -24, z: 2 }, "minecraft:sculk");
    f({ x: -2, y: -25, z: -40 }, { x: 2, y: -24, z: 40 }, "minecraft:sculk");
    f({ x: 10, y: -23, z: 10 }, { x: 10, y: -22, z: 10 }, "minecraft:sculk_shrieker");
    f({ x: -10, y: -23, z: -10 }, { x: -10, y: -22, z: -10 }, "minecraft:sculk_sensor");
    lootChest({ x: 18, y: -23, z: 18 }, [["minecraft:echo_shard", 5], ["minecraft:disc_fragment_5", 4], ["minecraft:diamond", 3], ["minecraft:golden_apple", 1]]);
    spawn({ x: 22, y: -23, z: 22 }, ["minecraft:warden"]);
  } else {
    // Other packs' structure planets get a protected chamber. Direct placement is
    // performed once from the center chunk after the shell slice exists.
    f({ x: -48, y: -26, z: -48 }, { x: 48, y: -25, z: 48 }, "minecraft:deepslate_tiles");
    if (Math.floor(center.x / 16) === chunkX && Math.floor(center.z / 16) === chunkZ) customStructure(dimension, center, structureId);
  }
}
