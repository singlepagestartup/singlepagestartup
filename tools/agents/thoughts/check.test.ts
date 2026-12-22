import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkThoughts } from "./check";
import { THOUGHTS_CATEGORIES } from "./paths";

const roots: string[] = [];
const staged = { staged: true } as const;
const archive = "thoughts/shared";
const framework = "https://github.com/singlepagestartup/singlepagestartup.git";
const child = "https://github.com/example/shop.git";
const checker = path.join(import.meta.dir, "check.ts");
const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
);

function runGit(root: string, ...args: string[]) {
  return spawnSync("git", args, { cwd: root, encoding: "utf8", env });
}

function git(root: string, ...args: string[]): string {
  const result = runGit(root, ...args);
  if (result.status !== 0)
    throw new Error(result.stderr || result.error?.message);
  return result.stdout.trim();
}

function put(
  root: string,
  file: string,
  content: string | Buffer = "document\n",
) {
  const target = path.join(root, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function remove(root: string, file: string) {
  rmSync(path.join(root, file));
}

function commit(root: string): string {
  git(root, "add", "--all");
  git(root, "commit", "-qm", "fixture");
  return git(root, "rev-parse", "HEAD");
}

function createRepository(origin = framework): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "sps-thoughts-check-"));
  roots.push(root);
  git(root, "init", "-q", "-b", "main");
  git(root, "config", "user.name", "Thoughts fixture");
  git(root, "config", "user.email", "fixture@example.test");
  git(root, "config", "core.hooksPath", ".git/hooks");
  git(root, "config", "commit.gpgsign", "false");
  git(root, "remote", "add", "origin", origin);
  put(
    root,
    "apps/studio/workspace/utils/config.yaml",
    "default_layer: startup\nrepository_layers:\n  singlepagestartup/singlepagestartup: singlepage\n",
  );
  commit(root);
  return root;
}

function cli(root: string, ...args: string[]) {
  return spawnSync(process.execPath, ["--no-env-file", checker, ...args], {
    cwd: root,
    encoding: "utf8",
    env,
  });
}

afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

