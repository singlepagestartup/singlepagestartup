import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  mkdir,
  mkdtemp,
  lstat,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { z } from "zod";
import type { ISeedResult } from "../configuration";

type Row = Record<string, unknown>;
interface ISnapshot {
  source: string;
  records: Map<string, Row[]>;
  mode: "dump" | "seed";
  publicFiles: Map<string, Row[]>;
  ids: Map<string, string>;
  validate: ((seeds: ISeedResult[]) => Promise<void>)[];
  applied: ISeedResult[];
  publicProjection: boolean;
}
interface IFileTransfer {
  (directory: string, records: readonly Row[]): Promise<void>;
}
export const snapshotScope = new AsyncLocalStorage<ISnapshot>();
const recordsSchema = z.array(z.record(z.string(), z.unknown()));
const manifestSchema = z.object({
  version: z.literal(1),
  release: z.string().uuid(),
  source: z.string().trim().min(1).max(128),
  entities: z.record(z.string(), z.number().int().nonnegative()),
  files: z.record(z.string(), z.string().regex(/^[a-f0-9]{64}$/)),
});
const manifestName = "manifest.json";

async function inventory(
  root: string,
  directory = root,
  result: Record<string, string> = {},
) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    const key = relative(root, path);
    if (entry.isDirectory()) {
      await inventory(root, path, result);
    } else if (!entry.isFile()) {
      throw new Error("Invalid snapshot entry");
    } else if (key !== manifestName) {
      const digest = createHash("sha256");
      for await (const chunk of createReadStream(path)) {
        digest.update(chunk);
      }
      result[key] = digest.digest("hex");
    }
  }
  return result;
}

async function verifyLocation(location: string) {
  if (
    !isAbsolute(location) ||
    resolve(location) === dirname(resolve(location))
  ) {
    throw new Error(
      "Snapshot location must be an absolute directory outside the project",
    );
  }
  const project = await realpath(process.cwd());
  const parent = await realpath(dirname(location));
  // The API is run with apps/api as its working directory.
  const workspace = project.endsWith(join("apps", "api"))
    ? resolve(project, "../..")
    : project;
  const target = join(parent, relative(dirname(location), location));
  if (
    target === workspace ||
    target.startsWith(workspace + sep) ||
    workspace.startsWith(target + sep)
  ) {
    throw new Error("Snapshot must be outside the code and image context");
  }
}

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

export async function exportRecordSnapshot(input: {
  directory: string;
  source: string;
  dump: () => Promise<void>;
  files?: IFileTransfer;
  publishPublic?: boolean;
}) {
  const directory = resolve(input.directory);
  if (!isAbsolute(input.directory)) {
    throw new Error("DUMP_SNAPSHOT_DIR must be absolute");
  }
  await mkdir(dirname(directory), { recursive: true, mode: 0o700 });
  await verifyLocation(directory);
  const existingTarget = await lstat(directory).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
      return undefined;
    },
  );
  if (existingTarget && !existingTarget.isDirectory()) {
    throw new Error("Refusing to replace a file or symbolic link");
  }
  const existing: string[] = await readdir(directory).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") {
        throw error;
      }
      return [];
    },
  );
  if (
    existing.length &&
    (!existing.includes(manifestName) ||
      existing.some(
        (name) => ![manifestName, "records", "objects"].includes(name),
      ))
  ) {
    throw new Error("Refusing to replace an unrelated directory");
  }
  if (existing.length) {
    const previous = manifestSchema.parse(
      JSON.parse(await readFile(join(directory, manifestName), "utf8")),
    );
    if (previous.source !== input.source) {
      throw new Error("Refusing to replace another installation's snapshot");
    }
  }
  const records = new Map<string, Row[]>();
  const publicFiles = new Map<string, Row[]>();
  const stage = await mkdtemp(directory + ".tmp-");
  const swaps = [{ stage, target: directory }];
  try {
    await mkdir(join(stage, "records"), { mode: 0o700 });
    await mkdir(join(stage, "objects"), { mode: 0o700 });
    await snapshotScope.run(
      {
        mode: "dump",
        publicProjection: input.publishPublic !== false,
        validate: [],
        applied: [],
        source: input.source,
        records,
        publicFiles,
        ids: new Map(),
      },
      input.dump,
    );
    const entities: Record<string, number> = {};
    for (const [resource, rows] of records) {
      if (!/^[a-zA-Z0-9_.-]+$/.test(resource)) {
        throw new Error("Invalid snapshot resource");
      }
      entities[resource] = rows.length;
      await writeFile(
        join(stage, "records", resource + ".json"),
        JSON.stringify(rows),
        { mode: 0o600 },
      );
    }
    await input.files?.(
      join(stage, "objects"),
      records.get("file-storage.model.file") ?? [],
    );
    const manifest = manifestSchema.parse({
      version: 1,
      source: input.source,
      release: randomUUID(),
      entities,
      files: await inventory(stage),
    });
    await writeFile(join(stage, manifestName), JSON.stringify(manifest), {
      mode: 0o600,
    });
    if (input.publishPublic !== false) {
      for (const [target, rows] of publicFiles) {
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
            throw new Error("Unexpected entry in public data directory");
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
    }
    await publish(swaps);
    return manifest;
  } finally {
    for (const item of swaps) {
      await rm(item.stage, { recursive: true, force: true });
    }
  }
}

