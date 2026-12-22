import { spawnSync } from "node:child_process";
import { lstatSync } from "node:fs";
import path from "node:path";
import {
  mappedRepositoryLayer,
  parseRepositoryIdentity,
  readWorkspaceConfig,
  type WorkspaceLayer,
} from "../../studio/workspace/repository-layer";
import { resolveThoughtsLayer, THOUGHTS_CATEGORIES } from "./paths";

const archive = "thoughts/shared";
const template = `${archive}/pr_description.md`;

type CheckMode = { staged: true } | { base: string };

interface IEntry {
  mode: string;
  object: string;
}

interface IChange {
  file: string;
  before?: IEntry;
  after?: IEntry;
}

function git(root: string, args: string[], missing: number[] = []): string {
  const result = spawnSync("git", ["--no-replace-objects", ...args], {
    cwd: root,
    env: { ...process.env, GIT_NO_LAZY_FETCH: "1", GIT_OPTIONAL_LOCKS: "0" },
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.status === 0) return result.stdout;
  if (result.status !== null && missing.includes(result.status)) return "";
  throw new Error(
    result.error?.message ||
      result.stderr.trim() ||
      `Git ${args.join(" ")} failed with status ${result.status}.`,
  );
}

function records(output: string): string[] {
  return output.split("\0").slice(0, -1);
}

function location(file: string) {
  const [, , category, layer, ...relative] = file.split("/");
  const knownCategory = THOUGHTS_CATEGORIES.some((name) => name === category);
  return {
    category: knownCategory ? category : undefined,
    layer:
      knownCategory &&
      relative.length > 0 &&
      (layer === "singlepage" || layer === "startup")
        ? layer
        : undefined,
  };
}

function expectedDirectory(file: string, layer?: WorkspaceLayer): string {
  const category =
    location(file).category ?? `<${THOUGHTS_CATEGORIES.join("|")}>`;
  return `${archive}/${category}/${layer ?? "<singlepage|startup>"}/`;
}

function structuralError(file: string, layer?: WorkspaceLayer): string {
  return `${JSON.stringify(file)} must be inside ${expectedDirectory(file, layer)} or be ${template}.`;
}

function workingTreeErrors(root: string): string[] {
  const files = records(
    git(root, [
      "ls-files",
      "--cached",
      "--others",
      "--exclude-standard",
      "-z",
      "--",
      archive,
    ]),
  );
  return [...new Set(files)]
    .filter((file) =>
      lstatSync(path.join(root, file), { throwIfNoEntry: false }),
    )
    .filter((file) => file !== template && !location(file).layer)
    .map((file) => structuralError(file));
}

function readChanges(
  root: string,
  command: string[],
  revisions: string[],
  files = [archive],
): IChange[] {
  // Treat renames as two changes so ownership is checked at both paths.
  const entries = records(
    git(root, [
      "--literal-pathspecs",
      ...command,
      "--raw",
      "--no-abbrev",
      "--no-renames",
      "--no-ext-diff",
      "-z",
      ...revisions,
      "--",
      ...files,
    ]),
  );
  const changes: IChange[] = [];
  for (let index = 0; index < entries.length; index += 2) {
    const [oldMode, newMode, oldObject, newObject, status] = entries[index]
      .slice(1)
      .split(" ");
    const file = entries[index + 1];
    if (!file || status === "U")
      throw new Error(`Unresolved Git change in ${file ?? archive}.`);
    changes.push({
      file,
      before:
        oldMode === "000000" ? undefined : { mode: oldMode, object: oldObject },
      after:
        newMode === "000000" ? undefined : { mode: newMode, object: newObject },
    });
  }
  return changes;
}

function tree(root: string, revision: string): Map<string, IEntry> {
  const files = new Map<string, IEntry>();
  for (const record of records(
    git(root, ["ls-tree", "-r", "-z", revision, "--", archive]),
  )) {
    const separator = record.indexOf("\t");
    const [mode, , object] = record.slice(0, separator).split(" ");
    files.set(record.slice(separator + 1), { mode, object });
  }
  return files;
}

function sameEntry(
  left: IEntry | undefined,
  right: IEntry | undefined,
): boolean {
  return left?.mode === right?.mode && left?.object === right?.object;
}

function mergeBase(root: string, left: string, right: string): string {
  return git(root, ["merge-base", left, right], [1]).trim();
}

function trustedUpstreamTip(root: string): string {
  const remote = git(root, ["remote", "get-url", "upstream"], [2, 128]).trim();
  const repository = parseRepositoryIdentity(remote);
  if (
    mappedRepositoryLayer(readWorkspaceConfig(root), repository) !==
    "singlepage"
  )
    return "";
  // Use only the fetched default branch, or main when no remote HEAD exists.
  for (const ref of [
    "refs/remotes/upstream/HEAD",
    "refs/remotes/upstream/main",
  ]) {
    const tip = git(
      root,
      ["rev-parse", "--verify", `${ref}^{commit}`],
      [128],
    ).trim();
    if (tip) return tip;
  }
  return "";
}

function inheritedChanges(
  root: string,
  changes: IChange[],
  baseline: string,
  head: string,
): Set<string> {
  const proven = new Set<string>();
  if (!changes.length) return proven;
  const tip = trustedUpstreamTip(root);
  if (!tip) return proven;
  const trees = new Map<string, Map<string, IEntry>>();
  function readTree(revision: string) {
    let files = trees.get(revision);
    if (!files) {
      files = tree(root, revision);
      trees.set(revision, files);
    }
    return files;
  }

  // The common source revision handles merges even if upstream has moved on.
  // The fetched default branch also proves exact source updates imported by squash or cherry-pick.
  const revisions = new Set([head && mergeBase(root, head, tip), tip]);
  for (const revision of revisions) {
    if (!revision) continue;
    const files = readTree(revision);
    const hasRemoval = changes.some(
      (change) => !change.after && !proven.has(change.file),
    );
    const priorSource =
      baseline && hasRemoval ? mergeBase(root, baseline, revision) : "";
    const priorFiles = priorSource ? readTree(priorSource) : undefined;
    for (const change of changes) {
      const source = files.get(change.file);
      if (
        change.after
          ? sameEntry(change.after, source)
          : !source && sameEntry(change.before, priorFiles?.get(change.file))
      ) {
        proven.add(change.file);
      }
    }
    if (proven.size === changes.length) break;
  }

  // A cherry-pick or squash can import an older source without connecting the
  // histories. Require an exact change on the framework's default branch,
  // including the original entry, rather than accepting an arbitrary old blob.
  const pending = new Map(
    changes
      .filter(({ file }) => !proven.has(file))
      .map((change) => [change.file, change]),
  );
  if (pending.size) {
    const prior = baseline && mergeBase(root, baseline, tip);
    const history = readChanges(
      root,
      ["log", "--first-parent", "--diff-merges=first-parent", "--format="],
      [prior ? `${prior}..${tip}` : tip],
      [...pending.keys()],
    );
    for (const { file, before, after } of history) {
      const change = pending.get(file);
      if (
        change &&
        sameEntry(before, change.before) &&
        sameEntry(after, change.after)
      ) {
        proven.add(file);
      }
    }
  }
  return proven;
}

export function checkThoughts(root: string, mode?: CheckMode): string[] {
  if (!mode) return workingTreeErrors(root);
  const head = git(root, ["rev-parse", "--verify", "HEAD"], [128]).trim();
  let baseline = head;
  let revisions = ["--cached"];
  if ("base" in mode) {
    const base = git(root, [
      "rev-parse",
      "--verify",
      "--end-of-options",
      `${mode.base}^{commit}`,
    ]).trim();
    baseline = mergeBase(root, base, head);
    if (!baseline)
      throw new Error(`No common history between ${mode.base} and HEAD.`);
    revisions = [baseline, head];
  }
  const changes = readChanges(root, ["diff"], revisions);
  if (!changes.length) return [];
  const owner = resolveThoughtsLayer(root);
  const errors: string[] = [];
  const foreign: IChange[] = [];
  for (const change of changes) {
    if (change.file === template) continue;
    const { layer } = location(change.file);
    if (!layer) {
      if (change.after) errors.push(structuralError(change.file, owner));
    } else if (layer !== owner) {
      foreign.push(change);
    }
  }

  const inherited =
    owner === "startup"
      ? inheritedChanges(root, foreign, baseline, head)
      : new Set<string>();
  for (const change of foreign) {
    if (inherited.has(change.file)) continue;
    const reason =
      owner === "startup"
        ? "Cannot verify this change against the fetched framework source (path and Git object). "
        : "This change belongs to the startup layer. ";
    errors.push(
      `${JSON.stringify(change.file)} ${reason}Project-owned changes belong in ${expectedDirectory(change.file, owner)}.`,
    );
  }
  return errors;
}

function main(args: string[]): void {
  let mode: CheckMode | undefined;
  if (args.length === 1 && args[0] === "--staged") mode = { staged: true };
  else if (args.length === 2 && args[0] === "--base") mode = { base: args[1] };
  else if (args.length)
    throw new Error("Usage: check.ts [--staged | --base <revision>]");

  const root = git(process.cwd(), ["rev-parse", "--show-toplevel"]).trim();
  const errors = checkThoughts(root, mode);
  for (const error of errors) console.error(error);
  if (errors.length) process.exitCode = 1;
  else console.log("Thoughts paths passed.");
}

if (import.meta.main) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
