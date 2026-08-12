import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import AdmZip from "adm-zip";
import { MinecraftBlockTypes, MinecraftEntityTypes, MinecraftItemTypes } from "@minecraft/vanilla-data";

const root = process.cwd();
const addonPath = path.join(root, "dist", "PlanetCraft.mcaddon");
const zip = new AdmZip(addonPath);
const names = new Set(zip.getEntries().map((entry) => entry.entryName.replace(/\\/g, "/")));
const required = [
  "PlanetCraft_BP/manifest.json",
  "PlanetCraft_BP/scripts/main.js",
  "PlanetCraft_BP/items/star_map.json",
  "PlanetCraft_RP/manifest.json",
  "PlanetCraft_RP/textures/item_texture.json",
  "PlanetCraft_RP/textures/environment/overworld_cubemap/cubemap_0.png",
  "PlanetCraft_RP/textures/environment/overworld_cubemap/cubemap_5.png",
  "PlanetCraft_BP/blocks/stable_sand.json",
  "PlanetCraft_BP/entities/space_skybox.json",
  "PlanetCraft_RP/cubemaps/space.json",
  "PlanetCraft_RP/entity/space_skybox.entity.json",
  "PlanetCraft_RP/materials/space_skybox.material",
  "PlanetCraft_RP/models/entity/space_skybox.geo.json",
  "PlanetCraft_RP/textures/entity/space_skybox.png",
  "PlanetCraft_RP/biomes/plains.client_biome.json",
];
for (const entry of required) {
  if (!names.has(entry)) throw new Error(`Import archive is missing ${entry}`);
}

const jsonEntry = (name) => JSON.parse(zip.readAsText(name));
const behavior = jsonEntry("PlanetCraft_BP/manifest.json");
const resources = jsonEntry("PlanetCraft_RP/manifest.json");
const resourceDependency = behavior.dependencies.find((dependency) => dependency.uuid === resources.header.uuid);
if (!resourceDependency) throw new Error("Behavior manifest does not depend on the bundled resource pack UUID.");
if (behavior.modules.find((module) => module.type === "script")?.entry !== "scripts/main.js") {
  throw new Error("Behavior manifest script entry does not match the packaged bundle.");
}
for (const entry of zip.getEntries()) {
  if (entry.entryName.endsWith(".json")) JSON.parse(entry.getData().toString("utf8"));
}

const blockSources = ["src/layout.ts", "src/palettes.ts", "src/structures.ts", "src/generator.ts"];
const source = blockSources.map((file) => readFileSync(path.join(root, file), "utf8")).join("\n");
const referenced = new Set(source.match(/minecraft:[a-z0-9_]+/g) ?? []);
const vanillaBlocks = new Set(Object.values(MinecraftBlockTypes));
const vanillaEntities = new Set(Object.values(MinecraftEntityTypes));
const vanillaItems = new Set(Object.values(MinecraftItemTypes));
const componentIds = new Set(["minecraft:inventory"]);
const invalid = [...referenced].filter((id) => !vanillaBlocks.has(id) && !vanillaEntities.has(id) && !vanillaItems.has(id) && !componentIds.has(id));
if (invalid.length) throw new Error(`Unknown Minecraft content IDs: ${invalid.join(", ")}`);

console.log(`Import audit passed: ${names.size} archive entries, ${referenced.size} current vanilla content IDs, linked pack UUIDs, and valid script entry.`);
