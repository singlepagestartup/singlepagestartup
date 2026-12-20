/**
 * BDD Suite: Local installation, one-time Swarm setup and normal startup.
 * Given the selected startup mode and a migration or seed outcome,
 * When the entry point runs,
 * Then only requested steps run and failures stop the sequence.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const configured =
  "RBAC_SUBJECT_IDENTITY_EMAIL=owner@example.test\nRBAC_SUBJECT_IDENTITY_PASSWORD=private # $a=b\n";
async function runStartup(
  failingTarget = "",
  mode = "api",
  credentials = configured,
) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "sps-api-startup-"));
  try {
    for (const name of ["start.sh", "migrate.sh", "up.sh"]) {
      await copyFile(
        new URL(`../../${name}`, import.meta.url),
        path.join(directory, name),
      );
    }
    const log = path.join(directory, "commands.log");
    await writeFile(
      path.join(directory, "bun"),
      '#!/bin/bash\nprintf "bun %s\\n" "$*" >> "$STARTUP_LOG"\nif [ "bun $*" = "$FAILING_TARGET" ]; then exit 17; fi\n',
      { mode: 0o755 },
    );
    await writeFile(
      path.join(directory, "create_env.sh"),
      "#!/bin/bash\nexit 0\n",
      { mode: 0o755 },
    );
    await writeFile(
      path.join(directory, "npx"),
      '#!/bin/bash\nprintf "%s\\n" "$*" >> "$STARTUP_LOG"\nif [ "$*" = "$FAILING_TARGET" ]; then exit 17; fi\n',
      { mode: 0o755 },
    );
    await writeFile(
      path.join(directory, "npm"),
      '#!/bin/bash\nprintf "npm %s\\n" "$*" >> "$STARTUP_LOG"\n',
      { mode: 0o755 },
    );
    for (const app of ["db", "redis", "api"]) {
      await mkdir(path.join(directory, "apps", app), { recursive: true });
    }
    for (const app of ["db", "redis"]) {
      await writeFile(
        path.join(directory, "apps", app, "up.sh"),
        "#!/bin/bash\nexit 0\n",
        { mode: 0o755 },
      );
    }
    await writeFile(
      path.join(directory, "apps/api/create_rbac_subject.sh"),
      '#!/bin/bash\necho "create-admin${1:+ $1}" >> "$STARTUP_LOG"\nif [ "$FAILING_TARGET" = create-admin ]; then exit 17; fi\n',
      { mode: 0o755 },
    );
    await writeFile(path.join(directory, "apps/api/.env"), credentials);
    const args = mode === "local" ? ["up.sh"] : ["start.sh", mode];
    const result = spawnSync("bash", args, {
      cwd: directory,
      env: {
        ...process.env,
        PATH: `${directory}:${process.env.PATH}`,
        START_LLM: "false",
        STARTUP_LOG: log,
        FAILING_TARGET: failingTarget,
      },
      encoding: "utf8",
    });
    return {
      status: result.status,
      stderr: result.stderr,
      commands: (await readFile(log, "utf8").catch(() => ""))
        .trim()
        .split("\n")
        .filter(Boolean),
      output: result.stdout + result.stderr,
    };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test("API starts only after infrastructure, model migrations and seed complete", async () => {
  const result = await runStartup();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.commands.slice(0, 2), [
    "bun --cwd apps/api src/db/check-application-role.ts",
    "nx run @sps/providers-db:repository-migrate",
  ]);
  assert.ok(result.commands.includes("nx run @sps/social:repository-migrate"));
  assert.deepEqual(result.commands.slice(-3), [
    "nx run @sps/providers-db:consistency-finalize",
    "nx run api:db:seed",
    "npm run api:start",
  ]);
});

for (const target of [
  "bun --cwd apps/api src/db/check-application-role.ts",
  "nx run @sps/providers-db:repository-migrate",
  "nx run @sps/social:repository-migrate",
  "nx run @sps/providers-db:consistency-finalize",
  "nx run api:db:seed",
]) {
  test(`API remains stopped when ${target} fails`, async () => {
    const result = await runStartup(target);
    assert.equal(result.status, 17, result.stderr);
    assert.equal(result.commands.at(-1), target);
    assert.ok(!result.commands.includes("npm run api:start"));
  });
}

test("local setup without a configured administrator only runs migrations", async () => {
  for (const pair of [
    "",
    "RBAC_SUBJECT_IDENTITY_EMAIL=\nRBAC_SUBJECT_IDENTITY_PASSWORD=\n",
    "RBAC_SUBJECT_IDENTITY_EMAIL=admin@example.com\nRBAC_SUBJECT_IDENTITY_PASSWORD=previously-generated\n",
  ]) {
    const ordinary = await runStartup("", "local", pair);
    assert.equal(ordinary.status, 0, ordinary.stderr);
    assert.deepEqual(ordinary.commands, ["nx run api:db:migrate"]);
  }
});

test("local setup seeds and reconciles the configured administrator with no flag", async () => {
  const install = await runStartup("", "local");
  assert.equal(install.status, 0, install.stderr);
  assert.deepEqual(install.commands, [
    "nx run api:db:migrate",
    "nx run api:db:seed",
    "create-admin",
  ]);
  assert.doesNotMatch(install.output, /private|owner@example/);
});

test("incomplete administrator settings stop setup before migration without exposing secrets", async () => {
  for (const field of configured.trim().split("\n")) {
    const result = await runStartup("", "local", field);
    assert.notEqual(result.status, 0);
    assert.deepEqual(result.commands, []);
    assert.match(result.stderr, /RBAC_SUBJECT_IDENTITY/);
    assert.doesNotMatch(result.output, /private|owner@example/);
  }
});

test("the Swarm installation task reads secrets after seed and exits without serving HTTP", async () => {
  const result = await runStartup("", "first-admin");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.commands.slice(-3), [
    "nx run @sps/providers-db:consistency-finalize",
    "nx run api:db:seed",
    "create-admin --swarm",
  ]);
  assert.ok(!result.commands.includes("npm run api:start"));
});

for (const mode of ["local", "first-admin"]) {
  for (const target of ["nx run api:db:seed", "create-admin"]) {
    test(`${mode} propagates failure of ${target} without starting the API`, async () => {
      const result = await runStartup(target, mode);
      assert.equal(result.status, 17, result.stderr);
      assert.equal(
        result.commands.at(-1),
        target === "create-admin" && mode === "first-admin"
          ? "create-admin --swarm"
          : target,
      );
    });
  }
}

async function runNxStartup(mode, failingTarget = "") {
  const directory = await mkdtemp(path.join(os.tmpdir(), "sps-api-direct-"));
  const repository = fileURLToPath(new URL("../../", import.meta.url));
  try {
    await mkdir(path.join(directory, "apps/api"), { recursive: true });
    await writeFile(path.join(directory, "nx.json"), "{}");
    await writeFile(path.join(directory, "package.json"), '{"private":true}');
    await copyFile(
      new URL("../../apps/api/project.json", import.meta.url),
      path.join(directory, "apps/api/project.json"),
    );
    await copyFile(
      new URL("../../migrate.sh", import.meta.url),
      path.join(directory, "migrate.sh"),
    );
    await mkdir(path.join(directory, "node_modules/.bin"), { recursive: true });
    await symlink(
      path.join(repository, "node_modules/nx"),
      path.join(directory, "node_modules/nx"),
      "dir",
    );
    const log = path.join(directory, "commands.log");
    await writeFile(log, "");
    for (const executable of ["npx", "bun"]) {
      await writeFile(
        path.join(directory, "node_modules/.bin", executable),
        '#!/bin/bash\nprintf "%s %s\\n" "' +
          executable +
          '" "$*" >> "$STARTUP_LOG"\nif [ "$*" = "$FAILING_TARGET" ]; then exit 17; fi\n',
        { mode: 0o755 },
      );
    }
    const result = spawnSync(
      process.execPath,
      [path.join(repository, "node_modules/.bin/nx"), "run", `api:${mode}`],
      {
        cwd: directory,
        env: {
          ...process.env,
          PATH: `${directory}:${process.env.PATH}`,
          NX_DAEMON: "false",
          NX_ISOLATE_PLUGINS: "false",
          NX_SKIP_NX_CACHE: "true",
          STARTUP_LOG: log,
          FAILING_TARGET: failingTarget,
        },
        encoding: "utf8",
        timeout: 30000,
      },
    );
    const commands = (await readFile(log, "utf8")).trim().split("\n");
    return { ...result, commands };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

for (const mode of ["dev", "start"]) {
  test(`direct api:${mode} launches Bun without migrations or seeding`, async () => {
    const result = await runNxStartup(mode);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.deepEqual(result.commands, [`bun run ${mode}`]);
  });
}

test("explicit database migration stops when infrastructure migration fails", async () => {
  const result = await runNxStartup(
    "db:migrate",
    "nx run @sps/providers-db:repository-migrate",
  );
  assert.notEqual(result.status, 0);
  assert.equal(
    result.commands.at(-1),
    "npx nx run @sps/providers-db:repository-migrate",
  );
  assert.equal(
    result.commands[0],
    "bun --cwd apps/api src/db/check-application-role.ts",
  );
  assert.ok(!result.commands.includes("bun run start"));
});