describe("thoughts path checking", () => {
  test("accepts both layers, every category, nested assets and the shared template in the working archive", () => {
    const root = createRepository();
    const removed = `${archive}/plans/removed-legacy.md`;
    put(root, removed);
    commit(root);
    remove(root, removed);
    put(root, ".gitignore", "ignored.png\n");
    put(root, `${archive}/plans/ignored.png`);
    for (const category of THOUGHTS_CATEGORIES) {
      for (const owner of ["singlepage", "startup"]) {
        put(root, `${archive}/${category}/${owner}/ISSUE-267.md`);
        put(
          root,
          `${archive}/${category}/${owner}/ISSUE-267/assets/test image.png`,
          Buffer.from([0, 1, 255]),
        );
      }
    }
    put(root, `${archive}/pr_description.md`);
    expect(checkThoughts(root)).toEqual([]);

    const bad = `${archive}/prs/default/unlayered.json`;
    put(root, bad);
    expect(checkThoughts(root)).toEqual([expect.stringContaining(bad)]);
  });

  test("detects invalid index paths even after the working files have been moved", () => {
    const root = createRepository();
    const invalid = [
      `${archive}/prs/267_description.md`,
      `${archive}/plans/singlepagestartup/ISSUE-267.md`,
      `${archive}/research/default/nested/non-markdown.png`,
      `${archive}/tickets/startup/ISSUE-267.md`,
      `${archive}/unknown/singlepage/file.md`,
    ];
    for (const file of invalid) put(root, file);
    git(root, "add", "--all");
    for (const file of invalid) remove(root, file);
    put(root, `${archive}/prs/singlepage/267_description.md`);
    expect(checkThoughts(root)).toEqual([]);
    const messages = checkThoughts(root, staged);
    expect(messages).toHaveLength(invalid.length);
    for (const file of invalid)
      expect(messages.some((message) => message.includes(file))).toBe(true);
    expect(cli(root, "--staged").status).toBe(1);
  });

  test("permits legacy path cleanup but checks both sides of foreign renames", () => {
    const root = createRepository();
    const legacy = `${archive}/prs/267_description.md`;
    const foreign = `${archive}/tickets/startup/ISSUE-267.md`;
    const own = `${archive}/prs/singlepage/267_description.md`;
    put(root, legacy);
    put(root, foreign);
    commit(root);
    mkdirSync(path.dirname(path.join(root, own)), { recursive: true });
    renameSync(path.join(root, legacy), path.join(root, own));
    git(root, "add", "--all");
    expect(checkThoughts(root, staged)).toEqual([]);

    const copy = `${archive}/tickets/singlepage/ISSUE-267.md`;
    mkdirSync(path.dirname(path.join(root, copy)), { recursive: true });
    renameSync(path.join(root, foreign), path.join(root, copy));
    git(root, "add", "--all");
    expect(checkThoughts(root, staged)).toEqual([
      expect.stringContaining(foreign),
    ]);
  });

  test("uses the PR merge base and reports only introduced or changed violations", () => {
    const root = createRepository(child);
    const legacy = `${archive}/plans/shop/ISSUE-267.md`;
    put(root, legacy);
    put(root, `${archive}/prs/singlepage/267_description.md`, "framework\n");
    const base = commit(root);
    git(root, "checkout", "-qb", "feature");
    put(root, `${archive}/prs/startup/267_description.md`, "shop\n");
    commit(root);
    git(root, "checkout", "-q", "main");
    put(root, `${archive}/research/startup/base-only.md`);
    const advancedBase = commit(root);
    git(root, "checkout", "-q", "feature");
    expect(checkThoughts(root, { base: advancedBase })).toEqual([]);

    put(root, legacy, "new project edit\n");
    commit(root);
    expect(checkThoughts(root, { base })).toEqual([
      expect.stringContaining(legacy),
    ]);
    const check = cli(root, "--base", base);
    expect(check.status).toBe(1);
    expect(check.stderr).toContain(legacy);
  });
});

