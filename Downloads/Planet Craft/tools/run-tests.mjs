import { rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";

const node = process.execPath;
const tsc = path.join(process.cwd(), "node_modules", "typescript", "bin", "tsc");
rmSync(path.join(process.cwd(), ".test-build"), { recursive: true, force: true });
const compile = spawnSync(node, [tsc, "-p", "tsconfig.test.json"], { stdio: "inherit" });
if (compile.status !== 0) process.exit(compile.status ?? 1);
const test = spawnSync(node, ["--test", ".test-build/tests/*.test.js"], { stdio: "inherit", shell: true });
rmSync(path.join(process.cwd(), ".test-build"), { recursive: true, force: true });
process.exit(test.status ?? 1);
