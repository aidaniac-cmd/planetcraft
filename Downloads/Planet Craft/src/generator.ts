import { system, type Dimension, type Player, world } from "@minecraft/server";
import {
  FILL_LEAF_SIZE, FULL_DETAIL_RADIUS_CHUNKS, MAX_BLOCKS_WRITTEN_PER_TICK,
  MAX_CHUNKS_STARTED_PER_TICK, MAX_FILL_OPERATIONS_PER_TICK,
  MAX_GENERATION_MILLISECONDS_PER_TICK, PLANET_RADIUS, SPACE_DIMENSION,
} from "./config.js";
import { chunkIntersectsCircle } from "./geometry.js";
import { cellAt, planCell } from "./layout.js";
import { hash32, hashString, Random } from "./random.js";
import { ContentRegistry } from "./registry.js";
import { fillBoxChunk, fillLayeredSphereChunk, fillSphereChunk, type FillObserver } from "./spheres.js";
import { buildStructureInteriorChunk, structureShell } from "./structures.js";
import type { BiomePalette, BodyPlan } from "./types.js";
import { GenerationBudget, GenerationMetrics } from "./performance.js";
import { PriorityQueue } from "./priority-queue.js";

interface ChunkJob {
  key: string;
  plan: BodyPlan;
  chunkX: number;
  chunkZ: number;
  loadAttempts: number;
  stage: "terrain" | "features";
  priority: number;
}
type BodyChunkJob = ChunkJob;

const ORES = [
  "minecraft:coal_ore", "minecraft:iron_ore", "minecraft:copper_ore", "minecraft:gold_ore",
  "minecraft:redstone_ore", "minecraft:lapis_ore", "minecraft:diamond_ore",
] as const;
const DEEPSLATE_ORES = [
  "minecraft:deepslate_coal_ore", "minecraft:deepslate_iron_ore", "minecraft:deepslate_copper_ore",
  "minecraft:deepslate_gold_ore", "minecraft:deepslate_redstone_ore", "minecraft:deepslate_lapis_ore",
  "minecraft:deepslate_diamond_ore",
] as const;

function encoded(value: number): string {
  return value < 0 ? `n${-value}` : `p${value}`;
}

function legacyChunkProperty(job: ChunkJob): string {
  return `planetcraft:c4_body_${encoded(job.plan.cellX)}_${encoded(job.plan.cellZ)}_${encoded(job.chunkX)}_${encoded(job.chunkZ)}`;
}

function chunkProperty(job: ChunkJob, stage = job.stage): string {
  return `planetcraft:c5_${stage}_${encoded(job.plan.cellX)}_${encoded(job.plan.cellZ)}_${encoded(job.chunkX)}_${encoded(job.chunkZ)}`;
}

function bodyIntersects(plan: BodyPlan, chunkX: number, chunkZ: number): boolean {
  return chunkIntersectsCircle(chunkX, chunkZ, plan.center.x, plan.center.z, plan.radius + 4);
}

function meteorIntersects(plan: BodyPlan, chunkX: number, chunkZ: number): boolean {
  return !!plan.meteor && chunkIntersectsCircle(chunkX, chunkZ, plan.meteor.center.x, plan.meteor.center.z, plan.meteor.radius + 2);
}

function sphereSliceBlockCount(plan: BodyPlan, chunkX: number, chunkZ: number): number {
  const minX = chunkX * 16;
  const minZ = chunkZ * 16;
  const radius2 = plan.radius * plan.radius;
  let blocks = 0;
  for (let x = minX; x < minX + 16; x++) for (let z = minZ; z < minZ + 16; z++) {
    const dx = x - plan.center.x;
    const dz = z - plan.center.z;
    const vertical2 = radius2 - dx * dx - dz * dz;
    if (vertical2 >= 0) blocks += Math.floor(Math.sqrt(vertical2)) * 2 + 1;
  }
  return blocks;
}

