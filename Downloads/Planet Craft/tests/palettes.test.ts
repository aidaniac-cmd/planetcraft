import test from "node:test";
import assert from "node:assert/strict";
import { paletteFor } from "../src/palettes.js";

test("vanilla biome families receive tuned palettes", () => {
  assert.equal(paletteFor("minecraft:desert").name, "desert");
  assert.equal(paletteFor("minecraft:deep_dark").name, "deep_dark");
});

test("unknown add-on biome fallback is deterministic", () => {
  assert.deepEqual(paletteFor("some_mod:violet_marsh"), paletteFor("some_mod:violet_marsh"));
});
