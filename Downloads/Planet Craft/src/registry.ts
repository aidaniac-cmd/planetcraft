import { BiomeTypes, world } from "@minecraft/server";
import { paletteFor } from "./palettes.js";
import type { BiomePalette } from "./types.js";

const VANILLA_STRUCTURE_THEMES = ["stronghold", "mineshaft", "trial_chambers", "deep_dark"] as const;

export class ContentRegistry {
  readonly biomes = new Map<string, BiomePalette>();
  readonly structures: string[] = [];
  private biomeValues: Array<[string, BiomePalette]> = [];

  refresh(): void {
    this.biomes.clear();
    for (const biome of BiomeTypes.getAll()) this.biomes.set(biome.id, paletteFor(biome.id));
    if (this.biomes.size === 0) this.biomes.set("minecraft:plains", paletteFor("minecraft:plains"));
    this.biomeValues = [...this.biomes.entries()];

    this.structures.length = 0;
    this.structures.push(...VANILLA_STRUCTURE_THEMES.map((id) => `planetcraft:${id}`));
    for (const id of world.structureManager.getPackStructureIds()) {
      if (!id.startsWith("planetcraft:")) this.structures.push(id);
    }
  }

  biomeAt(index: number): [string, BiomePalette] {
    return this.biomeValues[index % this.biomeValues.length]!;
  }

  structureAt(index: number): string {
    return this.structures[index % this.structures.length]!;
  }
}
