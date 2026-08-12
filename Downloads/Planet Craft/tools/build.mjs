import { cp, mkdir, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { build } from "esbuild-wasm";
import AdmZip from "adm-zip";
import "./build_client_biomes.mjs";

const root = process.cwd();
process.env.PATH = `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ""}`;
const dist = path.join(root, "dist");
const bp = path.join(dist, "PlanetCraft_BP");
const rp = path.join(dist, "PlanetCraft_RP");

await rm(dist, { recursive: true, force: true });
await mkdir(path.join(bp, "scripts"), { recursive: true });
await cp(path.join(root, "packs", "behavior"), bp, { recursive: true });
await cp(path.join(root, "packs", "resource"), rp, { recursive: true });

await build({
  entryPoints: [path.join(root, "src", "main.ts")],
  outfile: path.join(bp, "scripts", "main.js"),
  bundle: true,
  format: "esm",
  target: "es2022",
  external: ["@minecraft/server"],
  minify: false,
  sourcemap: false,
});

for (const manifest of [path.join(bp, "manifest.json"), path.join(rp, "manifest.json")]) {
  JSON.parse(await readFile(manifest, "utf8"));
}
if (!existsSync(path.join(rp, "textures", "environment", "overworld_cubemap", "cubemap_5.png"))) {
  throw new Error("Sky cubemap is missing. Run tools/build_skybox.py first.");
}

const bpZip = new AdmZip();
bpZip.addLocalFolder(bp);
bpZip.writeZip(path.join(dist, "PlanetCraft-Behavior.mcpack"));
const rpZip = new AdmZip();
rpZip.addLocalFolder(rp);
rpZip.writeZip(path.join(dist, "PlanetCraft-Resources.mcpack"));

const addon = new AdmZip();
addon.addLocalFolder(bp, "PlanetCraft_BP");
addon.addLocalFolder(rp, "PlanetCraft_RP");
addon.writeZip(path.join(dist, "PlanetCraft.mcaddon"));
console.log(`Built ${path.join(dist, "PlanetCraft.mcaddon")}`);
