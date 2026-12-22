import { parseArgs } from "node:util";
import { execFileSync, spawnSync } from "node:child_process";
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
  // Nx run-many also exits zero when a selector matches no runnable projects.
  // Ask the CLI to resolve its own patterns, tags and exclusions before running.
  const { values } = parseArgs({
    args,
    strict: false,
    allowPositionals: true,
    options: {
      projects: { type: "string", short: "p", multiple: true },
      exclude: { type: "string", multiple: true },
    },
  });
  const filters = [];
  for (const key of ["projects", "exclude"]) {
    for (const value of values[key] ?? []) {
      if (!value?.trim()) throw new Error(`Missing value for --${key}`);
      filters.push(`--${key}=${value}`);
    }
  }
  if (filters.length) {
    const names = JSON.parse(
      execFileSync(
        process.execPath,
        [
          nx,
          "show",
          "projects",
          "--json",
          "--with-target=" + target,
          ...filters,
        ],
        { encoding: "utf8" },
      ),
    );
    if (!projects.some(({ name }) => names.includes(name))) {
      throw new Error(
        `No Jest project matches ${filters.join(" ")} for ${target}`,
      );
    }
  }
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
