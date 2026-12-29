import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import type { IDumpResult } from "../configuration";

type Rows = IDumpResult["dumps"];
interface IDump {
  directory?: string;
  files: Map<string, Rows>;
  entities: Record<string, number>;
}
const scope = new AsyncLocalStorage<IDump>();

async function publish(pairs: { stage: string; target: string }[]) {
  const swaps: { target: string; backup?: string }[] = [];
  try {
    for (const { stage, target } of pairs) {
      const backup = target + ".previous-" + randomUUID();
      let previous: string | undefined;
      try {
        await rename(target, backup);
        previous = backup;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
          throw error;
        }
      }
      swaps.push({ target, backup: previous });
      await rename(stage, target);
    }
  } catch (error) {
    for (const { target, backup } of swaps.reverse()) {
      await rm(target, { recursive: true, force: true });
      if (backup) {
        await rename(backup, target);
      }
    }
    throw error;
  }
  for (const { backup } of swaps) {
    if (backup) {
      await rm(backup, { recursive: true, force: true });
    }
  }
}

// Publish all enabled directories together. A failed export must never leave a
// permission in one revision and its restrictions in another.
async function writeDirectories(files: Map<string, Rows>) {
  const swaps: { stage: string; target: string }[] = [];
  try {
    for (const [target, rows] of files) {
      await mkdir(dirname(target), { recursive: true });
      const tmp = await mkdtemp(target + ".tmp-");
      swaps.push({ stage: tmp, target });
      const current = await readdir(target, { withFileTypes: true }).catch(
        (error: NodeJS.ErrnoException) => {
          if (error.code !== "ENOENT") {
            throw error;
          }
          return [];
        },
      );
      for (const entry of current) {
        if (!entry.isFile()) {
          throw new Error("Unexpected entry in dump directory");
        }
        if (!entry.name.endsWith(".json")) {
          await writeFile(
            join(tmp, entry.name),
            await readFile(join(target, entry.name)),
          );
        }
      }
      for (const row of rows) {
        if (typeof row.id !== "string" || !/^[a-zA-Z0-9_-]+$/.test(row.id)) {
          throw new Error("Invalid record ID");
        }
        await writeFile(
          join(tmp, row.id + ".json"),
          JSON.stringify(row, null, 2),
        );
      }
    }

    await publish(swaps);
  } finally {
    for (const item of swaps)
      await rm(item.stage, { recursive: true, force: true });
  }
}

export async function writeDump(directory: string, result: IDumpResult) {
  const state = scope.getStore();
  if (!state) return writeDirectories(new Map([[directory, result.dumps]]));
  const key = [result.module, result.type, result.name].join(".");
  const target = state.directory ? join(state.directory, key) : directory;
  if (state.files.has(target) || Object.hasOwn(state.entities, key)) {
    throw new Error("Duplicate dump configuration for " + key);
  }
  state.files.set(target, result.dumps);
  state.entities[key] = result.dumps.length;
}

export async function dumpRecords(
  dump: () => Promise<void>,
  directory?: string,
) {
  const files = new Map<string, Rows>();
  const entities: Record<string, number> = {};
  await scope.run({ files, entities, directory }, dump);
  await writeDirectories(files);
  return { entities };
}