describe("downstream source ownership", () => {
  test("detects a child edit carried into singlepage by a conflict-free rename and accepts the repaired pair", () => {
    const root = createRepository(child);
    const legacy = `${archive}/prs/259_description.md`;
    const source = `${archive}/prs/singlepage/259_description.md`;
    const own = `${archive}/prs/startup/259_description.md`;
    put(root, legacy, "Framework PR\n");
    commit(root);

    git(root, "checkout", "-qb", "framework-source");
    remove(root, legacy);
    put(root, source, "Framework PR\n");
    const revision = commit(root);
    git(root, "remote", "add", "upstream", framework);
    git(root, "update-ref", "refs/remotes/upstream/main", revision);

    git(root, "checkout", "-q", "main");
    put(root, legacy, "Project PR\n");
    const before = commit(root);
    git(root, "merge", "--no-ff", "--no-edit", revision);
    expect(readFileSync(path.join(root, source), "utf8")).toBe("Project PR\n");
    expect(checkThoughts(root, { base: before })).toEqual([
      expect.stringContaining(source),
    ]);

    put(root, own, readFileSync(path.join(root, source)));
    put(root, source, "Framework PR\n");
    git(root, "add", "--all");
    expect(checkThoughts(root, staged)).toEqual([]);
    commit(root);
    expect(checkThoughts(root, { base: before })).toEqual([]);
    expect(readFileSync(path.join(root, own), "utf8")).toBe("Project PR\n");
  });

  test("accepts a clean upstream integration with two independent issue numbers and verifies the exact source revision", () => {
    const root = createRepository(child);
    const legacy = `${archive}/prs/267_description.md`;
    const source = `${archive}/prs/singlepage/267_description.md`;
    const own = `${archive}/prs/startup/267_description.md`;
    const sourceRemoved = `${archive}/plans/singlepage/removed.md`;
    put(root, legacy, "framework original\n");
    put(root, sourceRemoved);
    const base = commit(root);

    git(root, "checkout", "-qb", "framework-source");
    remove(root, legacy);
    remove(root, sourceRemoved);
    put(root, source, "framework original\n");
    const sourceRevision = commit(root);
    put(root, source, "newer framework release\n");
    const tip = commit(root);
    git(root, "remote", "add", "upstream", framework);
    git(root, "update-ref", "refs/remotes/upstream/main", tip);

    git(root, "checkout", "-q", "main");
    put(root, own, "child original\n");
    commit(root);
    git(root, "merge", "--no-ff", "--no-edit", sourceRevision);
    expect(checkThoughts(root, { base })).toEqual([]);
    expect(readFileSync(path.join(root, own), "utf8")).toBe("child original\n");
    expect(readFileSync(path.join(root, source), "utf8")).toBe(
      "framework original\n",
    );

    put(root, source, "child changed inherited file\n");
    git(root, "add", "--all");
    expect(checkThoughts(root, staged)).toEqual([
      expect.stringContaining(source),
    ]);
    commit(root);
    expect(checkThoughts(root, { base })).toEqual([
      expect.stringContaining(source),
    ]);
  });

  test("verifies copied source by path and content using only the canonical upstream remote", () => {
    const root = createRepository(child);
    const source = `${archive}/research/singlepage/nested/file.json`;
    const wrongPath = `${archive}/research/singlepage/nested/other.json`;
    git(root, "checkout", "-qb", "framework-source");
    put(root, source, "upstream content\n");
    const tip = commit(root);
    git(root, "checkout", "-q", "main");
    put(root, source, "upstream content\n");
    git(root, "add", "--all");
    git(
      root,
      "remote",
      "add",
      "upstream",
      "https://github.com/example/fake-source.git",
    );
    git(root, "update-ref", "refs/remotes/upstream/main", tip);
    expect(checkThoughts(root, staged)).toEqual([
      expect.stringContaining(source),
    ]);

    git(root, "remote", "set-url", "upstream", framework);
    git(root, "update-ref", "-d", "refs/remotes/upstream/main");
    git(root, "update-ref", "refs/remotes/upstream/feature", tip);
    expect(checkThoughts(root, staged)).toEqual([
      expect.stringContaining(source),
    ]);
    git(root, "update-ref", "refs/remotes/upstream/HEAD", tip);
    expect(checkThoughts(root, staged)).toEqual([]);
    put(root, wrongPath, "upstream content\n");
    git(root, "add", "--all");
    expect(checkThoughts(root, staged)).toEqual([
      expect.stringContaining(wrongPath),
    ]);
  });

  test("accepts an older cherry-pick and later removal only for exact upstream changes", () => {
    const root = createRepository(child);
    const file = `${archive}/plans/singlepage/release.md`;
    const base = git(root, "rev-parse", "HEAD");
    git(root, "checkout", "-qb", "framework-source");
    put(root, file, "Imported release\n");
    const release = commit(root);
    remove(root, file);
    const removal = commit(root);
    put(root, file, "New release\n");
    const tip = commit(root);
    git(root, "remote", "add", "upstream", framework);
    git(root, "update-ref", "refs/remotes/upstream/main", tip);

    git(root, "checkout", "-q", "main");
    put(root, `${archive}/plans/startup/release.md`, "Own release\n");
    commit(root);
    git(root, "cherry-pick", "-x", release);
    expect(checkThoughts(root, { base })).toEqual([]);
    git(root, "cherry-pick", "--no-commit", removal);
    expect(checkThoughts(root, staged)).toEqual([]);
    put(root, file, "Local edit\n");
    git(root, "add", "--all");
    expect(checkThoughts(root, staged)).toEqual([
      expect.stringContaining(file),
    ]);
  });

  test("rejects deletion of a foreign source file when the source still contains it", () => {
    const root = createRepository(child);
    const source = `${archive}/tickets/singlepage/ISSUE-267.md`;
    put(root, source);
    const current = commit(root);
    git(root, "remote", "add", "upstream", framework);
    git(root, "update-ref", "refs/remotes/upstream/main", current);
    remove(root, source);
    git(root, "add", "--all");
    expect(checkThoughts(root, staged)).toEqual([
      expect.stringContaining(source),
    ]);
  });
});

