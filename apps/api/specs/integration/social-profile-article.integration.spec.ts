/**
 * BDD Suite: Articles attributed to social profiles.
 * Given: an editor can credit two authors on an article.
 * When: an editor adds, reorders or removes an attribution.
 * Then: the article keeps its other authors and only authorized readers see private links.
 */
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { eq, inArray, or, sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { PgDialect } from "drizzle-orm/pg-core";
import { Hono } from "hono";
import QueryString from "qs";
import { signJwt } from "@sps/backend-utils";
import { Table as Article } from "@sps/blog/models/article/backend/repository/database";
import { Provider as KvProvider } from "@sps/providers-kv";
import { App as RbacApp } from "@sps/rbac/backend/app/api/src/lib/app";
import { bootstrap as bootstrapSubject } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import {
  createAppAssembly,
  ExceptionFilter,
  ParseQueryMiddleware,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import {
  KV_PROVIDER,
  RBAC_JWT_SECRET,
  RBAC_SECRET_KEY,
} from "@sps/shared-utils";
import { Table as Profile } from "@sps/social/models/profile/backend/repository/database";
import { bootstrap } from "@sps/social/relations/profiles-to-blog-module-articles/backend/app/api/src/lib/bootstrap";
import { Table as Link } from "@sps/social/relations/profiles-to-blog-module-articles/backend/repository/database";
import {
  type IModel as IProfileToArticle,
  route,
} from "@sps/social/relations/profiles-to-blog-module-articles/sdk/model";
import { Middleware as IsAuthorizedMiddleware } from "../../../../libs/middlewares/src/lib/is-authorized";

const authorization = { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY! };
const profileId = randomUUID();
const otherProfileId = randomUUID();
const articleId = randomUUID();
const profileIds = [profileId, otherProfileId];
const fixtureLinks = or(
  inArray(Link.profileId, profileIds),
  eq(Link.blogModuleArticleId, articleId),
);

async function assemble() {
  const assembly = createAppAssembly();
  const filter = new ExceptionFilter();
  const rbac = new RbacApp(filter, assembly);
  const creation = rbac.configureRecordAccess();
  const { app: subjectApp, service: subject } =
    await bootstrapSubject(assembly);
  rbac.hono.route("/subjects", subjectApp.hono);
  const { app: links } = await bootstrap(assembly);
  const app = new Hono();
  app.onError((error, context) => filter.catch(error, context));
  app.use(
    new IsAuthorizedMiddleware({
      dispatchAuthorizationRequest: rbac.dispatchAuthorizationRequest,
    }).init(),
  );
  app.use(creation);
  app.use(new ParseQueryMiddleware().init());
  app.route(route, links.hono);
  return { app, subject };
}

let api: Awaited<ReturnType<typeof assemble>>;

beforeAll(async () => {
  jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("External requests are disabled"));
  api = await assemble();
});

afterAll(async () => {
  jest.restoreAllMocks();
  await getPostgresClient().end();
  await resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

type Transaction = Parameters<
  Parameters<ReturnType<typeof getDrizzle>["transaction"]>[0]
>[0];

async function rolledBack(
  db: Pick<ReturnType<typeof getDrizzle>, "transaction">,
  scenario: (tx: Transaction) => Promise<void>,
) {
  const rollback = new Error("Rollback article attribution");
  try {
    await db.transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        await scenario(tx);
        throw rollback;
      }),
    );
  } catch (error) {
    if (error !== rollback) throw error;
  }
}

