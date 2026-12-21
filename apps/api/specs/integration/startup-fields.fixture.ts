import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import { getTableColumns } from "drizzle-orm";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import {
  getPostgresClient,
  findMissingCapture,
  type ICaptureResource,
} from "@sps/shared-backend-database-config";
import {
  createAppAssembly,
  type IAppBootstrap,
  type IService,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import type { Hono } from "hono";
import { z, type ZodType } from "zod";
import { ConsistencyStore } from "@sps/providers-db/consistency";
import { readCaptureResource } from "../../../../libs/shared/backend/database/config/src/lib/migrate/capture";
import {
  consistencyContext,
  scopeDependencyKey,
  type IConsistencyReadContext,
} from "../../../../libs/shared/backend/api/src/lib/repository/database/context";

export interface IEntity {
  directory: string;
  target: string;
}

interface IResource {
  directory: string;
  table: string;
  journal: string;
  resource: string;
}

export interface IClaim {
  database: string;
  resources: IResource[];
}

export interface ILegacyRecords {
  modelId: string;
  endpointId: string;
  relationId: string;
}

interface IEntitySet {
  entities: IEntity[];
  claim: IClaim;
}

interface IVerification extends IEntitySet {
  legacy: ILegacyRecords;
  auth: string;
}

interface ICleanup {
  claim: IClaim;
  auth: string;
}

export type FixtureRequest =
  | { phase: "claim"; entities: IEntity[] }
  | { phase: "assert-migrated"; claim: IClaim }
  | ({ phase: "legacy" } & IEntitySet)
  | ({ phase: "verify" } & IVerification)
  | ({ phase: "cleanup" } & ICleanup);

type Row = Record<string, unknown>;
type EntityService = IService<Row>;
interface IEntityApp {
  hono: Hono;
}

interface ILoadedEntity extends IEntity {
  database: { Table: PgTable };
  sdk: { insertSchema: ZodType; selectSchema: ZodType<Row> };
  owner: IAppBootstrap<IEntityApp, EntityService>;
  descriptor: ICaptureResource;
  journal: string;
}

const pg = getPostgresClient();
const repositoryDirectory = "backend/repository/database";

async function load(entity: IEntity): Promise<ILoadedEntity> {
  const directory = join(process.cwd(), entity.directory);
  const database = await import(
    join(directory, repositoryDirectory, "index.ts")
  );
  const schema = join(directory, repositoryDirectory, "src/lib/schema.ts");
  const descriptor = await readCaptureResource(schema, database.Table);
  const { migrate } = await import(
    join(directory, repositoryDirectory, "src/lib/config.ts")
  );
  const sdk = await import(join(directory, "sdk/model/index.ts"));
  const owner = await import(
    join(directory, "backend/app/api/src/lib/bootstrap.ts")
  );
  return {
    ...entity,
    database,
    sdk,
    owner,
    descriptor,
    journal: migrate.migrationsTable,
  };
}

function foreignKeys(
  relation: ILoadedEntity,
  model: ILoadedEntity,
  endpoint: ILoadedEntity,
) {
  const config = getTableConfig(relation.database.Table);
  assert.equal(config.foreignKeys.length, 2);
  const fields = getTableColumns(relation.database.Table);
  const keyFor = (target: ILoadedEntity) => {
    const matches = config.foreignKeys
      .map((fk) => fk.reference())
      .filter(
        (fk) =>
          getTableConfig(fk.foreignTable).name ===
          getTableConfig(target.database.Table).name,
      );
    assert.equal(matches.length, 1);
    assert.equal(
      matches[0].foreignColumns[0],
      getTableColumns(target.database.Table).id,
    );
    const field = Object.entries(fields).find(
      ([, column]) => column === matches[0].columns[0],
    );
    assert(field);
    return field[0];
  };
  const left = keyFor(model);
  const right = keyFor(endpoint);
  assert.notEqual(fields[left].name, fields[right].name);
  return { left, right };
}

async function databaseIdentity() {
  const [identity] =
    await pg`SELECT current_database() AS database, inet_server_addr()::text AS address, inet_server_port() AS port, current_user AS role, current_schema() AS schema`;
  assert.equal(
    identity.schema,
    "public",
    "Fixture requires the normal public schema",
  );
  return createHash("sha256").update(JSON.stringify(identity)).digest("hex");
}

async function assertDatabase(claim: IClaim) {
  assert.equal(
    await databaseIdentity(),
    claim.database,
    "Fixture database changed",
  );
}

async function assertMigrated(claim: IClaim) {
  await assertDatabase(claim);
  for (const { resource, journal } of claim.resources) {
    const [status] =
      await pg`SELECT to_regclass(${resource}) IS NOT NULL AND to_regclass(${"drizzle." + journal}) IS NOT NULL AND EXISTS (SELECT 1 FROM sps_consistency.resource WHERE resource=${resource}) AS migrated`;
    assert(
      status.migrated,
      `Repository migration did not install ${resource} in the fixture database`,
    );
    const [entry] =
      await pg`SELECT count(*)::integer AS count FROM drizzle.${pg(journal)}`;
    assert(entry.count > 0, `Repository journal is empty for ${resource}`);
  }
}

async function claim(entities: IEntity[]): Promise<IClaim> {
  const resources: IResource[] = [];
  for (const entity of entities) {
    const loaded = await load(entity);
    const table = getTableConfig(loaded.database.Table).name;
    const { resource } = loaded.descriptor;
    const journal = loaded.journal;
    assert.equal(resource, "public." + table);
    assert(/^[a-z0-9_]+$/.test(table) && /^[a-z0-9_]+$/.test(journal));
    const [collision] =
      await pg`SELECT to_regclass(${resource}) IS NOT NULL OR to_regclass(${"drizzle." + journal}) IS NOT NULL OR EXISTS (SELECT 1 FROM sps_consistency.resource WHERE resource=${resource}) OR EXISTS (SELECT 1 FROM sps_consistency.state WHERE id=${"migration:" + resource}) AS occupied`;
    assert(!collision.occupied, "Fixture resource already exists " + resource);
    resources.push({ directory: entity.directory, table, journal, resource });
  }
  assert.equal(
    new Set(resources.map((resource) => resource.resource)).size,
    entities.length,
  );
  return { database: await databaseIdentity(), resources };
}

function idOf(row: Row | null): string {
  assert(row && typeof row.id === "string");
  return row.id;
}

async function legacy({
  entities,
  claim,
}: IEntitySet): Promise<ILegacyRecords> {
  await assertDatabase(claim);
  const [model, endpoint, relation] = await Promise.all(entities.map(load));
  const keys = foreignKeys(relation, model, endpoint);
  const assembly = createAppAssembly();
  const left = await model.owner.createService(assembly).create({
    data: {
      slug: "legacy-record",
      adminTitle: "Original model",
      variant: "hidden",
    },
  });
  const right = await endpoint.owner
    .createService(assembly)
    .create({ data: { slug: "legacy-label", adminTitle: "Original label" } });
  const linked = await relation.owner.createService(assembly).create({
    data: {
      [keys.left]: idOf(left),
      [keys.right]: idOf(right),
      orderIndex: 7,
      variant: "hidden",
    },
  });
  return {
    modelId: idOf(left),
    endpointId: idOf(right),
    relationId: idOf(linked),
  };
}

async function request(
  app: IEntityApp,
  method: "POST" | "PATCH",
  path: string,
  data: Row,
) {
  const form = new FormData();
  form.set("data", JSON.stringify(data));
  return app.hono.request(path, { method, body: form });
}

async function responseData(response: Response): Promise<Row> {
  return z
    .object({ data: z.record(z.string(), z.unknown()) })
    .parse(await response.json()).data;
}

async function track(
  service: EntityService,
  descriptor: ICaptureResource,
  reference: string,
  auth: string,
) {
  const store = new ConsistencyStore();
  const scope: IConsistencyReadContext = {
    dependencies: new Map(),
    resources: new Set(),
    complete: true,
    isCovered: (resource) => store.covered(resource),
  };
  const params: FindServiceProps["params"] = {
    filters: {
      and: [{ column: "projectReference", method: "eq", value: reference }],
    },
  };
  const rows = await consistencyContext.run(scope, () =>
    service.find({ params }),
  );
  assert.deepEqual(rows, []);
  assert(scope.complete);
  const key = scopeDependencyKey(
    descriptor.resource,
    "project_reference",
    reference,
  );
  assert.equal(scope.dependencies.get(key), "0");
  const { ref } = await store.register({
    auth,
    identity: descriptor.resource,
    dependencies: Object.fromEntries(scope.dependencies),
  });
  return { store, ref, key, params };
}

async function verify({ entities, legacy, auth, claim }: IVerification) {
  await assertDatabase(claim);
  const [model, endpoint, relation] = await Promise.all(entities.map(load));
  const keys = foreignKeys(relation, model, endpoint);
  const assembly = createAppAssembly();
  const modelApi = await model.owner.bootstrap(assembly);
  const relationApi = await relation.owner.bootstrap(assembly);
  const modelReference = randomUUID(),
    relationReference = randomUUID();
  const modelBefore = await modelApi.service.findById({ id: legacy.modelId });
  const relationBefore = await relationApi.service.findById({
    id: legacy.relationId,
  });
  assert(modelBefore && relationBefore);
  assert.equal(modelBefore.projectReference, null);
  assert.equal(modelBefore.adminTitle, "Original model");
  assert.equal(modelBefore.variant, "hidden");
  assert.equal(relationBefore.projectReference, null);
  assert.equal(relationBefore[keys.left], legacy.modelId);
  assert.equal(relationBefore[keys.right], legacy.endpointId);
  assert.equal(relationBefore.orderIndex, 7);
  assert.equal(relationBefore.variant, "hidden");

  const descriptors = [
    model.descriptor,
    endpoint.descriptor,
    relation.descriptor,
  ];
  assert.equal(model.descriptor.columns.projectReference, "project_reference");
  assert.equal(
    relation.descriptor.columns.projectReference,
    "project_reference",
  );
  assert.deepEqual(await findMissingCapture(pg, descriptors), []);
  assert(
    model.sdk.insertSchema.safeParse({
      slug: "valid",
      adminTitle: "Valid",
      projectReference: modelReference,
    }).success,
  );
  assert(
    !model.sdk.insertSchema.safeParse({
      slug: "valid",
      adminTitle: "Valid",
      projectReference: "invalid uuid",
    }).success,
  );
  assert(
    relation.sdk.insertSchema.safeParse({
      [keys.left]: legacy.modelId,
      [keys.right]: legacy.endpointId,
      projectReference: relationReference,
    }).success,
  );
  assert(
    !relation.sdk.insertSchema.safeParse({
      [keys.left]: legacy.modelId,
      [keys.right]: legacy.endpointId,
      projectReference: "invalid uuid",
    }).success,
  );
  const modelQuery = await track(
    modelApi.service,
    model.descriptor,
    modelReference,
    auth,
  );
  const relationQuery = await track(
    relationApi.service,
    relation.descriptor,
    relationReference,
    auth,
  );

  for (const [api, id, reference] of [
    [modelApi, legacy.modelId, modelReference],
    [relationApi, legacy.relationId, relationReference],
  ] as const) {
    const response = await request(api.app, "PATCH", "/" + id, {
      projectReference: reference,
    });
    assert.equal(response.status, 200, await response.clone().text());
    assert.equal((await responseData(response)).projectReference, reference);
  }
  const left = await modelApi.service.findById({ id: legacy.modelId });
  const linked = await relationApi.service.findById({ id: legacy.relationId });
  assert(left && linked);
  assert.equal(left.slug, "legacy-record");
  assert.equal(left.adminTitle, "Original model");
  assert.equal(left.variant, "hidden");
  assert.equal(linked[keys.left], legacy.modelId);
  assert.equal(linked[keys.right], legacy.endpointId);
  assert.equal(linked.orderIndex, 7);
  assert.equal(linked.variant, "hidden");
  assert.equal(
    model.sdk.selectSchema.parse(left).projectReference,
    modelReference,
  );
  assert.equal(
    relation.sdk.selectSchema.parse(linked).projectReference,
    relationReference,
  );
  for (const [query, service, id] of [
    [modelQuery, modelApi.service, left.id],
    [relationQuery, relationApi.service, linked.id],
  ] as const) {
    assert.deepEqual(await query.store.changed([query.ref], auth), [query.ref]);
    assert(BigInt((await query.store.versions([query.key]))[query.key]) > 0n);
    assert.equal((await service.find({ params: query.params }))[0].id, id);
  }

  const createdResponse = await request(modelApi.app, "POST", "/", {
    slug: "startup-record",
    adminTitle: "Startup model",
    projectReference: modelReference,
  });
  assert.equal(
    createdResponse.status,
    201,
    await createdResponse.clone().text(),
  );
  const createdModelId = idOf(await responseData(createdResponse));
  assert.equal(
    (await modelApi.service.findById({ id: createdModelId }))?.projectReference,
    modelReference,
  );
  const relationData = {
    [keys.left]: createdModelId,
    [keys.right]: legacy.endpointId,
    projectReference: relationReference,
  };
  const linkedResponse = await request(
    relationApi.app,
    "POST",
    "/",
    relationData,
  );
  assert.equal(linkedResponse.status, 201, await linkedResponse.clone().text());
  const createdRelationId = idOf(await responseData(linkedResponse));
  assert.equal(
    (await relationApi.service.findById({ id: createdRelationId }))
      ?.projectReference,
    relationReference,
  );
  const priorCount = await relationApi.service.count({});
  for (const key of [keys.left, keys.right]) {
    await assert.rejects(
      relationApi.service.create({
        data: { ...relationData, [key]: randomUUID() },
      }),
    );
  }
  assert.equal(await relationApi.service.count({}), priorCount);
  return { model: true, relation: true, constraints: true, invalidated: true };
}

async function cleanup({ claim, auth }: ICleanup) {
  await assertDatabase(claim);
  const { resources } = claim;
  const prefixes = resources.map(({ resource }) => resource + "|");
  const names = resources.map(({ resource }) => resource);
  await pg.begin(async (tx) => {
    // Exclude the dispatcher while pruning only events belonging to these test tables.
    await tx`SELECT pg_advisory_xact_lock(1936740195)`;
    for (const { table, journal } of [...resources].reverse()) {
      await tx`DROP TABLE IF EXISTS public.${tx(table)}`;
      await tx`DROP TABLE IF EXISTS drizzle.${tx(journal)}`;
    }
    await tx`DELETE FROM sps_consistency.query WHERE auth=${auth}`;
    await tx`DELETE FROM sps_consistency.delivery WHERE jsonb_array_length(keys)>0 AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(keys) AS captured(key) WHERE NOT EXISTS(SELECT 1 FROM unnest(${prefixes}::text[]) AS owned(prefix) WHERE starts_with(captured.key, owned.prefix)))`;
    await tx`DELETE FROM sps_consistency.outbox WHERE jsonb_array_length(keys)>0 AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(keys) AS captured(key) WHERE NOT EXISTS(SELECT 1 FROM unnest(${prefixes}::text[]) AS owned(prefix) WHERE starts_with(captured.key, owned.prefix)))`;
    await tx`DELETE FROM sps_consistency.generation WHERE EXISTS(SELECT 1 FROM unnest(${prefixes}::text[]) AS owned(prefix) WHERE starts_with(key, owned.prefix))`;
    await tx`DELETE FROM sps_consistency.state WHERE id=ANY(${names.map((name) => "migration:" + name)}::text[])`;
    await tx`DELETE FROM sps_consistency.resource WHERE resource=ANY(${names}::text[])`;
  });
  for (const { resource, journal } of resources) {
    const [remaining] =
      await pg`SELECT to_regclass(${resource}) IS NOT NULL OR to_regclass(${"drizzle." + journal}) IS NOT NULL OR EXISTS (SELECT 1 FROM sps_consistency.resource WHERE resource=${resource}) OR EXISTS (SELECT 1 FROM sps_consistency.state WHERE id=${"migration:" + resource}) AS retained`;
    assert(!remaining.retained, `Fixture resources retained for ${resource}`);
  }
  return true;
}

const migrationDatabase = process.env.SPS_STARTUP_FIELDS_DATABASE_FINGERPRINT;
if (migrationDatabase) {
  // The actual generated migration entrypoint runs after this preload with
  // the same PostgreSQL client. Stop before any DDL if the database changed.
  try {
    assert.equal(
      await databaseIdentity(),
      migrationDatabase,
      "Fixture database changed",
    );
    console.log("STARTUP_FIELDS_MIGRATION_DATABASE_CONFIRMED=true");
  } catch (error) {
    await pg.end();
    throw error;
  }
} else {
  try {
    const input = JSON.parse(process.argv[2]) as FixtureRequest;
    let result: unknown;
    switch (input.phase) {
      case "claim":
        result = await claim(input.entities);
        break;
      case "assert-migrated":
        await assertMigrated(input.claim);
        result = true;
        break;
      case "legacy":
        result = await legacy(input);
        break;
      case "verify":
        result = await verify(input);
        break;
      case "cleanup":
        result = await cleanup(input);
        break;
    }
    console.log("STARTUP_FIELDS_RESULT=" + JSON.stringify(result));
  } finally {
    await pg.end();
  }
}
