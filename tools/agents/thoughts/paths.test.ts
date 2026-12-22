/**
 * BDD Suite: Thoughts document ownership
 * Given repositories with distinct document ownership and matching issue numbers
 * When a workflow resolves its layer or document path
 * Then it addresses only the current repository's documents and rejects conflicts.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  resolveThoughtsLayer,
  thoughtsPath,
  THOUGHTS_CATEGORIES,
  type ThoughtsCategory,
} from "./paths";

const configLocation = "apps/studio/workspace/utils/config.yaml";
const localConfigLocation = "apps/studio/workspace/utils/config.local.yaml";
const config =
  "default_layer: startup\nrepository_layers:\n  singlepagestartup/singlepagestartup: singlepage\n";
const cli = path.join(import.meta.dir, "index.ts");
const roots: string[] = [];
const environmentKeys = ["TARGET_REPO", "GITHUB_REPOSITORY"] as const;
const savedEnvironment = new Map<string, string | undefined>();

function git(root: string, args: string[]): void {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  expect(result.status).toBe(0);
}

function createRepository(origin?: string): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "sps-thoughts-paths-"));
  roots.push(root);
  mkdirSync(path.dirname(path.join(root, configLocation)), { recursive: true });
  writeFileSync(path.join(root, configLocation), config);
  git(root, ["init", "-q"]);
  if (origin) git(root, ["config", "remote.origin.url", origin]);
  return root;
}

function put(root: string, relative: string, contents: string): void {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, contents);
}

function runCli(root: string, ...args: string[]) {
  return spawnSync("bun", ["--no-env-file", cli, ...args], {
    cwd: root,
    encoding: "utf8",
  });
}

beforeEach(() => {
  for (const key of environmentKeys) {
    savedEnvironment.set(key, process.env[key]);
    delete process.env[key];
  }
});

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { force: true, recursive: true });
  }
  for (const key of environmentKeys) {
    const saved = savedEnvironment.get(key);
    if (saved === undefined) delete process.env[key];
    else process.env[key] = saved;
  }
});

describe("Thoughts document ownership", () => {
  test("routes all seven categories, including nested attachments, by full origin identity", () => {
    for (const [origin, layer] of [
      [
        "https://github.com/singlepagestartup/singlepagestartup.git",
        "singlepage",
      ],
      ["git@github.com:singlepagestartup/singlepagestartup.git", "singlepage"],
      [
        "https://user@github.com/SinglePageStartup/SinglePageStartup.git",
        "singlepage",
      ],
      ["ssh://git@github.com/example/shop.git", "startup"],
      ["https://github.com/other/singlepagestartup.git", "startup"],
    ] as const) {
      const root = createRepository(origin);
      expect(resolveThoughtsLayer(root)).toBe(layer);
      for (const category of THOUGHTS_CATEGORIES) {
        const directory = `thoughts/shared/${category}/${layer}`;
        expect(thoughtsPath(root, category)).toBe(directory);
        expect(thoughtsPath(root, category, "ISSUE-267/report/image.png")).toBe(
          `${directory}/ISSUE-267/report/image.png`,
        );
      }
    }
  });

  test("does not search another layer or legacy directory when the active document is missing", () => {
    const root = createRepository("https://github.com/example/shop.git");
    put(
      root,
      "thoughts/shared/prs/singlepage/259_description.md",
      "Framework #259",
    );
    put(root, "thoughts/shared/prs/259_description.md", "Legacy #259");
    const result = thoughtsPath(root, "prs", "259_description.md");
    expect(result).toBe("thoughts/shared/prs/startup/259_description.md");
    expect(() => readFileSync(path.join(root, result))).toThrow();
    put(root, result, "Downstream #259");
    expect(readFileSync(path.join(root, result), "utf8")).toBe(
      "Downstream #259",
    );
    expect(
      readFileSync(
        path.join(root, "thoughts/shared/prs/singlepage/259_description.md"),
        "utf8",
      ),
    ).toBe("Framework #259");
  });

  test("prefers origin, then environment identity, then local active layer and default", () => {
    const framework = "singlepagestartup/singlepagestartup";
    const withOrigin = createRepository(`https://github.com/${framework}.git`);
    process.env.TARGET_REPO = "example/shop";
    process.env.GITHUB_REPOSITORY = framework;
    expect(resolveThoughtsLayer(withOrigin)).toBe("singlepage");

    const unknownOrigin = createRepository(
      "https://notgithub.com/example/shop.git",
    );
    expect(resolveThoughtsLayer(unknownOrigin)).toBe("startup");
    process.env.TARGET_REPO =
      "https://user:fixture-secret@github.com/example/shop";
    expect(resolveThoughtsLayer(unknownOrigin)).toBe("singlepage");
    delete process.env.TARGET_REPO;
    expect(resolveThoughtsLayer(unknownOrigin)).toBe("singlepage");
    delete process.env.GITHUB_REPOSITORY;
    expect(resolveThoughtsLayer(unknownOrigin)).toBe("startup");
    put(unknownOrigin, localConfigLocation, "active_layer: singlepage\n");
    expect(resolveThoughtsLayer(unknownOrigin)).toBe("singlepage");
  });

  test("uses the explicit loaded repository when origin is absent", () => {
    const root = createRepository();
    expect(
      resolveThoughtsLayer(root, "singlepagestartup/singlepagestartup"),
    ).toBe("singlepage");
    expect(resolveThoughtsLayer(root, "example/shop")).toBe("startup");
  });

  test("rejects local and GitHub identity conflicts even within startup without modifying files", () => {
    const root = createRepository("git@github.com:owner/shop.git");
    const location = "thoughts/shared/tickets/startup/ISSUE-267.md";
    put(root, location, "Existing issue");
    expect(() =>
      thoughtsPath(root, "tickets", "ISSUE-267.md", "other/shop"),
    ).toThrow("conflicts with local origin");
    expect(() =>
      resolveThoughtsLayer(root, "singlepagestartup/singlepagestartup"),
    ).toThrow("conflicts with local origin");
    expect(readFileSync(path.join(root, location), "utf8")).toBe(
      "Existing issue",
    );
  });

  test("compares repository identities without case sensitivity and omits remote credentials from diagnostics", () => {
    const root = createRepository(
      "https://user:fixture-secret@github.com/SinglePageStartup/SinglePageStartup.git",
    );
    expect(
      resolveThoughtsLayer(root, "singlepagestartup/singlepagestartup"),
    ).toBe("singlepage");
    const conflict = runCli(root, "layer", "--repo", "other/framework");
    expect(conflict.status).not.toBe(0);
    expect(conflict.stderr).toContain("SinglePageStartup/SinglePageStartup");
    expect(conflict.stderr).not.toContain("fixture-secret");
    const invalidTarget = runCli(
      root,
      "layer",
      "--repo",
      "https://user:fixture-secret@github.com/other/framework",
    );
    expect(invalidTarget.status).not.toBe(0);
    expect(invalidTarget.stderr).not.toContain("fixture-secret");
  });

  test("rejects a local active layer that conflicts with a detected identity", () => {
    const root = createRepository("https://github.com/example/shop.git");
    put(root, localConfigLocation, "active_layer: singlepage\n");
    expect(() => resolveThoughtsLayer(root)).toThrow(
      "config.local.yaml active_layer singlepage conflicts",
    );
  });

  test("fails closed and identifies missing or invalid workspace configuration", () => {
    const root = createRepository();
    rmSync(path.join(root, configLocation));
    expect(() => resolveThoughtsLayer(root)).toThrow("config.yaml");
    for (const malformed of [
      "default_layer: [",
      "default_layer: wrong",
      "repository_layers: 4",
      "[]",
    ]) {
      put(root, configLocation, malformed);
      expect(() => resolveThoughtsLayer(root)).toThrow("config.yaml");
    }
    put(root, configLocation, config);
    put(root, localConfigLocation, "default_layer: startup\n");
    expect(() => resolveThoughtsLayer(root)).toThrow("config.local.yaml");
  });

  test("rejects invalid categories, path escapes, and symbolic links to another layer", () => {
    const root = createRepository("https://github.com/example/shop.git");
    const frameworkPath = "thoughts/shared/tickets/singlepage/ISSUE-267.md";
    put(root, frameworkPath, "Framework issue");
    expect(() => thoughtsPath(root, "../prs" as ThoughtsCategory)).toThrow(
      "Unknown thoughts category",
    );
    for (const relative of [
      "../singlepage/ISSUE-267.md",
      "nested/../../ISSUE-267.md",
      "/etc/passwd",
      "C:\\file.md",
    ]) {
      expect(() => thoughtsPath(root, "tickets", relative)).toThrow(
        "inside its category and layer",
      );
    }
    symlinkSync(
      "singlepage",
      path.join(root, "thoughts/shared/tickets/startup"),
    );
    expect(() => thoughtsPath(root, "tickets", "ISSUE-267.md")).toThrow(
      "symbolic link",
    );
    expect(readFileSync(path.join(root, frameworkPath), "utf8")).toBe(
      "Framework issue",
    );
  });

  test("prints one path from the CLI and no output on conflicts", () => {
    const root = createRepository(
      "git@github.com:singlepagestartup/singlepagestartup.git",
    );
    for (const [args, expected] of [
      [["layer"], "singlepage"],
      [["path", "plans"], "thoughts/shared/plans/singlepage"],
      [
        [
          "path",
          "prs",
          "259_description.md",
          "--repo",
          "singlepagestartup/singlepagestartup",
        ],
        "thoughts/shared/prs/singlepage/259_description.md",
      ],
    ] as const) {
      const result = runCli(root, ...args);
      expect(result.status).toBe(0);
      expect(result.stdout.trim()).toBe(expected);
      expect(result.stderr).toBe("");
    }
    const conflict = runCli(
      root,
      "path",
      "prs",
      "259_description.md",
      "--repo",
      "example/shop",
    );
    expect(conflict.status).not.toBe(0);
    expect(conflict.stdout).toBe("");
    expect(conflict.stderr).toContain("conflicts with local origin");
  });
});
