import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, readFile, readdir, realpath, rename } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// Neither the deployment controller nor the Swarm managers install app packages.
// The API validates the records and their dependencies again before import.
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

async function verify(directory, expected) {
  const manifestPath = join(directory, "manifest.json");
  if (
    !(await lstat(directory)).isDirectory() ||
    !(await lstat(manifestPath)).isFile()
  ) {
    throw new Error("Missing snapshot");
  }
  const bytes = await readFile(manifestPath);
  const { version, source, release, entities, files } = JSON.parse(bytes);
  if (
    version !== 1 ||
    typeof source !== "string" ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(source) ||
    typeof release !== "string" ||
    !uuid.test(release) ||
    (expected && release !== expected) ||
    !entities ||
    typeof entities !== "object" ||
    Array.isArray(entities) ||
    !files ||
    typeof files !== "object" ||
    Array.isArray(files)
  ) {
    throw new Error("Invalid snapshot manifest");
  }
  const pending = new Map(Object.entries(files));
  const resources = new Map();
  for (const [resource, count] of Object.entries(entities)) {
    if (
      !/^[a-zA-Z0-9_.-]+$/.test(resource) ||
      !Number.isSafeInteger(count) ||
      count < 0 ||
      !pending.has(`records/${resource}.json`)
    ) {
      throw new Error("Missing snapshot resource");
    }
    resources.set(`records/${resource}.json`, count);
  }
  async function check(folder) {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) {
        await check(path);
        continue;
      }
      const key = relative(directory, path);
      if (!entry.isFile() || !pending.has(key)) {
        throw new Error("Unexpected snapshot entry");
      }
      const hash = createHash("sha256");
      if (key.startsWith("records/")) {
        const content = await readFile(path);
        const records = JSON.parse(content);
        if (!Array.isArray(records) || records.length !== resources.get(key)) {
          throw new Error("Snapshot record count mismatch");
        }
        hash.update(content);
      } else {
        for await (const chunk of createReadStream(path)) {
          hash.update(chunk);
        }
      }
      if (hash.digest("hex") !== pending.get(key)) {
        throw new Error("Corrupt snapshot");
      }
      pending.delete(key);
    }
  }
  for (const folder of ["records", "objects"]) {
    const path = join(directory, folder);
    if (!(await lstat(path)).isDirectory()) {
      throw new Error("Missing snapshot directory");
    }
    await check(path);
  }
  if (pending.size || (await readdir(directory)).length !== 3) {
    throw new Error("Incomplete snapshot");
  }
  return { bytes, release, source };
}

async function pack(archive) {
  const {
    DUMP_SNAPSHOT_DIR,
    DATABASE_NAME,
    SNAPSHOT_SOURCE,
    SEED_SNAPSHOT_RELEASE,
  } = process.env;
  const directory =
    DUMP_SNAPSHOT_DIR ||
    join(homedir(), ".local", "state", "sps", DATABASE_NAME, "snapshot");
  if (!isAbsolute(directory)) {
    throw new Error("Invalid snapshot path");
  }
  try {
    await lstat(directory);
  } catch (error) {
    if (
      error.code === "ENOENT" &&
      !DUMP_SNAPSHOT_DIR &&
      !SEED_SNAPSHOT_RELEASE &&
      !SNAPSHOT_SOURCE
    ) {
      return "";
    }
    throw error;
  }
  const root = await realpath(
    fileURLToPath(new URL("../../../", import.meta.url)),
  );
  const location = await realpath(directory);
  if (
    location === root ||
    location.startsWith(root + sep) ||
    root.startsWith(location + sep)
  ) {
    throw new Error("Snapshot must be outside the checkout");
  }
  const { release, source } = await verify(directory, SEED_SNAPSHOT_RELEASE);
  if (source !== (SNAPSHOT_SOURCE || DATABASE_NAME)) {
    throw new Error("Unexpected snapshot source");
  }
  execFileSync(
    "tar",
    ["-czf", archive, "-C", directory, "manifest.json", "records", "objects"],
    {
      stdio: "ignore",
      env: { PATH: process.env.PATH, COPYFILE_DISABLE: "1" },
    },
  );
  return release;
}

async function publish(stage, expected) {
  if (!expected || !uuid.test(expected)) {
    throw new Error("Missing release");
  }
  const { release, bytes } = await verify(stage, expected);
  const target = join(dirname(stage), release);
  try {
    await rename(stage, target);
  } catch (error) {
    if (error.code !== "EEXIST" && error.code !== "ENOTEMPTY") {
      throw error;
    }
    // A retry can reuse a complete release. Never edit a live bind mount.
    const previous = await verify(target, release);
    if (!previous.bytes.equals(bytes)) {
      throw new Error("Conflicting snapshot release");
    }
  }
}

try {
  const [command, path, release] = process.argv.slice(2);
  if (command === "pack") {
    console.log(await pack(path));
  } else if (command === "publish") {
    await publish(path, release);
  } else {
    throw new Error("Unknown snapshot operation");
  }
} catch {
  // File names, record values and the original source location are private.
  console.error("Could not verify or deliver the requested seed snapshot.");
  process.exitCode = 1;
}
