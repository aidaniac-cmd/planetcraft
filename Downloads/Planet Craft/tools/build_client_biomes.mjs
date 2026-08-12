import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { MinecraftBiomeTypes } from "@minecraft/vanilla-data";

const output = path.join(process.cwd(), "packs", "resource", "biomes");
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
for (const identifier of Object.values(MinecraftBiomeTypes)) {
  const name = identifier.split(":")[1];
  const biome = {
    format_version: "1.21.130",
    "minecraft:client_biome": {
      description: { identifier },
      components: {
        "minecraft:cubemap_identifier": { cubemap_identifier: "planetcraft:space" },
        "minecraft:sky_color": { sky_color: "#02030A" },
        "minecraft:fog_appearance": { fog_identifier: "planetcraft:space" }
      }
    }
  };
  writeFileSync(path.join(output, `${name}.client_biome.json`), `${JSON.stringify(biome, null, 2)}\n`);
}
console.log(`Generated ${Object.keys(MinecraftBiomeTypes).length} Overworld sky mappings.`);