it("preserves existing authors and articles when the attribution migration runs and is retried", async () => {
  const schema = "article_links_" + randomUUID().replaceAll("-", "");
  const connection = getDrizzle({});
  try {
    await rolledBack(connection, async (db) => {
      await db.execute(sql`CREATE SCHEMA ${sql.identifier(schema)}`);
      await db.execute(sql`SET LOCAL search_path TO ${sql.identifier(schema)}`);
      const dialect = new PgDialect();
      const session = db._.session as unknown as Parameters<
        PgDialect["migrate"]
      >[1];
      const migrate = async (directory: string, migrationsTable: string) => {
        const config = {
          migrationsFolder: resolve(
            process.cwd(),
            "libs/modules",
            directory,
            "backend/repository/database/src/lib/migrations",
          ),
          migrationsSchema: schema,
          migrationsTable,
        };
        // The generated foreign keys qualify their references explicitly. Keep
        // both the migration journals and those references inside this transaction.
        const migrations = readMigrationFiles(config).map((migration) => ({
          ...migration,
          sql: migration.sql.map((statement) =>
            statement.replaceAll('"public".', '"' + schema + '".'),
          ),
        }));
        await dialect.migrate(migrations, session, config);
      };
      const migrateLinks = () =>
        migrate(
          "social/relations/profiles-to-blog-module-articles",
          "links_history",
        );
      await migrate("blog/models/article", "article_history");
      await migrate("social/models/profile", "profile_history");
      await db.insert(Profile).values({ id: profileId });
      await db.insert(Article).values({ id: articleId });
      await migrateLinks();
      expect(await db.select().from(Link)).toEqual([]);
      await db
        .insert(Link)
        .values({ profileId, blogModuleArticleId: articleId });
      await migrateLinks();
      expect(
        await db
          .select({ profileId: Profile.id, articleId: Article.id })
          .from(Link)
          .innerJoin(Profile, eq(Profile.id, Link.profileId))
          .innerJoin(Article, eq(Article.id, Link.blogModuleArticleId)),
      ).toEqual([{ profileId, articleId }]);
    });
  } finally {
    const [state] = await connection.execute(
      sql`SELECT to_regnamespace(${schema}) IS NULL AS removed`,
    );
    expect(state.removed).toBe(true);
  }
});

async function withArticle(scenario: (tx: Transaction) => Promise<void>) {
  const db = getDrizzle({});
  try {
    await rolledBack(db, async (tx) => {
      await tx.insert(Profile).values(profileIds.map((id) => ({ id })));
      await tx.insert(Article).values({ id: articleId });
      await scenario(tx);
    });
  } finally {
    expect(await db.select().from(Link).where(fixtureLinks)).toEqual([]);
    expect(
      await db.select().from(Profile).where(inArray(Profile.id, profileIds)),
    ).toEqual([]);
    expect(
      await db.select().from(Article).where(eq(Article.id, articleId)),
    ).toEqual([]);
  }
}

function write(
  method: "POST" | "PATCH",
  data: Partial<IProfileToArticle>,
  id = "",
  headers: HeadersInit = authorization,
) {
  const body = new FormData();
  body.set("data", JSON.stringify(data));
  return api.app.request(route + (id ? "/" + id : ""), {
    method,
    headers,
    body,
  });
}

async function createLink(id: string) {
  const response = await write("POST", {
    profileId: id,
    blogModuleArticleId: articleId,
  });
  expect(response.status).toBe(201);
  const { data }: { data: IProfileToArticle } = await response.json();
  expect(data).toMatchObject({ profileId: id, blogModuleArticleId: articleId });
  return data;
}

const byArticle = QueryString.stringify({
  filters: {
    and: [{ column: "blogModuleArticleId", method: "eq", value: articleId }],
  },
  orderBy: { and: [{ column: "orderIndex", method: "asc" }] },
});

async function read(path: string, headers: HeadersInit = authorization) {
  const response = await api.app.request(route + path, { headers });
  expect(response.status).toBe(200);
  return (await response.json()).data;
}

