import { system, world, type Entity, type Player } from "@minecraft/server";
import { SEED_KEY, SPACE_DIMENSION } from "./config.js";
import { ContentRegistry } from "./registry.js";
import { PlanetGenerator } from "./generator.js";

let generator: PlanetGenerator | undefined;
const registry = new ContentRegistry();
const playerSkies = new Map<string, Entity>();

system.beforeEvents.startup.subscribe(({ dimensionRegistry }) => {
  dimensionRegistry.registerCustomDimension(SPACE_DIMENSION);
});

function seed(): number {
  const saved = world.getDynamicProperty(SEED_KEY);
  if (typeof saved === "number") return saved;
  const created = Math.floor(Math.random() * 0x7fffffff) || 1;
  world.setDynamicProperty(SEED_KEY, created);
  return created;
}

function ensureGenerator(): PlanetGenerator {
  if (!generator) {
    registry.refresh();
    generator = new PlanetGenerator(seed(), registry);
  }
  return generator;
}

function ensureSky(player: Player): void {
  let sky = playerSkies.get(player.id);
  if (!sky?.isValid || sky.dimension.id !== SPACE_DIMENSION) {
    try {
      sky = player.dimension.spawnEntity("planetcraft:space_skybox" as never, player.location);
      playerSkies.set(player.id, sky);
    } catch { return; }
  }
  try { sky.teleport(player.location, { dimension: player.dimension }); } catch { /* retry next update */ }
}

function useStarMap(player: Player): void {
  const inSpace = player.dimension.id === SPACE_DIMENSION;
  if (inSpace) {
    const activeGenerator = ensureGenerator();
    activeGenerator.scanAround(player, 20, true);
    player.sendMessage(`§8[Planet Craft] §7Performance: ${activeGenerator.performanceSummary()}`);
    player.sendMessage("§8[Planet Craft] §bLocal void sector scanned and queued.");
  } else {
    ensureGenerator().prepareEntry(player);
    try { player.runCommand("fog @s push planetcraft:space planetcraft_space"); } catch { /* cosmetic fallback */ }
    player.sendMessage(`§8[Planet Craft] §bEntering a universe built from ${registry.biomes.size} registered biomes.`);
  }
}

world.afterEvents.worldLoad.subscribe(() => {
  ensureGenerator();
  world.sendMessage("§5§lPlanet Craft §r§7online. Players are routing directly into the void.");
});

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  system.runTimeout(() => {
    if (initialSpawn) {
      try { player.runCommand("give @s planetcraft:star_map 1"); } catch { /* inventory may be full */ }
    }
    if (initialSpawn || !player.hasTag("planetcraft:launched") || player.dimension.id !== SPACE_DIMENSION) {
      ensureGenerator().prepareEntry(player);
      try { player.runCommand("fog @s push planetcraft:space planetcraft_space"); } catch { /* cosmetic fallback */ }
    }
    player.sendMessage("§5§lPlanet Craft §r§7The playable universe is pure void. Your Star Map scans nearby sectors.");
  }, 2);
});

world.afterEvents.playerDimensionChange.subscribe(({ player, fromDimension, fromLocation, toDimension }) => {
  if (!player.hasTag("planetcraft:launched") || toDimension.id === SPACE_DIMENSION) return;
  if (fromDimension.id === SPACE_DIMENSION) {
    system.run(() => {
      player.teleport(fromLocation, { dimension: world.getDimension(SPACE_DIMENSION) });
      player.sendMessage("§8[Planet Craft] §7No terrestrial dimension exists in this universe.");
    });
  } else {
    system.run(() => ensureGenerator().prepareEntry(player));
  }
});

world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
  if (itemStack.typeId === "planetcraft:star_map") useStarMap(source);
});

world.afterEvents.playerPlaceBlock.subscribe(({ block }) => {
  if (block.typeId === "minecraft:sand") block.setType("planetcraft:stable_sand");
  else if (block.typeId === "minecraft:red_sand") block.setType("planetcraft:stable_red_sand");
});

system.runInterval(() => {
  if (!generator) return;
  const online = new Set<string>();
  for (const player of world.getPlayers()) {
    if (player.dimension.id !== SPACE_DIMENSION) continue;
    online.add(player.id);
    ensureSky(player);
    generator.scanAround(player, 20);
  }
  for (const [playerId, sky] of playerSkies) {
    if (online.has(playerId)) continue;
    try { if (sky.isValid) sky.remove(); } catch { /* already unloaded */ }
    playerSkies.delete(playerId);
  }
}, 10);
