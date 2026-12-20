import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { jestProjects, jestTarget } from "./jest-projects.mjs";

const [lane, ...args] = process.argv.slice(2);
process.env.NX_DAEMON = "false";
process.env.NX_ISOLATE_PLUGINS = "false";
process.env.NX_PARALLEL ??= "1";

try {
  const target = jestTarget(lane);
  const projects = await jestProjects(lane);
  console.log(`Validated ${projects.length} Jest configs for ${target}.`);
  const nx = fileURLToPath(import.meta.resolve("nx/bin/nx"));
  const result = spawnSync(
    process.execPath,
    [nx, "run-many", "--target=" + target, ...args],
    {
      stdio: "inherit",
    },
  );
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
