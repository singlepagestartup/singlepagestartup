import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { jestTarget, selectJestProjects } from "./jest-projects.mjs";

process.env.NX_DAEMON = "false";
process.env.NX_ISOLATE_PLUGINS = "false";

const nx = fileURLToPath(import.meta.resolve("nx/bin/nx"));
const root = realpathSync(process.cwd());

function inside(directory, file) {
  const part = relative(directory, file);
  return !isAbsolute(part) && part !== ".." && !part.startsWith(".." + sep);
}

function unitFile(args) {
  const paths = args.filter((arg) => arg !== "--listTests");
  if (
    paths.length !== 1 ||
    args.length > 2 ||
    !paths[0] ||
    paths[0].startsWith("-")
  ) {
    throw new Error(
      "Usage: npm run test:file -- <unit-test-file> [--listTests]",
    );
  }

  const path = resolve(root, paths[0]);
  if (!statSync(path, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`Expected an existing test file: ${paths[0]}`);
  }
  const file = realpathSync(path);
  if (!inside(root, file))
    throw new Error("Choose a test inside the workspace.");
  const name = relative(root, file).split(sep).join("/");
  if (
    name.startsWith("apps/api/specs/scenario/") ||
    /(?:^|[/.])scenario\.spec\.[jt]sx?$/.test(name)
  ) {
    if (name.startsWith("libs/modules/")) {
      throw new Error(
        "Use npm run test:scenario:issue -- <project> <number> for the issue that lists this file in scenario.json under moduleScenarios.",
      );
    }
    const issue = name.match(
      /^apps\/api\/specs\/scenario\/([\w-]+)\/issue-(\d+)\//,
    );
    const command = issue
      ? `test:scenario:issue -- ${issue[1]} ${issue[2]}`
      : "test:scenario";
    throw new Error(`For scenario tests use npm run ${command}`);
  }
  if (
    name.startsWith("apps/api/specs/integration/") ||
    /(?:^|[/.])integration\.spec\.[jt]sx?$/.test(name)
  ) {
    throw new Error(
      "For integration tests use npm run test:integration:scoped",
    );
  }
  return file;
}

async function unitTarget(file) {
  const { createProjectGraphAsync, workspaceRoot } = await import("@nx/devkit");
  const graph = await createProjectGraphAsync();
  const projects = selectJestProjects(workspaceRoot, graph);
  const owners = projects
    .map(({ name, root: project }) => ({
      name,
      directory: realpathSync(resolve(root, project)),
    }))
    .filter(
      ({ directory }) => inside(root, directory) && inside(directory, file),
    )
    .sort((a, b) => b.directory.length - a.directory.length);
  const [owner] = owners;
  if (!owner || owner.directory === owners[1]?.directory) {
    throw new Error(
      `Expected one owning Nx project with a unit Jest configuration for ${file}`,
    );
  }

  // Even the discovery call would execute the full suite if Nx discarded
  // --listTests. Check the effective target, including Startup overrides.
  const key = jestTarget("unit");
  const target = graph.nodes[owner.name].data.targets[key];
  const options = {
    ...target.options,
    ...target.configurations?.[target.defaultConfiguration],
  };
  const id = owner.name + ":" + key;
  if (
    target.executor !== "nx:run-commands" ||
    target.dependsOn?.length ||
    typeof options.command !== "string" ||
    options.commands ||
    options.forwardAllArgs === false ||
    options.command.includes("{args.")
  ) {
    throw new Error(
      `${id} must use one nx:run-commands Jest command that forwards all arguments and has no task dependencies.`,
    );
  }
  return id;
}

// Read Jest's report separately from the diagnostics Nx writes to stdout.
function runTarget(target, output, flags) {
  const quiet = flags.includes("--listTests");
  const result = spawnSync(
    process.execPath,
    [
      nx,
      "run",
      target,
      "--skip-nx-cache",
      "--output-style=static",
      "--json",
      "--outputFile",
      output,
      ...flags,
    ],
    { cwd: root, encoding: "utf8", stdio: quiet ? "pipe" : "inherit" },
  );
  if (result.error) throw result.error;
  if (result.status !== 0 && quiet) {
    process.stderr.write(result.stdout + result.stderr);
  }
  return result.status ?? 1;
}

async function run(args) {
  const file = unitFile(args);
  const target = await unitTarget(file);
  const listOnly = args.includes("--listTests");
  const dir = mkdtempSync(join(tmpdir(), "sps-test-file-"));
  try {
    // Check ordinary discovery before applying --runTestsByPath. Some projects
    // allow an empty selection so a successful exit alone is insufficient.
    const catalog = join(dir, "catalog.json");
    const listed = runTarget(target, catalog, ["--listTests"]);
    if (listed !== 0) return listed;
    const files = JSON.parse(readFileSync(catalog, "utf8"));
    if (!Array.isArray(files) || !files.includes(file)) {
      throw new Error(`${file} is outside the unit selection of ${target}`);
    }

    const output = join(dir, "selected.json");
    const status = runTarget(target, output, [
      ...(listOnly ? ["--listTests"] : []),
      "--runTestsByPath",
      file,
    ]);
    if (status !== 0) return status;
    const report = JSON.parse(readFileSync(output, "utf8"));
    const selected = listOnly
      ? report
      : report.testResults.map(({ name }) => name);
    if (selected.length !== 1 || selected[0] !== file) {
      throw new Error(`${target} did not select exactly ${file}`);
    }
    if (!listOnly && !(report.numPassedTests > 0)) {
      throw new Error(`${target} reported no passing tests in ${file}`);
    }
    if (!listOnly && report.success !== true) {
      throw new Error(`${target} reported a failed test run in ${file}`);
    }
    if (listOnly) console.log(file);
    return 0;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

try {
  process.exitCode = await run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