describe("pre-commit and PR checking", () => {
  test("the hook rejects an invalid ordinary commit, accepts a fixed one and skips Git integration", () => {
    const root = createRepository();
    const bins = path.join(root, ".git/check-bins");
    mkdirSync(bins);
    // Run the real hook with the formatting command stubbed, outside the project checkout.
    const hook = path.join(import.meta.dir, "../../../.husky/pre-commit");
    put(
      root,
      ".git/hooks/pre-commit",
      `#!/bin/sh\nset -e\n${readFileSync(hook, "utf8")}`,
    );
    put(root, ".git/check-bins/npx", "#!/bin/sh\nexit 0\n");
    put(
      root,
      ".git/check-bins/bun",
      '#!/bin/sh\nexec "$CHECK_BUN" "$1" "$CHECK_SOURCE" "$3"\n',
    );
    for (const file of [
      ".git/hooks/pre-commit",
      ".git/check-bins/npx",
      ".git/check-bins/bun",
    ])
      chmodSync(path.join(root, file), 0o755);
    const hookEnv = {
      ...env,
      PATH: `${bins}:${env.PATH}`,
      CHECK_BUN: process.execPath,
      CHECK_SOURCE: checker,
      CODESPACE_NAME: "",
    };
    const base = git(root, "rev-parse", "HEAD");
    const file = `${archive}/prs/267_description.md`;
    put(root, file);
    git(root, "add", "--all");
    const blocked = spawnSync("git", ["commit", "-qm", "invalid"], {
      cwd: root,
      env: hookEnv,
      encoding: "utf8",
    });
    expect(blocked.status).not.toBe(0);
    expect(blocked.stderr).toContain(file);
    expect(git(root, "rev-parse", "HEAD")).toBe(base);

    // Create a test commit bypassing the hook so the PR checker sees the same invalid change.
    git(root, "-c", "core.hooksPath=/dev/null", "commit", "-qm", "invalid PR");
    expect(cli(root, "--base", base).stderr).toBe(blocked.stderr);
    const fixed = `${archive}/prs/singlepage/267_description.md`;
    mkdirSync(path.dirname(path.join(root, fixed)), { recursive: true });
    renameSync(path.join(root, file), path.join(root, fixed));
    git(root, "add", "--all");
    const accepted = spawnSync("git", ["commit", "-qm", "fixed"], {
      cwd: root,
      env: hookEnv,
      encoding: "utf8",
    });
    expect(accepted.status).toBe(0);
    expect(cli(root, "--base", base).status).toBe(0);

    put(root, file);
    git(root, "add", "--all");
    for (const integrationState of [
      "MERGE_HEAD",
      "rebase-merge",
      "rebase-apply",
    ]) {
      const marker = path.join(root, ".git", integrationState);
      if (integrationState === "MERGE_HEAD") writeFileSync(marker, base);
      else mkdirSync(marker);
      const skipped = spawnSync("sh", ["-e", hook], {
        cwd: root,
        env: hookEnv,
        encoding: "utf8",
      });
      expect(skipped.status).toBe(0);
      rmSync(marker, { recursive: true });
    }

    put(root, ".git/check-bins/npx", "#!/bin/sh\nexit 7\n");
    const formatFailed = spawnSync("sh", [hook], {
      cwd: root,
      env: hookEnv,
      encoding: "utf8",
    });
    expect(formatFailed.status).toBe(7);
  });
});