function* addOreProgression(dimension: Dimension, plan: BodyPlan, chunkX: number, chunkZ: number, observer: FillObserver): Generator<void, void, void> {
  const random = new Random(hash32(plan.themeIndex, chunkX, chunkZ, 0x0ae5));
  const minX = chunkX * 16;
  const minZ = chunkZ * 16;
  for (let i = 0; i < 12; i++) {
    const center = {
      x: minX + random.int(2, 13),
      y: plan.center.y + random.int(-92, 92),
      z: minZ + random.int(2, 13),
    };
    const dx = center.x - plan.center.x;
    const dy = center.y - plan.center.y;
    const dz = center.z - plan.center.z;
    if (dx * dx + dy * dy + dz * dz > 104 * 104) continue;
    const index = random.int(0, ORES.length - 1);
    const ore = center.y < plan.center.y - 24 ? DEEPSLATE_ORES[index]! : ORES[index]!;
    yield* fillSphereChunk(dimension, center, random.int(1, 2), ore, chunkX, chunkZ, 1, observer);
  }
}

function surfaceY(plan: BodyPlan, x: number, z: number): number | null {
  const dx = x - plan.center.x;
  const dz = z - plan.center.z;
  const horizontal2 = dx * dx + dz * dz;
  if (horizontal2 >= plan.radius * plan.radius) return null;
  return Math.floor(plan.center.y + Math.sqrt(plan.radius * plan.radius - horizontal2));
}

function decorateBiomeChunk(dimension: Dimension, plan: BodyPlan, palette: BiomePalette, chunkX: number, chunkZ: number): void {
  const random = new Random(hash32(plan.themeIndex, chunkX, chunkZ, 0xdec0));
  const minX = chunkX * 16;
  const minZ = chunkZ * 16;
  for (let i = 0; i < 2; i++) {
    const x = minX + random.int(4, 11);
    const z = minZ + random.int(4, 11);
    const summitReserve = palette.name === "ocean" ? 9 : 7;
    if ((palette.name === "lush" || palette.name === "ocean") && Math.abs(x - plan.center.x) <= summitReserve && Math.abs(z - plan.center.z) <= summitReserve) continue;
    const y = surfaceY(plan, x, z);
    if (y === null || y < plan.center.y + 48) continue;
    if (palette.name === "lush") {
      fillBoxChunk(dimension, { x, y: y + 1, z }, { x, y: y + 5, z }, "minecraft:oak_log", chunkX, chunkZ);
      fillBoxChunk(dimension, { x: x - 2, y: y + 4, z: z - 2 }, { x: x + 2, y: y + 7, z: z + 2 }, "minecraft:oak_leaves", chunkX, chunkZ);
    } else if (palette.name === "desert" || palette.name === "badlands") {
      fillBoxChunk(dimension, { x, y: y + 1, z }, { x, y: y + random.int(2, 4), z }, "minecraft:cactus", chunkX, chunkZ);
    } else if (palette.name === "frozen") {
      fillBoxChunk(dimension, { x, y: y + 1, z }, { x, y: y + 6, z }, "minecraft:spruce_log", chunkX, chunkZ);
      fillBoxChunk(dimension, { x: x - 2, y: y + 4, z: z - 2 }, { x: x + 2, y: y + 8, z: z + 2 }, "minecraft:spruce_leaves", chunkX, chunkZ);
    } else if (palette.name === "mushroom") {
      fillBoxChunk(dimension, { x, y: y + 1, z }, { x, y: y + 4, z }, "minecraft:mushroom_stem", chunkX, chunkZ);
      fillBoxChunk(dimension, { x: x - 2, y: y + 4, z: z - 2 }, { x: x + 2, y: y + 5, z: z + 2 }, "minecraft:red_mushroom_block", chunkX, chunkZ);
    } else if (palette.name === "nether") {
      fillBoxChunk(dimension, { x, y: y + 1, z }, { x, y: y + 5, z }, "minecraft:warped_stem", chunkX, chunkZ);
      fillBoxChunk(dimension, { x: x - 2, y: y + 4, z: z - 2 }, { x: x + 2, y: y + 6, z: z + 2 }, "minecraft:warped_wart_block", chunkX, chunkZ);
    } else if (palette.name === "end") {
      fillBoxChunk(dimension, { x, y: y + 1, z }, { x, y: y + random.int(2, 5), z }, "minecraft:chorus_plant", chunkX, chunkZ);
    } else if (palette.name === "ocean") {
      fillBoxChunk(dimension, { x, y: y + 1, z }, { x, y: y + 2, z }, "minecraft:prismarine", chunkX, chunkZ);
    } else {
      fillBoxChunk(dimension, { x, y: y + 1, z }, { x, y: y + 2, z }, palette.accent, chunkX, chunkZ);
    }
  }
}

