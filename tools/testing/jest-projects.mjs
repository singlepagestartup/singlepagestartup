import { globSync } from "node:fs";
import { basename, dirname, sep } from "node:path";

const lanes = {
  unit: { config: "jest.config.ts", target: "jest:test" },
  integration: {
    config: "jest.integration.config.ts",
    target: "jest:integration",
  },
};

const generated = new Set([
  "node_modules",
  ".nx",
  ".next",
  "dist",
  "build",
  "out",
  "out-tsc",
  "coverage",
  "storybook-static",
  "tmp",
]);

export function jestTarget(lane) {
  if (!Object.hasOwn(lanes, lane)) {
    throw new Error("Choose a Jest lane: unit or integration");
  }
  return lanes[lane].target;
}

// Start from files as well as the graph. Nx alone cannot report a project
// silently skipped because its author forgot to declare a Jest target.
export function selectJestProjects(root, graph, lane = "unit") {
  const target = jestTarget(lane);
  const projects = new Map(
    Object.values(graph.nodes).map(({ name, data }) => [
      data.root || ".",
      { name, targets: data.targets },
    ]),
  );
  const configs = globSync("**/" + lanes[lane].config, {
    cwd: root,
    exclude: (path) => generated.has(basename(path)),
  }).sort();
  const selected = [];
  const problems = [];
  for (const path of configs) {
    const directory = dirname(path).split(sep).join("/");
    const config = path.split(sep).join("/");
    const project = projects.get(directory);
    if (!project) {
      problems.push(`${config}: register an Nx project rooted at ${directory}`);
    } else if (!project.targets?.[target]) {
      problems.push(
        `${config}: add "${target}": {} to the targets of ${project.name} in ${directory}/project.json`,
      );
    } else {
      selected.push({ name: project.name, root: directory, config });
    }
  }
  if (problems.length) throw new Error(problems.join("\n"));
  if (!selected.length)
    throw new Error(`No ${lanes[lane].config} found in ${root}`);
  return selected;
}

export async function jestProjects(lane = "unit") {
  const { createProjectGraphAsync, workspaceRoot } = await import("@nx/devkit");
  return selectJestProjects(
    workspaceRoot,
    await createProjectGraphAsync(),
    lane,
  );
}