it("lets an editor filter and edit one attribution without removing the other author or the article", () =>
  withArticle(async (tx) => {
    const first = await createLink(profileId);
    const second = await createLink(otherProfileId);
    const byProfile = QueryString.stringify({
      filters: {
        and: [{ column: "profileId", method: "eq", value: profileId }],
      },
    });
    expect(await read("?" + byProfile)).toEqual([
      expect.objectContaining({ id: first.id }),
    ]);
    expect(await read("/count?" + byArticle)).toBe(2);
    const updated = await write(
      "PATCH",
      {
        profileId,
        blogModuleArticleId: articleId,
        orderIndex: 8,
      },
      first.id,
    );
    expect(updated.status).toBe(200);
    expect(await read("/" + first.id)).toMatchObject({
      orderIndex: 8,
    });
    expect(await read("?" + byArticle)).toEqual([
      expect.objectContaining({ id: second.id }),
      expect.objectContaining({ id: first.id }),
    ]);
    const removed = await api.app.request(route + "/" + first.id, {
      method: "DELETE",
      headers: authorization,
    });
    expect(removed.status).toBe(200);
    expect(await read("?" + byArticle)).toEqual([
      expect.objectContaining({ id: second.id }),
    ]);
    expect(
      await tx.select().from(Profile).where(eq(Profile.id, profileId)),
    ).toHaveLength(1);
    expect(
      await tx.select().from(Article).where(eq(Article.id, articleId)),
    ).toHaveLength(1);
  }));

it("refuses an attribution if either endpoint is missing or does not exist", () =>
  withArticle(async (tx) => {
    expect((await write("POST", { profileId })).status).toBe(422);
    expect(
      (await write("POST", { blogModuleArticleId: articleId })).status,
    ).toBe(422);
    for (const data of [
      { profileId: randomUUID(), blogModuleArticleId: articleId },
      { profileId, blogModuleArticleId: randomUUID() },
    ]) {
      // Each FK conflict aborts its PostgreSQL transaction until rollback.
      await rolledBack(tx, async () => {
        const response = await write("POST", data);
        expect(response.status).toBe(409);
      });
    }
    expect(await tx.select().from(Link).where(fixtureLinks)).toEqual([]);
  }));

it("removes only the affected attributions when a profile or article is deleted", () =>
  withArticle(async (tx) => {
    await createLink(profileId);
    const second = await createLink(otherProfileId);
    await tx.delete(Profile).where(eq(Profile.id, profileId));
    expect(await read("?" + byArticle)).toEqual([
      expect.objectContaining({ id: second.id }),
    ]);
    expect(
      await tx.select().from(Article).where(eq(Article.id, articleId)),
    ).toHaveLength(1);
    await tx.delete(Article).where(eq(Article.id, articleId));
    expect(await read("?" + byArticle)).toEqual([]);
    expect(
      await tx.select().from(Profile).where(eq(Profile.id, otherProfileId)),
    ).toHaveLength(1);
  }));

it("denies private attributions to a non-member and lets a reader view them without editing", () =>
  withArticle(async () => {
    const { app, subject } = api;
    const link = await createLink(profileId);
    const role = await subject.module.role.create({
      data: { slug: randomUUID(), title: randomUUID() },
    });
    const user = await subject.create({ data: {} });
    const token = await signJwt(
      { subjectId: user.id, type: "access", lifetimeInSeconds: 300 },
      RBAC_JWT_SECRET!,
    );
    const headers = { Authorization: "Bearer " + token };
    await subject.repository.issueRecordPermissions(
      [route, route + "/" + link.id],
      [role.id],
    );
    for (const path of ["?" + byArticle, "/" + link.id]) {
      const forbidden = await app.request(route + path, { headers });
      expect(forbidden.status).toBe(403);
      expect(await forbidden.json()).not.toHaveProperty("data");
    }
    await subject.module.subjectsToRoles.create({
      data: { subjectId: user.id, roleId: role.id },
    });
    expect(await read("/" + link.id, headers)).toMatchObject({
      profileId,
      blogModuleArticleId: articleId,
    });
    const visible = () => read("?" + byArticle, headers);
    expect(await visible()).toEqual([expect.objectContaining({ id: link.id })]);
    const denied = await write(
      "POST",
      { profileId: otherProfileId, blogModuleArticleId: articleId },
      "",
      headers,
    );
    expect(denied.status).toBe(403);
    expect(
      (await app.request(route + "/" + link.id, { method: "DELETE", headers }))
        .status,
    ).toBe(403);
    expect(await read("?" + byArticle)).toEqual([
      expect.objectContaining({ id: link.id }),
    ]);
  }));