function decorateSummitLakeChunk(dimension: Dimension, plan: BodyPlan, palette: BiomePalette, chunkX: number, chunkZ: number): void {
  if (palette.name !== "lush" && palette.name !== "ocean") return;
  const x = plan.center.x;
  const z = plan.center.z;
  const waterY = plan.center.y + plan.radius;
  const radius = palette.name === "ocean" ? 6 : 4;
  const rim = palette.name === "ocean" ? "minecraft:prismarine" : palette.crust;

  // The source blocks sit on the planet's flattened summit and are surrounded
  // on all four sides. No water is placed on a curved hillside.
  fillBoxChunk(dimension, { x: x - radius, y: waterY - 1, z: z - radius }, { x: x + radius, y: waterY - 1, z: z + radius }, rim, chunkX, chunkZ);
  fillBoxChunk(dimension, { x: x - radius - 1, y: waterY, z: z - radius - 1 }, { x: x + radius + 1, y: waterY, z: z - radius - 1 }, rim, chunkX, chunkZ);
  fillBoxChunk(dimension, { x: x - radius - 1, y: waterY, z: z + radius + 1 }, { x: x + radius + 1, y: waterY, z: z + radius + 1 }, rim, chunkX, chunkZ);
  fillBoxChunk(dimension, { x: x - radius - 1, y: waterY, z: z - radius }, { x: x - radius - 1, y: waterY, z: z + radius }, rim, chunkX, chunkZ);
  fillBoxChunk(dimension, { x: x + radius + 1, y: waterY, z: z - radius }, { x: x + radius + 1, y: waterY, z: z + radius }, rim, chunkX, chunkZ);
  fillBoxChunk(dimension, { x: x - radius, y: waterY, z: z - radius }, { x: x + radius, y: waterY, z: z + radius }, "minecraft:water", chunkX, chunkZ);
  if (palette.name === "ocean") {
    fillBoxChunk(dimension, { x, y: waterY - 1, z }, { x, y: waterY - 1, z }, "minecraft:sea_lantern", chunkX, chunkZ);
  }
}

function* biomePlanetTerrainChunk(dimension: Dimension, job: BodyChunkJob, registry: ContentRegistry, observer: FillObserver): Generator<void, void, void> {
  const [, palette] = registry.biomeAt(job.plan.themeIndex);
  const r = job.plan.radius;
  yield* fillLayeredSphereChunk(dimension, job.plan.center, [
    { radius: r, blockId: palette.crust, leafSize: FILL_LEAF_SIZE },
    { radius: r - 4, blockId: palette.subsoil, leafSize: 8 },
    { radius: r - 16, blockId: palette.mantle, leafSize: 8 },
    { radius: Math.max(8, Math.round(r * 0.4375)), blockId: palette.core, leafSize: 8 },
  ], job.chunkX, job.chunkZ, observer);
}

function* biomePlanetFeaturesChunk(dimension: Dimension, job: BodyChunkJob, registry: ContentRegistry, observer: FillObserver): Generator<void, void, void> {
  const [, palette] = registry.biomeAt(job.plan.themeIndex);
  yield* addOreProgression(dimension, job.plan, job.chunkX, job.chunkZ, observer);
  decorateBiomeChunk(dimension, job.plan, palette, job.chunkX, job.chunkZ);
  decorateSummitLakeChunk(dimension, job.plan, palette, job.chunkX, job.chunkZ);
  yield;
}

