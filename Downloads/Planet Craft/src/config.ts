export const SPACE_DIMENSION = "planetcraft:space";
export const PLANET_RADIUS = 128;
export const METEOR_RADII = [8, 16] as const;
export const CELL_SPACING = 400;
export const CELL_JITTER = 20;
export const GENERATION_RADIUS_CELLS = 1;
export const STRUCTURE_CHANCE = 0.18;
export const METEOR_CHANCE = 1.0;
export const WORLD_MIN_Y = -64;
export const WORLD_MAX_Y = 320;
export const PLANET_MIN_Y = 96;
export const PLANET_MAX_Y = 184;
export const STRUCTURE_MIN_Y = 66;
export const STRUCTURE_MAX_Y = 82;
// Four-block adaptive boundary cells preserve a rounded 128-block silhouette
// without hundreds of thousands of one-block Script API operations.
export const FILL_LEAF_SIZE = 4;
// Analytical LOD scanning can see farther than the range where block terrain is
// useful. Full chunk generation starts only inside this distance.
export const FULL_DETAIL_RADIUS_CHUNKS = 12;
export const MAX_FILL_OPERATIONS_PER_TICK = 96;
export const MAX_BLOCKS_WRITTEN_PER_TICK = 196_608;
export const MAX_CHUNKS_STARTED_PER_TICK = 2;
export const MAX_GENERATION_MILLISECONDS_PER_TICK = 8;
export const SAVE_KEY = "planetcraft:generated_cells";
export const SEED_KEY = "planetcraft:seed";