export async function importRecordSnapshot(input: {
  directory: string;
  release?: string;
  seed: () => Promise<void>;
  files?: IFileTransfer;
}) {
  if (!isAbsolute(input.directory)) {
    throw new Error("SEED_SNAPSHOT_DIR must be absolute");
  }
  const directory = await realpath(input.directory);
  await verifyLocation(directory);
  const entries = await inventory(directory);
  const manifest = manifestSchema.parse(
    JSON.parse(await readFile(join(directory, manifestName), "utf8")),
  );
  if (input.release !== undefined && manifest.release !== input.release) {
    throw new Error("Snapshot release mismatch");
  }
  if (
    Object.keys(entries).length !== Object.keys(manifest.files).length ||
    Object.entries(manifest.files).some(
      ([name, digest]) => entries[name] !== digest,
    )
  ) {
    throw new Error("Incomplete or corrupt snapshot");
  }
  const records = new Map<string, Row[]>();
  for (const [resource, count] of Object.entries(manifest.entities)) {
    if (
      !/^[a-zA-Z0-9_.-]+$/.test(resource) ||
      !entries["records/" + resource + ".json"]
    ) {
      throw new Error("Missing snapshot resource");
    }
    const rows = recordsSchema.parse(
      JSON.parse(
        await readFile(join(directory, "records", resource + ".json"), "utf8"),
      ),
    );
    if (
      rows.length !== count ||
      rows.some(
        (row) => typeof row.id !== "string" || !Object.hasOwn(row, "deletedAt"),
      ) ||
      new Set(rows.map((row) => row.id)).size !== count
    ) {
      throw new Error("Invalid snapshot records for " + resource);
    }
    records.set(resource, rows);
  }
  return snapshotScope.run(
    {
      mode: "seed",
      publicProjection: false,
      validate: [],
      applied: [],
      source: manifest.source,
      records,
      publicFiles: new Map(),
      ids: new Map(),
    },
    async () => {
      await input.files?.(
        join(directory, "objects"),
        records.get("file-storage.model.file") ?? [],
      );
      await input.seed();
      const scope = snapshotScope.getStore()!;
      for (const check of scope.validate) {
        await check(scope.applied);
      }
      const totals = {
        entities: scope.applied.length,
        rows: 0,
        deleted: 0,
        remapped: 0,
        retainedNewer: 0,
      };
      for (const result of scope.applied) {
        const key = [result.module, result.type, result.name].join(".");
        if (records.get(key)?.length !== result.seeds.length)
          throw new Error("Unreconciled snapshot count for " + key);
        for (const row of result.seeds) {
          totals.rows++;
          if (row.new.deletedAt) totals.deleted++;
          if (row.new.id !== row.dump.id) totals.remapped++;
          if (
            new Date(row.new.updatedAt).getTime() >
            Date.parse(row.dump.updatedAt)
          )
            totals.retainedNewer++;
        }
      }
      return totals;
    },
  );
}