function* structurePlanetTerrainChunk(dimension: Dimension, job: BodyChunkJob, registry: ContentRegistry, observer: FillObserver): Generator<void, void, void> {
  const structureId = registry.structureAt(job.plan.themeIndex);
  yield* fillLayeredSphereChunk(dimension, job.plan.center, [
    { radius: job.plan.radius, blockId: structureShell(structureId), leafSize: FILL_LEAF_SIZE },
    { radius: job.plan.radius - 8, blockId: "minecraft:deepslate", leafSize: 8 },
  ], job.chunkX, job.chunkZ, observer);
}

function* structurePlanetFeaturesChunk(dimension: Dimension, job: BodyChunkJob, registry: ContentRegistry): Generator<void, void, void> {
  const structureId = registry.structureAt(job.plan.themeIndex);
  buildStructureInteriorChunk(dimension, job.plan.center, structureId, job.chunkX, job.chunkZ);
  yield;
}

function* meteorTerrainChunk(dimension: Dimension, job: BodyChunkJob, observer: FillObserver): Generator<void, void, void> {
  const meteor = job.plan.meteor;
  if (!meteor) return;
  yield* fillSphereChunk(dimension, meteor.center, meteor.radius, "minecraft:deepslate", job.chunkX, job.chunkZ, 2, observer);
}

function* meteorFeaturesChunk(dimension: Dimension, job: BodyChunkJob, observer: FillObserver): Generator<void, void, void> {
  const meteor = job.plan.meteor;
  if (!meteor) return;
  const random = new Random(hash32(job.plan.themeIndex, job.chunkX, job.chunkZ, 0x51f15e));
  for (let i = 0; i < Math.max(3, meteor.radius); i++) {
    const r = random.int(1, meteor.radius === 16 ? 3 : 2);
    const reach = meteor.radius - r - 1;
    yield* fillSphereChunk(dimension, {
      x: meteor.center.x + random.int(-reach, reach),
      y: meteor.center.y + random.int(-reach, reach),
      z: meteor.center.z + random.int(-reach, reach),
    }, r, meteor.ore, job.chunkX, job.chunkZ, 1, observer);
  }
}

export class PlanetGenerator {
  private readonly queued = new Set<string>();
  private readonly queue = new PriorityQueue<ChunkJob>();
  private readonly entryPending = new Set<string>();
  private readonly reportedFailures = new Set<string>();
  private readonly lastScanAnchors = new Map<string, string>();
  private readonly planCache = new Map<string, BodyPlan>();
  private readonly metrics = new GenerationMetrics();
  private readonly budget = new GenerationBudget(
    MAX_FILL_OPERATIONS_PER_TICK, MAX_BLOCKS_WRITTEN_PER_TICK,
    MAX_CHUNKS_STARTED_PER_TICK, MAX_GENERATION_MILLISECONDS_PER_TICK,
  );
  private loaderChunkX: number | undefined;
  private loaderChunkZ: number | undefined;
  private loaderRadius = 0;
  private activeJobs = 0;
  private loaderChanging = false;
  private pumpScheduled = false;
  private readonly workerCount = 4;
  private static readonly offsetCache = new Map<number, ReadonlyArray<{ x: number; z: number; distance2: number }>>();

  constructor(private readonly seed: number, private readonly registry: ContentRegistry) {
    try { world.getDimension(SPACE_DIMENSION).runCommand("tickingarea remove pc_remote_loader"); } catch { /* legacy loader absent */ }
  }

