import test from "node:test";
import assert from "node:assert/strict";
import { cellAt, DEEPSLATE_ORES, planCell, surfaceGap } from "../src/layout.js";
import { PLANET_RADIUS, STRUCTURE_MAX_Y } from "../src/config.js";

test("layout repeats exactly for a seed and cell", () => {
  assert.deepEqual(planCell(12345, -7, 19), planCell(12345, -7, 19));
});

test("axial neighbor surfaces stay at least 100 blocks apart", () => {
  for (let seed = 1; seed < 100; seed++) {
    const a = planCell(seed, 0, 0);
    for (const b of [planCell(seed, 1, 0), planCell(seed, -1, 0), planCell(seed, 0, 1), planCell(seed, 0, -1)]) {
      assert.ok(surfaceGap(a, b) >= 100);
      assert.ok(surfaceGap(a, b) <= 200);
    }
  }
});

test("radius and structure altitude follow the specification", () => {
  for (let x = -20; x <= 20; x++) {
    const body = planCell(7, x, 3);
    assert.equal(body.radius, PLANET_RADIUS);
    if (body.kind === "structure") assert.ok(body.center.y <= STRUCTURE_MAX_Y);
  }
});

test("meteors only use requested radii and deepslate ores", () => {
  for (let x = -100; x < 100; x++) {
    const meteor = planCell(91, x, 4).meteor;
    if (!meteor) continue;
    assert.ok(meteor.radius === 8 || meteor.radius === 16);
    assert.ok((DEEPSLATE_ORES as readonly string[]).includes(meteor.ore));
  }
});

test("coordinates map to nearest cells", () => {
  assert.deepEqual(cellAt(201, -199), { cellX: 1, cellZ: 0 });
});
