import {
  CELL_JITTER, CELL_SPACING, METEOR_CHANCE, METEOR_RADII,
  PLANET_MAX_Y, PLANET_MIN_Y, PLANET_RADIUS, STRUCTURE_CHANCE,
  STRUCTURE_MAX_Y, STRUCTURE_MIN_Y,
} from "./config.js";
import { hash32, Random } from "./random.js";
import type { BodyPlan, MeteorPlan, Vec3 } from "./types.js";

export const DEEPSLATE_ORES = [
  "minecraft:deepslate_coal_ore", "minecraft:deepslate_iron_ore",
  "minecraft:deepslate_copper_ore", "minecraft:deepslate_gold_ore",
  "minecraft:deepslate_redstone_ore", "minecraft:deepslate_emerald_ore",
  "minecraft:deepslate_lapis_ore", "minecraft:deepslate_diamond_ore",
] as const;

function meteorFor(random: Random, center: Vec3): MeteorPlan | null {
  if (random.next() > METEOR_CHANCE) return null;
  const radius = random.pick(METEOR_RADII);
  const angle = random.next() * Math.PI * 2;
  const distance = PLANET_RADIUS + 70 + random.int(0, 50);
  return {
    radius,
    ore: random.pick(DEEPSLATE_ORES),
    center: {
      x: Math.round(center.x + Math.cos(angle) * distance),
      y: Math.max(-48 + radius, Math.min(304 - radius, center.y + random.int(-90, 90))),
      z: Math.round(center.z + Math.sin(angle) * distance),
    },
  };
}

export function planCell(seed: number, cellX: number, cellZ: number): BodyPlan {
  const random = new Random(hash32(seed, cellX, cellZ));
  const kind = random.next() < STRUCTURE_CHANCE ? "structure" : "biome";
  const center = {
    x: cellX * CELL_SPACING + random.int(-CELL_JITTER, CELL_JITTER),
    y: kind === "structure"
      ? random.int(STRUCTURE_MIN_Y, STRUCTURE_MAX_Y)
      : random.int(PLANET_MIN_Y, PLANET_MAX_Y),
    z: cellZ * CELL_SPACING + random.int(-CELL_JITTER, CELL_JITTER),
  };
  return {
    key: `${cellX},${cellZ}`,
    cellX,
    cellZ,
    center,
    radius: PLANET_RADIUS,
    kind,
    themeIndex: random.int(0, 0x7fffffff),
    meteor: meteorFor(random, center),
  };
}

export function cellAt(x: number, z: number): { cellX: number; cellZ: number } {
  return { cellX: Math.round(x / CELL_SPACING) || 0, cellZ: Math.round(z / CELL_SPACING) || 0 };
}

export function surfaceGap(a: BodyPlan, b: BodyPlan): number {
  const dx = a.center.x - b.center.x;
  const dy = a.center.y - b.center.y;
  const dz = a.center.z - b.center.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - a.radius - b.radius;
}