  scanAround(player: Player, radius = 20, force = false): void {
    if (player.dimension.id !== SPACE_DIMENSION) return;
    const currentChunkX = Math.floor(player.location.x / 16);
    const currentChunkZ = Math.floor(player.location.z / 16);
    const scanKey = `${Math.floor(currentChunkX / 4)},${Math.floor(currentChunkZ / 4)},${radius}`;
    if (!force && this.lastScanAnchors.get(player.id) === scanKey) return;
    this.lastScanAnchors.set(player.id, scanKey);
    let offsets = PlanetGenerator.offsetCache.get(radius);
    if (!offsets) {
      const created: Array<{ x: number; z: number; distance2: number }> = [];
      for (let x = -radius; x <= radius; x++) for (let z = -radius; z <= radius; z++) created.push({ x, z, distance2: x * x + z * z });
      created.sort((a, b) => a.distance2 - b.distance2);
      offsets = created;
      PlanetGenerator.offsetCache.set(radius, offsets);
    }
    const velocity = player.getVelocity();
    for (const offset of offsets) {
      if (offset.distance2 > FULL_DETAIL_RADIUS_CHUNKS * FULL_DETAIL_RADIUS_CHUNKS) continue;
      const chunkX = currentChunkX + offset.x;
      const chunkZ = currentChunkZ + offset.z;
      const nearest = cellAt(chunkX * 16 + 8, chunkZ * 16 + 8);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const plan = this.cachedPlan(nearest.cellX + dx, nearest.cellZ + dz);
        if (bodyIntersects(plan, chunkX, chunkZ) || meteorIntersects(plan, chunkX, chunkZ)) {
          const toward = offset.x * velocity.x + offset.z * velocity.z;
          this.enqueueBody(plan, chunkX, chunkZ, offset.distance2 + Math.max(-8, Math.min(8, toward * 2)));
        }
      }
    }
  }

  private cachedPlan(cellX: number, cellZ: number): BodyPlan {
    const key = `${cellX},${cellZ}`;
    const cached = this.planCache.get(key);
    if (cached) {
      this.metrics.cacheHits++;
      return cached;
    }
    this.metrics.cacheMisses++;
    const plan = planCell(this.seed, cellX, cellZ);
    this.planCache.set(key, plan);
    if (this.planCache.size > 512) this.planCache.delete(this.planCache.keys().next().value!);
    return plan;
  }

  private enqueueBody(plan: BodyPlan, chunkX: number, chunkZ: number, priority: number): void {
    const base = { plan, chunkX, chunkZ, loadAttempts: 0, priority };
    const probe = { ...base, key: "", stage: "terrain" as const };
    if (world.getDynamicProperty(legacyChunkProperty(probe)) === true) return;
    const terrainDone = world.getDynamicProperty(chunkProperty(probe, "terrain")) === true;
    const stage = terrainDone ? "features" as const : "terrain" as const;
    const key = `body:${plan.key}@${chunkX},${chunkZ}:${stage}`;
    this.enqueueJob({ ...base, key, stage });
  }

  private enqueueJob(job: ChunkJob): void {
    const { key } = job;
    if (world.getDynamicProperty(legacyChunkProperty(job)) === true || world.getDynamicProperty(chunkProperty(job)) === true || this.queued.has(key)) return;
    this.queued.add(key);
    // Nearby feature work may run before far terrain, but geometry in the same
    // neighborhood retains priority so a player gets solid ground first.
    this.queue.push(job, job.priority + (job.stage === "features" ? 24 : 0));
    this.pump();
  }

  private pump(): void {
    if (this.loaderChanging) return;
    const area = (() => {
      try { return world.tickingAreaManager.getTickingArea("planetcraft_runtime_loader"); }
      catch { return undefined; }
    })();
    if (area?.isFullyLoaded) {
      while (this.activeJobs < this.workerCount) {
        if (!this.budget.canStartChunk(system.currentTick)) {
          this.schedulePump();
          break;
        }
        const job = this.queue.popMatching((candidate) => this.loaderCovers(candidate));
        if (!job) break;
        this.activeJobs++;
        system.runJob(this.generate(job));
      }
    }
    if (this.activeJobs > 0 || this.queue.length === 0) return;
    this.loaderChanging = true;
    this.activateLoader(this.queue.peek()!);
  }

  private schedulePump(): void {
    if (this.pumpScheduled) return;
    this.pumpScheduled = true;
    system.run(() => {
      this.pumpScheduled = false;
      this.pump();
    });
  }

  private loaderCovers(job: ChunkJob): boolean {
    return this.loaderChunkX !== undefined && this.loaderChunkZ !== undefined
      && Math.abs(job.chunkX - this.loaderChunkX) <= this.loaderRadius
      && Math.abs(job.chunkZ - this.loaderChunkZ) <= this.loaderRadius;
  }

  private activateLoader(job: ChunkJob): void {
    const dimension = world.getDimension(SPACE_DIMENSION);
    const manager = world.tickingAreaManager;
    try {
      if (manager.hasTickingArea("planetcraft_runtime_loader")) manager.removeTickingArea("planetcraft_runtime_loader");
    } catch { /* creation below will report a persistent manager failure */ }
    this.loaderChunkX = undefined;
    this.loaderChunkZ = undefined;
    this.loaderRadius = 0;

    let radius = 4;
    let options = this.loaderOptions(dimension, job, radius);
    while (radius > 0 && !manager.hasCapacity(options)) {
      radius--;
      options = this.loaderOptions(dimension, job, radius);
    }
    if (!manager.hasCapacity(options)) {
      this.retryLoader(job, "pack ticking-area capacity is unavailable");
      return;
    }
    manager.createTickingArea("planetcraft_runtime_loader", options).then(() => {
      const loaded = manager.getTickingArea("planetcraft_runtime_loader");
      if (!loaded?.isFullyLoaded) {
        this.retryLoader(job, "ticking area did not become fully loaded");
        return;
      }
      this.loaderChunkX = job.chunkX;
      this.loaderChunkZ = job.chunkZ;
      this.loaderRadius = radius;
      job.loadAttempts = 0;
      this.loaderChanging = false;
      this.pump();
    }).catch((error: unknown) => this.retryLoader(job, String(error)));
  }

  private loaderOptions(dimension: Dimension, job: ChunkJob, radius: number) {
    return {
      dimension,
      from: { x: (job.chunkX - radius) * 16, y: -64, z: (job.chunkZ - radius) * 16 },
      to: { x: (job.chunkX + radius + 1) * 16 - 1, y: 319, z: (job.chunkZ + radius + 1) * 16 - 1 },
    };
  }

  private retryLoader(job: ChunkJob, reason: string): void {
    this.loaderChunkX = undefined;
    this.loaderChunkZ = undefined;
    this.loaderRadius = 0;
    if (++job.loadAttempts <= 40) {
      this.loaderChanging = false;
      system.runTimeout(() => this.pump(), Math.min(20, job.loadAttempts));
      return;
    }
    this.queue.remove((candidate) => candidate.key === job.key);
    this.queued.delete(job.key);
    this.loaderChanging = false;
    if (!this.reportedFailures.has(job.key)) {
      this.reportedFailures.add(job.key);
      world.sendMessage(`§8[Planet Craft] §cUnable to activate chunk ${job.chunkX},${job.chunkZ}: ${reason}`);
    }
    system.run(() => this.pump());
  }

  private *generate(job: ChunkJob): Generator<void, void, void> {
    const dimension = world.getDimension(SPACE_DIMENSION);
    const startedAt = Date.now();
    const observer: FillObserver = {
      onWrite: (blocks) => {
        this.metrics.blocksWritten += blocks;
        return this.budget.recordWrite(system.currentTick, blocks);
      },
    };
    try {
      const bodyJob = job as BodyChunkJob;
      if (bodyIntersects(bodyJob.plan, job.chunkX, job.chunkZ)) {
        if (job.stage === "terrain") {
          const occupied = sphereSliceBlockCount(bodyJob.plan, job.chunkX, job.chunkZ);
          const candidates = 16 * 16 * bodyJob.plan.radius * 2;
          this.metrics.blocksEvaluated += occupied;
          this.metrics.skippedEmptyCoordinates += Math.max(0, candidates - occupied);
          if (bodyJob.plan.kind === "structure") yield* structurePlanetTerrainChunk(dimension, bodyJob, this.registry, observer);
          else yield* biomePlanetTerrainChunk(dimension, bodyJob, this.registry, observer);
        } else if (bodyJob.plan.kind === "structure") {
          yield* structurePlanetFeaturesChunk(dimension, bodyJob, this.registry);
          if (job.chunkX === Math.floor(bodyJob.plan.center.x / 16) && job.chunkZ === Math.floor(bodyJob.plan.center.z / 16)) this.metrics.structuresGenerated++;
        } else {
          yield* biomePlanetFeaturesChunk(dimension, bodyJob, this.registry, observer);
        }
      }
      if (meteorIntersects(bodyJob.plan, job.chunkX, job.chunkZ)) {
        if (job.stage === "terrain") yield* meteorTerrainChunk(dimension, bodyJob, observer);
        else yield* meteorFeaturesChunk(dimension, bodyJob, observer);
      }
      world.setDynamicProperty(chunkProperty(job), true);
      const centerChunkX = Math.floor(bodyJob.plan.center.x / 16);
      const centerChunkZ = Math.floor(bodyJob.plan.center.z / 16);
      if (job.stage === "terrain" && job.chunkX === centerChunkX && job.chunkZ === centerChunkZ) {
        const landingY = bodyJob.plan.center.y + bodyJob.plan.radius + 3;
        fillBoxChunk(dimension,
          { x: bodyJob.plan.center.x - 2, y: landingY, z: bodyJob.plan.center.z - 2 },
          { x: bodyJob.plan.center.x + 2, y: landingY, z: bodyJob.plan.center.z + 2 },
          "minecraft:air", job.chunkX, job.chunkZ,
        );
      }
      if (job.stage === "features" && job.chunkX === centerChunkX && job.chunkZ === centerChunkZ) {
        if (bodyJob.plan.kind === "biome" && this.registry.biomeAt(bodyJob.plan.themeIndex)[1].name === "lush") {
          const y = surfaceY(bodyJob.plan, bodyJob.plan.center.x, bodyJob.plan.center.z) ?? bodyJob.plan.center.y + 127;
          for (const entity of ["minecraft:cow", "minecraft:sheep", "minecraft:chicken"] as const) {
            try { dimension.spawnEntity(entity, { x: bodyJob.plan.center.x + 3, y: y + 2, z: bodyJob.plan.center.z + 3 }); } catch { /* optional ecology */ }
          }
        }
      }
      if (job.stage === "terrain") {
        const featureJob: ChunkJob = {
          ...job,
          key: `body:${job.plan.key}@${job.chunkX},${job.chunkZ}:features`,
          stage: "features",
          loadAttempts: 0,
        };
        this.enqueueJob(featureJob);
      } else {
        this.metrics.completeChunk(Date.now() - startedAt);
      }
    } catch (error) {
      const unloaded = String(error).includes("UnloadedChunksError") || String(error).includes("unloaded chunk");
      if (unloaded && job.loadAttempts < 120) {
        job.loadAttempts++;
        this.queue.push(job, job.priority - 1);
        return;
      }
      if (!this.reportedFailures.has(job.key)) {
        this.reportedFailures.add(job.key);
        world.sendMessage(`§8[Planet Craft] §cChunk ${job.chunkX},${job.chunkZ} paused: ${String(error)}`);
      }
    } finally {
      if (!this.queue.has((candidate) => candidate.key === job.key)) this.queued.delete(job.key);
      this.activeJobs--;
      this.pump();
    }
  }

  performanceSummary(): string {
    const stats = this.metrics.snapshot(PLANET_RADIUS, this.seed, this.queue.length + this.activeJobs, this.budget.milliseconds(system.currentTick));
    const attempts = stats.cacheHits + stats.cacheMisses;
    const hitRate = attempts ? stats.cacheHits / attempts * 100 : 0;
    return `radius=${stats.radius} seed=${stats.seed} chunks=${stats.chunksGenerated} waiting=${stats.chunksWaiting} `
      + `avg=${stats.averageChunkMilliseconds.toFixed(1)}ms worst=${stats.worstChunkMilliseconds.toFixed(1)}ms `
      + `noise=${stats.noiseEvaluations} evaluated=${stats.blocksEvaluated} written=${stats.blocksWritten} `
      + `emptySkipped=${stats.skippedEmptyCoordinates} structures=${stats.structuresGenerated} `
      + `cache=${hitRate.toFixed(1)}% tick=${stats.generationMillisecondsThisTick.toFixed(1)}ms`;
  }

  prepareEntry(player: Player): void {
    if (this.entryPending.has(player.id)) return;
    this.entryPending.add(player.id);
    let savedCell = player.getDynamicProperty("planetcraft:spawn_cell_v3");
    if (typeof savedCell !== "string") {
      const random = new Random(hash32(this.seed, hashString(player.id), 0x57a27));
      let selected: BodyPlan | undefined;
      for (let attempt = 0; attempt < 160; attempt++) {
        const candidate = planCell(this.seed, random.int(-8, 8), random.int(-8, 8));
        if (candidate.kind === "biome" && this.registry.biomeAt(candidate.themeIndex)[1].name === "lush") {
          selected = candidate;
          break;
        }
      }
      if (!selected) {
        for (let x = -8; x <= 8 && !selected; x++) for (let z = -8; z <= 8; z++) {
          const candidate = planCell(this.seed, x, z);
          if (candidate.kind === "biome") { selected = candidate; break; }
        }
      }
      selected ??= planCell(this.seed, 0, 0);
      savedCell = `${selected.cellX},${selected.cellZ}`;
      player.setDynamicProperty("planetcraft:spawn_cell_v3", savedCell);
    }
    const [cellX, cellZ] = savedCell.split(",").map(Number);
    const plan = planCell(this.seed, cellX || 0, cellZ || 0);
    const dimension = world.getDimension(SPACE_DIMENSION);
    const platformY = plan.center.y + plan.radius + 3;
    const spawn = { x: plan.center.x + 0.5, y: platformY + 1, z: plan.center.z + 0.5 };
    try { player.addEffect("slow_falling", 240, { amplifier: 1, showParticles: false }); } catch { /* safety fallback */ }
    player.teleport(spawn, { dimension });
    player.setSpawnPoint({ ...spawn, dimension });
    if (!player.hasTag("planetcraft:launched")) player.addTag("planetcraft:launched");
    this.placeEntryPlatform(player, dimension, plan, spawn, 0);
  }

  private placeEntryPlatform(player: Player, dimension: Dimension, plan: BodyPlan, spawn: { x: number; y: number; z: number }, attempt: number): void {
    try {
      const centerChunkX = Math.floor(plan.center.x / 16);
      const centerChunkZ = Math.floor(plan.center.z / 16);
      fillBoxChunk(dimension,
        { x: plan.center.x - 2, y: spawn.y - 1, z: plan.center.z - 2 },
        { x: plan.center.x + 2, y: spawn.y - 1, z: plan.center.z + 2 },
        "minecraft:tinted_glass", centerChunkX, centerChunkZ,
      );
      player.teleport(spawn, { dimension });
      player.setSpawnPoint({ ...spawn, dimension });
      this.entryPending.delete(player.id);
      this.scanAround(player, 20, true);
      const meteor = plan.meteor;
      player.sendMessage(`§8[Planet Craft] §aLush survival planet selected. Space is generating 20 chunks outward.${meteor ? ` Meteor signal: ${meteor.center.x}, ${meteor.center.y}, ${meteor.center.z}.` : ""}`);
    } catch (error) {
      if (attempt < 100) {
        system.runTimeout(() => this.placeEntryPlatform(player, dimension, plan, spawn, attempt + 1), 1);
        return;
      }
      this.entryPending.delete(player.id);
      player.sendMessage(`§8[Planet Craft] §cCould not load your void spawn chunk: ${String(error)}`);
    }
  }
}
