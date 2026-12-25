/**
 * BDD Suite: inherited fields and entity-owned migrations.
 * Given freshly generated entities and saved records from their initial schema.
 * When Startup adds fields and the individual repositories migrate.
 * Then the public APIs, constraints, and consistency subscriptions use those fields.
 */
import type { Tree } from "@nx/devkit";
import { spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { FsTree } from "nx/src/generators/tree";
import pluralize from "pluralize";
import { modelGenerator } from "../../../../tools/plugins/sps-generator-plugin/src/generators/model/generator";
import { relationGenerator } from "../../../../tools/plugins/sps-generator-plugin/src/generators/relation/generator";
import { moduleDependencyContract } from "../../../../tools/plugins/sps-generator-plugin/src/utils/service-registries";
import type {
  FixtureRequest,
  IClaim,
  IEntity,
  ILegacyRecords,
} from "./startup-fields.fixture";

const workspace = resolve(__dirname, "../../../..");
const moduleDirectory = "libs/modules/startup";
const repositoryDirectory = "backend/repository/database";
const marker = "STARTUP_FIELDS_RESULT=";

function run(
  command: string,
  args: string[],
  cwd = workspace,
  env: NodeJS.ProcessEnv = process.env,
) {
  const result = spawnSync(command, args, {
    cwd,
    env,
    encoding: "utf8",
    timeout: 60000,
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || String(result.error));
  }
  return `${result.stdout}\n${result.stderr}`;
}

function runBun<T>(request: FixtureRequest): T {
  const output = run("bun", [
    "--tsconfig-override",
    join(workspace, "tsconfig.base.json"),
    `--env-file=${join(workspace, "apps/api/.env")}`,
    join(__dirname, "startup-fields.fixture.ts"),
    JSON.stringify(request),
  ]);
  const line = output
    .split("\n")
    .reverse()
    .find((entry) => entry.startsWith(marker));
  if (!line)
    throw new Error(`Missing fixture result for ${request.phase}\n${output}`);
  return JSON.parse(line.slice(marker.length)) as T;
}

function read(tree: Tree, path: string) {
  const source = tree.read(path, "utf8");
  if (source === null) throw new Error(`Missing generated file ${path}`);
  return source;
}

function makeTree(directory: string) {
  function seed(path: string, content: string) {
    const file = join(directory, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  seed(
    "package.json",
    JSON.stringify({ name: "startup-fields-fixture", private: true }),
  );
  seed(
    "nx.json",
    JSON.stringify({
      targetDefaults: { build: { cache: true }, lint: { cache: true } },
    }),
  );
  seed(
    "tsconfig.base.json",
    JSON.stringify({ compilerOptions: { paths: {} } }),
  );
  seed(moduleDependencyContract, "1. `startup`\n");
  for (const local of [
    "project.json",
    "backend/app/api/src/lib/apps.ts",
    "backend/app/api/src/lib/bootstrap.ts",
    "frontend/component/src/lib/admin/Component.tsx",
    "frontend/component/src/lib/admin/ClientComponent.tsx",
    "frontend/component/src/lib/admin/widget/Component.tsx",
    "frontend/component/src/lib/admin/widget/ClientComponent.tsx",
    "models/widget/frontend/component/src/lib/singlepage/admin/form/interface.ts",
    "models/widget/frontend/component/src/lib/singlepage/admin/form/ClientComponent.tsx",
  ]) {
    const path = `${moduleDirectory}/${local}`;
    seed(path, readFileSync(join(workspace, path), "utf8"));
  }
  return new FsTree(directory, false);
}

function repository(entity: IEntity) {
  return join(workspace, entity.directory, repositoryDirectory);
}

function generateMigrations(tree: Tree, entity: IEntity) {
  const project = JSON.parse(read(tree, `${moduleDirectory}/project.json`));
  const commands: Array<{ command: string }> =
    project.targets[`${entity.target}:repository-generate`].options.commands;
  for (const { command } of commands) {
    const [executable, ...args] = command.split(" ");
    if (executable !== "drizzle-kit") {
      throw new Error(`Unexpected repository generation command ${command}`);
    }
    // Execute the generated target's actual Drizzle commands. Its project file
    // remains in the virtual Tree so the real module's targets are untouched.
    const output = run(
      process.execPath,
      [join(workspace, "node_modules/drizzle-kit/bin.cjs"), ...args],
      repository(entity),
    );
    if (
      args[0] === "generate" &&
      !/\b1 tables?\b/.test(output.replace(/\x1b\[[0-9;]*m/g, ""))
    ) {
      throw new Error(
        `Drizzle Kit did not load exactly one owner table for ${entity.directory}:\n${output}`,
      );
    }
  }
}

function migrate(tree: Tree, entity: IEntity, claim: IClaim) {
  const project = JSON.parse(read(tree, `${moduleDirectory}/project.json`));
  const target = project.targets[`${entity.target}:repository-migrate`].options;
  for (const { command } of target.commands as Array<{ command: string }>) {
    if (command !== "bun run ./src/lib/migrate.ts") {
      throw new Error(`Unexpected repository migration command ${command}`);
    }
    const output = run(
      "bun",
      [
        "run",
        "--tsconfig-override",
        join(workspace, "tsconfig.base.json"),
        `--env-file=${join(workspace, target.envFile)}`,
        `--preload=${join(__dirname, "startup-fields.fixture.ts")}`,
        "./src/lib/migrate.ts",
      ],
      repository(entity),
      {
        ...process.env,
        SPS_STARTUP_FIELDS_DATABASE_FINGERPRINT: claim.database,
      },
    );
    const resource = claim.resources.find(
      ({ directory }) => directory === entity.directory,
    );
    if (!resource) throw new Error(`Unclaimed fixture ${entity.directory}`);
    expect(output).toContain(
      "STARTUP_FIELDS_MIGRATION_DATABASE_CONFIRMED=true",
    );
    try {
      runBun({
        phase: "assert-migrated",
        claim: { ...claim, resources: [resource] },
      });
    } catch (error) {
      throw new Error(
        `Repository target '${command}' returned exit 0 for ${entity.directory} but validation failed.\n${output}`,
        { cause: error },
      );
    }
  }
}

function migrationHistory(entity: IEntity) {
  const directory = join(repository(entity), "src/lib/migrations");
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const file = join(entry.parentPath, entry.name);
      return [relative(directory, file), readFileSync(file, "utf8")];
    })
    .sort(([a], [b]) => a.localeCompare(b));
}

function materialize(tree: Tree, entity: IEntity) {
  for (const change of tree.listChanges()) {
    if (!change.path.startsWith(`${entity.directory}/`) || !change.content)
      continue;
    // Only the owning backend and model SDK are needed by repository targets.
    const name = change.path.slice(entity.directory.length + 1);
    if (!name.startsWith("backend/") && !name.startsWith("sdk/model/"))
      continue;
    const path = join(workspace, change.path);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, change.content);
  }
}

it("migrates Startup model and relation fields, preserves existing records and invalidates their repository reads", async () => {
  const suffix = randomBytes(3)
    .toString("hex")
    .replace(/\d/g, (value) => String.fromCharCode(103 + Number(value)));
  const modelName = `ia${suffix}`;
  const endpointName = `ib${suffix}`;
  const relationName = `${pluralize(modelName)}-to-${pluralize(endpointName)}`;
  const model: IEntity = {
    directory: `${moduleDirectory}/models/${modelName}`,
    target: `models:${modelName}`,
  };
  const endpoint: IEntity = {
    directory: `${moduleDirectory}/models/${endpointName}`,
    target: `models:${endpointName}`,
  };
  const relation: IEntity = {
    directory: `${moduleDirectory}/relations/${relationName}`,
    target: `relations:${relationName}`,
  };
  const entities = [model, endpoint, relation];
  const scratch = join(workspace, "tmp");
  mkdirSync(scratch, { recursive: true });
  const treeDirectory = mkdtempSync(join(scratch, "startup-fields-tree-"));
  const previousInit = process.env.INIT_CWD;
  const previous = process.env.NX_DRY_RUN;
  const materialized: IEntity[] = [];
  let claim: IClaim | undefined;
  const auth = `startup-fields-${randomUUID()}`;
  const modelOptions = { module: "startup", action: "create" } as const;
  const relationOptions = {
    ...modelOptions,
    relation_name: relationName,
    left_model_name: modelName,
    left_module_name: "startup",
    right_model_name: endpointName,
    right_module_name: "startup",
  } as const;
  process.env.NX_DRY_RUN = "true";
  process.env.INIT_CWD = workspace;
  try {
    const tree = makeTree(treeDirectory);
    await modelGenerator(tree, { ...modelOptions, name: modelName });
    await modelGenerator(tree, { ...modelOptions, name: endpointName });
    await relationGenerator(tree, relationOptions);
    for (const entity of entities) {
      expect(existsSync(join(workspace, entity.directory))).toBe(false);
      // Record ownership as soon as mkdir succeeds so partial writes are removed.
      mkdirSync(join(workspace, entity.directory));
      materialized.push(entity);
      materialize(tree, entity);
    }
    claim = runBun<IClaim>({ phase: "claim", entities });
    const initialHistory = new Map<
      IEntity,
      ReturnType<typeof migrationHistory>
    >();
    for (const entity of entities) {
      generateMigrations(tree, entity);
      const history = migrationHistory(entity);
      const sql = history.filter(([file]) => file.endsWith(".sql"));
      expect(sql).toHaveLength(1);
      const resource = claim.resources.find(
        ({ directory }) => directory === entity.directory,
      );
      expect(sql[0][1]).toContain(`CREATE TABLE "${resource?.table}"`);
      initialHistory.set(entity, history);
      migrate(tree, entity, claim);
    }
    const legacy = runBun<ILegacyRecords>({ phase: "legacy", entities, claim });

    const customFields = new Map<string, string>();
    for (const entity of [model, relation]) {
      const field = `${entity.directory}/${repositoryDirectory}/src/lib/fields/startup.ts`;
      const original = read(tree, field);
      const source = `${original.includes('from "drizzle-orm/pg-core"') ? "" : 'import * as pgCore from "drizzle-orm/pg-core";\n'}${original.replace("...parentFields,", '...parentFields,\n  projectReference: pgCore.uuid("project_reference"),')}`;
      customFields.set(field, source);
      tree.write(field, source);
    }
    await modelGenerator(tree, { ...modelOptions, name: modelName });
    await relationGenerator(tree, relationOptions);
    for (const [field, content] of customFields) {
      expect(read(tree, field)).toBe(content);
      writeFileSync(join(workspace, field), content);
    }
    for (const entity of [model, relation]) {
      generateMigrations(tree, entity);
      const migrated = migrationHistory(entity);
      const sqlCount = (history: ReturnType<typeof migrationHistory>) =>
        history.filter(([name]) => name.endsWith(".sql")).length;
      expect(sqlCount(migrated)).toBe(
        sqlCount(initialHistory.get(entity)!) + 1,
      );
      generateMigrations(tree, entity);
      expect(migrationHistory(entity)).toEqual(migrated);
      migrate(tree, entity, claim);
    }
    expect(migrationHistory(endpoint)).toEqual(initialHistory.get(endpoint));
    expect(runBun({ phase: "verify", entities, legacy, claim, auth })).toEqual({
      model: true,
      relation: true,
      constraints: true,
      invalidated: true,
    });
  } finally {
    try {
      if (claim) runBun({ phase: "cleanup", claim, auth });
    } finally {
      for (const entity of materialized.reverse()) {
        rmSync(join(workspace, entity.directory), {
          recursive: true,
          force: true,
        });
      }
      rmSync(treeDirectory, { recursive: true, force: true });
      if (previousInit === undefined) delete process.env.INIT_CWD;
      else process.env.INIT_CWD = previousInit;
      if (previous === undefined) delete process.env.NX_DRY_RUN;
      else process.env.NX_DRY_RUN = previous;
    }
  }
}, 240000);
