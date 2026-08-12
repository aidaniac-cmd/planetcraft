import { hashString } from "./random.js";
import type { BiomePalette } from "./types.js";

export const PALETTES: readonly BiomePalette[] = [
  { name: "lush", match: /plains|forest|meadow|grove|river|swamp|jungle|cherry/, crust: "minecraft:grass_block", subsoil: "minecraft:dirt", mantle: "minecraft:stone", core: "minecraft:deepslate", accent: "minecraft:moss_block" },
  { name: "desert", match: /desert|beach/, crust: "planetcraft:stable_sand", subsoil: "minecraft:sandstone", mantle: "minecraft:stone", core: "minecraft:deepslate", accent: "minecraft:smooth_sandstone" },
  { name: "badlands", match: /badlands|mesa/, crust: "planetcraft:stable_red_sand", subsoil: "minecraft:orange_terracotta", mantle: "minecraft:hardened_clay", core: "minecraft:deepslate", accent: "minecraft:red_sandstone" },
  { name: "frozen", match: /snow|frozen|ice|cold|taiga/, crust: "minecraft:snow", subsoil: "minecraft:packed_ice", mantle: "minecraft:stone", core: "minecraft:deepslate", accent: "minecraft:blue_ice" },
  { name: "ocean", match: /ocean/, crust: "minecraft:prismarine", subsoil: "minecraft:dark_prismarine", mantle: "minecraft:stone", core: "minecraft:deepslate", accent: "minecraft:sea_lantern" },
  { name: "mushroom", match: /mushroom/, crust: "minecraft:mycelium", subsoil: "minecraft:dirt", mantle: "minecraft:stone", core: "minecraft:deepslate", accent: "minecraft:red_mushroom_block" },
  { name: "nether", match: /nether|crimson|warped|soul|basalt/, crust: "minecraft:netherrack", subsoil: "minecraft:basalt", mantle: "minecraft:blackstone", core: "minecraft:deepslate", accent: "minecraft:shroomlight" },
  { name: "end", match: /\bend\b/, crust: "minecraft:end_stone", subsoil: "minecraft:end_bricks", mantle: "minecraft:purpur_block", core: "minecraft:obsidian", accent: "minecraft:crying_obsidian" },
  { name: "deep_dark", match: /deep.?dark|warden|sculk/, crust: "minecraft:sculk", subsoil: "minecraft:deepslate_tiles", mantle: "minecraft:deepslate", core: "minecraft:reinforced_deepslate", accent: "minecraft:sculk_catalyst" },
  { name: "cavern", match: /cave|cavern|dripstone|lush_caves|sulfur/, crust: "minecraft:tuff", subsoil: "minecraft:calcite", mantle: "minecraft:stone", core: "minecraft:deepslate", accent: "minecraft:amethyst_block" },
];

export function paletteFor(biomeId: string): BiomePalette {
  const direct = PALETTES.find((palette) => palette.match.test(biomeId));
  return direct ?? PALETTES[hashString(biomeId) % PALETTES.length]!;
}
