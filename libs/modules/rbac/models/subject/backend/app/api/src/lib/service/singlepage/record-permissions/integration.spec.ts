/**
 * BDD Suite: Record permissions.
 * Given: a record with an explicit read policy and role assignments.
 * When: an administrator creates, edits, retries or deletes it.
 * Then: grants follow the record through commits, rollbacks and cascaded deletions.
 */
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { Repository as PermissionRepository } from "@sps/rbac/models/permission/backend/app/api/src/lib/repository";
import { Configuration as PermissionConfiguration } from "@sps/rbac/models/permission/backend/app/api/src/lib/configuration";
import { Repository as RoleRepository } from "@sps/rbac/models/role/backend/app/api/src/lib/repository";
import { Configuration as RoleConfiguration } from "@sps/rbac/models/role/backend/app/api/src/lib/configuration";
import { Table as Product } from "@sps/ecommerce/models/product/backend/repository/database";
import { Table as Topic } from "@sps/notification/models/topic/backend/repository/database";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as Role } from "@sps/rbac/models/role/backend/repository/database";
import { Table as Article } from "@sps/blog/models/article/backend/repository/database";
import { route as articles } from "@sps/blog/models/article/sdk/model";
import { route as bylines } from "@sps/social/relations/profiles-to-blog-module-articles/sdk/model";
import { route as bindings } from "@sps/rbac/relations/roles-to-permissions/sdk/model";
import { route as identityLinks } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { Table as IdentityLink } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { Table as Identity } from "@sps/rbac/models/identity/backend/repository/database";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import {
  fileContentPath,
  route as files,
} from "@sps/file-storage/models/file/sdk/model";
import {
  route as subjectRoute,
  orderArtifactPath,
  protectedFileContentPath,
} from "@sps/rbac/models/subject/sdk/model";
import { route as roles } from "@sps/rbac/models/role/sdk/model";
import { Table as Permission } from "@sps/rbac/models/permission/backend/repository/database";
import { Table as RoleGrant } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { api } from "@sps/rbac/models/subject/sdk/server";
import { App as RbacApp } from "@sps/rbac/backend/app/api/src/lib/app";
import { Provider as KvProvider } from "@sps/providers-kv";
import {
  consistencyContext,
  configureRecordAccess,
  createAppAssembly,
  ExceptionFilter,
  registerRecordRoute,
  resourceIdentity,
  type IRepository,
  withRecordReadScope,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { KV_PROVIDER } from "@sps/shared-utils";
import {
  bootstrap,
  configureSubjectRecordAccess,
  createService,
} from "../../../bootstrap";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("dispatches the SDK query to Subject and tracks its reads in the outer transaction", async () => {
  const assembly = createAppAssembly();
  const rbac = new RbacApp(new ExceptionFilter(), assembly);
  rbac.configureRecordAccess();
  const { app, service } = await bootstrap(assembly);
  rbac.hono.route("/subjects", app.hono);
  const { dispatchAuthorizationRequest } = rbac;
  for (const route of ["/api/blog/articles", "/api/rbac/subjects"]) {
    await expect(
      dispatchAuthorizationRequest(new URL(route, "https://example.test"), {}),
    ).rejects.toThrow("Expected the Subject authorization route");
  }
  const rollback = new Error("Rollback authorization query");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const article = await service.modules.blog.article.create({
        data: { slug: randomUUID() },
      });
      await service.recordAccess.createPublicReadPermission(
        articles,
        article.id,
      );
      const context = consistencyContext.getStore()!;
      context.isCovered = async () => true;
      context.dependencies.clear();
      const route = articles + "/" + article.id + "?preview=1&sort=date";
      const decision = await api.authenticationIsAuthorized({
        request: dispatchAuthorizationRequest,
        params: { permission: { route, method: "GET", type: "HTTP" } },
      });
      expect(decision).toEqual({ ok: true, public: true });
      for (const table of [Permission, RoleGrant]) {
        expect([...context.dependencies.keys()]).toContainEqual(
          expect.stringContaining(resourceIdentity(table) + "|"),
        );
      }
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("keeps record creation, visibility and deletion with each assembly without starting HTTP", async () => {
  const first = createAppAssembly();
  const second = createAppAssembly();
  const subject = configureSubjectRecordAccess(first);
  const article = subject.modules.blog.article;
  const other = createService(second).modules.blog.article;
  const provider = {
    create: jest.fn(),
    visibility: jest.fn(async () => () => undefined),
  };
  configureRecordAccess(provider, second);
  const rollback = new Error("Rollback assembly fixtures");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const published = await article.create({ data: { slug: randomUUID() } });
      const hidden = await other.create({ data: { slug: randomUUID() } });
      expect(provider.create).not.toHaveBeenCalled();
      for (const reader of [article, other]) {
        const rows = await withRecordReadScope(
          articles,
          undefined,
          () =>
            reader.find({
              params: {
                filters: {
                  and: [{ column: "id", method: "eq", value: hidden.id }],
                },
              },
            }),
          true,
          reader.repository.appAssembly,
        );
        expect(rows).toHaveLength(reader === article ? 0 : 1);
      }
      expect(provider.visibility).toHaveBeenCalledTimes(1);
      await article.delete({ id: published.id });
      await other.delete({ id: hidden.id });
      expect(await article.findById({ id: published.id })).toBeFalsy();
      expect(await other.findById({ id: hidden.id })).toBeFalsy();
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("saves a record without a provider and only Subject grants the public read", async () => {
  const assembly = createAppAssembly();
  const article = createService(assembly).modules.blog.article;
  const rollback = new Error("Rollback independent creation");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const row = await article.create({ data: { slug: randomUUID() } });
      const subject = configureSubjectRecordAccess(assembly);
      const path = articles + "/" + row.id;
      expect(
        (await subject.protectedContent.grants([path], ["GET"])).permissions,
      ).toHaveLength(0);
      const draft = await article.create({
        data: { slug: randomUUID(), variant: "hidden" },
      });
      await expect(
        subject.recordAccess.createPublicReadPermission(articles, draft.id),
      ).rejects.toThrow("Protected content");
      expect(
        (
          await subject.protectedContent.grants(
            [articles + "/" + draft.id],
            ["GET"],
          )
        ).permissions,
      ).toHaveLength(0);
      await subject.recordAccess.createPublicReadPermission(articles, row.id);
      expect(
        await subject.isAuthorizedService.canReadRecord(undefined, path),
      ).toBe(true);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("moves exact file reads once, keeping the role and refusing to replace an existing permission", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const migration = subject.recordPermissionsMigration;
  const { protectedContent } = subject;
  const resources = [{ service: subject.modules.fileStorage.file }];
  const id = randomUUID();
  const old = files + "/" + id + "/publication-content";
  const path = fileContentPath(id);
  const rollback = new Error("Rollback file grants");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const reader = await subject.module.role.create({
        data: { slug: randomUUID(), title: randomUUID() },
      });
      const reads = () => protectedContent.grants([old, path], ["GET"]);
      await protectedContent.issueRecordPermissions([old], [reader.id]);
      const initial = await reads();
      expect(
        (await migration.execute(resources)).fileContentGrants,
      ).toBeGreaterThan(0);
      expect(await reads()).toEqual(initial);
      await protectedContent.issueRecordPermissions([path]);
      await expect(migration.execute(resources, true)).rejects.toThrow(
        "Existing content permission",
      );
      await protectedContent.removeRecordPermissions([path]);
      await migration.execute(resources, true);
      expect((await migration.execute(resources, true)).fileContentGrants).toBe(
        0,
      );
      const current = await reads();
      expect(current.permissions).toMatchObject([
        { id: initial.permissions[0].id, path },
      ]);
      expect(current.links).toEqual(initial.links);
      expect(await subject.recordAccess.hasPublicRead(path, "GET")).toBe(false);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("converts legacy public lists before or after seed and leaves revoked grants absent on retry", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const migration = subject.recordPermissionsMigration;
  const { repository, protectedContent } = subject;
  const base = "/api/" + randomUUID();
  const id = randomUUID();
  function collection(name: string, type = "model") {
    const recordRoute = base + "/" + name;
    return {
      service: {
        repository: {
          configuration: { repository: { recordRoute, seed: { type } } },
        } as IRepository,
        find: async () => [
          { id },
          { id: randomUUID(), privateDigest: "private" },
        ],
      },
    };
  }
  const resources = [
    collection("articles"),
    { ...collection("pages"), legacyPublicLists: true },
    { ...collection("layouts"), legacyPublicLists: true },
    collection("links", "relation"),
  ];
  const mask = base + "/articles/:uuid";
  const unrelated = base + "/unregistered/*";
  const list = base + "/links";
  const pages = base + "/pages";
  const layouts = base + "/layouts";
  const restricted = layouts + "/" + randomUUID();
  const exact = [base + "/articles/" + id, pages + "/" + id, list + "/" + id];
  const rollback = new Error("Rollback permission previews");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const reader = await subject.module.role.create({
        data: { slug: randomUUID(), title: randomUUID() },
      });
      await subject.protectedContent.issueRecordPermissions([
        mask,
        unrelated,
        list,
        layouts,
      ]);
      await subject.protectedContent.issueRecordPermissions(
        [restricted],
        [reader.id],
      );
      const preview = await migration.execute(resources);
      expect(preview).toMatchObject({
        apply: false,
        masks: 1,
        addedLists: 2,
        publicRecords: 3,
      });
      const initial = await protectedContent.grants([mask, ...exact], ["GET"]);
      expect(initial.permissions.map((row) => row.path)).toEqual([mask]);

      await subject.protectedContent.issueRecordPermissions([
        pages,
        pages + "/count",
      ]);
      expect(await migration.execute(resources)).toMatchObject({
        apply: false,
        masks: 1,
        addedLists: 0,
        publicRecords: 3,
      });

      const competing = base + "/articles/*";
      await subject.protectedContent.issueRecordPermissions([competing]);
      await expect(migration.execute(resources)).rejects.toThrow(
        "Ambiguous creation policy",
      );

      await subject.protectedContent.removeRecordPermissions([competing]);
      await subject.protectedContent.issueRecordPermissions(
        [pages],
        [reader.id],
      );
      await expect(migration.execute(resources, true)).rejects.toThrow(
        "Ambiguous creation policy for " + pages,
      );
      await subject.protectedContent.removeRecordPermissions([pages]);
      await subject.protectedContent.issueRecordPermissions([pages]);
      await migration.execute(resources, true);
      const converted = await protectedContent.grants(
        [mask, ...exact, layouts + "/" + id, restricted],
        ["GET"],
      );
      expect(converted.permissions.map((row) => row.path).sort()).toEqual(
        [...exact, restricted].sort(),
      );
      expect(converted.links.map((row) => row.roleId)).toEqual([reader.id]);

      await subject.protectedContent.removeRecordPermissions(exact);
      const retry = await migration.execute(resources, true);
      expect(retry).toMatchObject({
        apply: true,
        masks: 0,
        addedLists: 0,
        publicRecords: 0,
      });
      const remaining = await protectedContent.grants(
        [...exact, unrelated],
        ["GET"],
      );
      expect(remaining.permissions.map((row) => row.path)).toEqual([unrelated]);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("rolls back the new permission if its role cannot be linked", async () => {
  const subject = createService(createAppAssembly());
  const path = articles + "/" + randomUUID();
  try {
    await expect(
      subject.protectedContent.issueRecordPermissions([path], [randomUUID()]),
    ).rejects.toThrow("Conflict error. Cannot grant a removed role");
    const remaining = await subject.protectedContent.grants([path], ["GET"]);
    expect(remaining.permissions).toHaveLength(0);
  } finally {
    await subject.protectedContent.removeRecordPermissions([path]);
  }
});

it("keeps a private admin insert closed after editing and tolerates a missing grant at delete", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const { article } = subject.modules.blog;
  const rollback = new Error("Rollback admin insert");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const row = await article.create({ data: { slug: randomUUID() } });
      const path = articles + "/" + row.id;
      await article.update({ id: row.id, data: { slug: randomUUID() } });
      expect(
        (await subject.protectedContent.grants([path], ["GET"])).permissions,
      ).toHaveLength(0);
      await article.delete({ id: row.id });
      const published = await article.create({ data: { slug: randomUUID() } });
      await subject.recordAccess.createPublicReadPermission(
        articles,
        published.id,
      );
      const publishedPath = articles + "/" + published.id;
      await subject.protectedContent.issueRecordPermissions([
        publishedPath,
        publishedPath,
      ]);
      expect(
        (await subject.protectedContent.grants([publishedPath], ["GET"]))
          .permissions,
      ).toHaveLength(1);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("applies the exact GET choice to a Role and its row visibility independently of list access", async () => {
  const assembly = createAppAssembly();
  const subject = configureSubjectRecordAccess(assembly);
  const { role } = subject.module;
  registerRecordRoute(roles, role.repository.configuration?.repository);
  const rollback = new Error("Rollback guarded role fixtures");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      for (const checked of [true, false]) {
        const row = await role.create({
          data: { slug: randomUUID(), title: randomUUID() },
        });
        if (checked)
          await subject.recordAccess.createPublicReadPermission(roles, row.id);
        const route = roles + "/" + row.id;
        const grants = await subject.protectedContent.grants([route], ["GET"]);
        expect(grants.permissions).toHaveLength(checked ? 1 : 0);
        expect(grants.links).toHaveLength(0);
        const decision = subject.isAuthorizedService.execute({
          permission: { type: "HTTP", method: "GET", route },
          authorization: {},
        });
        if (checked) {
          await expect(decision).resolves.toEqual({ ok: true, public: true });
        } else {
          await expect(decision).rejects.toThrow("Permission error");
        }
        const rows = await withRecordReadScope(
          roles,
          undefined,
          () =>
            role.find({
              params: {
                filters: {
                  and: [{ column: "id", method: "eq", value: row.id }],
                },
              },
            }),
          true,
          assembly,
        );
        expect(rows.map(({ id }) => id)).toEqual(checked ? [row.id] : []);
      }
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("keeps outbound connection metadata private until an exact read is granted and clears grants on deletion", async () => {
  const assembly = createAppAssembly();
  const subject = configureSubjectRecordAccess(assembly);
  const service = subject.module.subjectsToIdentities;
  registerRecordRoute(
    identityLinks,
    service.repository.configuration.repository,
  );
  const records = service.records();
  const rollback = new Error("Rollback private provider connection");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const tx = consistencyContext.getStore()!.database!;
      const subjectId = randomUUID();
      const identityId = randomUUID();
      const id = randomUUID();
      const path = `${identityLinks}/${id}`;
      await tx.insert(Subject).values({ id: subjectId, slug: subjectId });
      await tx
        .insert(Identity)
        .values({ id: identityId, provider: "openai", usage: "outbound_api" });
      await tx.insert(IdentityLink).values({
        id,
        subjectId,
        identityId,
        variant: "provider-connection",
        active: true,
        label: "test",
        externalAccount: "private account",
        version: randomUUID(),
      });

      const params = {
        filters: {
          and: [
            { column: "subjectId", method: "eq" as const, value: subjectId },
          ],
        },
      };
      const read = () =>
        withRecordReadScope(
          identityLinks,
          undefined,
          async () => ({
            records: await records.find({ params }),
            count: await records.count({ params }),
          }),
          false,
          assembly,
        );
      const authorize = () =>
        subject.isAuthorizedService.execute({
          permission: { type: "HTTP", method: "GET", route: path },
          authorization: {},
        });

      await expect(authorize()).rejects.toThrow("Permission error");
      await expect(read()).resolves.toEqual({ records: [], count: 0 });
      await subject.protectedContent.issueRecordPermissions([path]);
      await expect(authorize()).resolves.toEqual({ ok: true, public: true });
      await expect(read()).resolves.toEqual({
        records: [
          expect.objectContaining({
            id,
            subjectId,
            identityId,
            variant: "provider-connection",
          }),
        ],
        count: 1,
      });
      await subject.protectedContent.removeRecordPermissions([path]);
      await expect(authorize()).rejects.toThrow("Permission error");
      await expect(read()).resolves.toEqual({ records: [], count: 0 });
      await subject.protectedContent.issueRecordPermissions([path]);
      await records.delete({ id });
      await expect(authorize()).resolves.toEqual({ ok: true, public: true });
      await expect(read()).resolves.toEqual({ records: [], count: 0 });
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("retains file permissions through delete and restore and revokes only this file's routes on destroy", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const storage = subject.modules.fileStorage.file;
  const rollback = new Error("Rollback file permissions");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const tx = consistencyContext.getStore()!.database!;
      const { id } = await storage.privateContent.write({
        name: "private.txt",
        mimeType: "text/plain",
        bytes: Buffer.from("protected"),
      });
      await expect(
        subject.recordAccess.createPublicReadPermission(files, id),
      ).rejects.toThrow("Protected content");
      const owner = randomUUID();
      const paths = [
        files + "/" + id,
        files + "/trash/" + id,
        files + "/cascade/" + id,
        protectedFileContentPath("me", id),
        protectedFileContentPath(owner, id),
        orderArtifactPath(owner, randomUUID(), id),
      ];
      const others = [
        articles + "/" + id,
        protectedFileContentPath(owner, randomUUID()),
        protectedFileContentPath(owner, id) + "-preview",
      ];
      const grants = await tx
        .insert(Permission)
        .values(
          [...paths, ...others].flatMap((path) =>
            ["GET", "HEAD"].map((method) => ({ path, method, type: "HTTP" })),
          ),
        )
        .returning();
      const [role] = await tx
        .insert(Role)
        .values({ slug: owner, title: owner })
        .returning();
      await tx
        .insert(RoleGrant)
        .values(
          grants.map((row) => ({ roleId: role.id, permissionId: row.id })),
        );
      const remaining = async () =>
        (
          await tx
            .select({ path: Permission.path })
            .from(Permission)
            .where(
              inArray(
                Permission.id,
                grants.map((row) => row.id),
              ),
            )
        )
          .map((row) => row.path)
          .sort();
      const all = grants.map((row) => row.path).sort();
      const remove = async () => {
        const row = await storage.delete({ id });
        expect(row?.deletedAt).toBeInstanceOf(Date);
        return { id, deletedAt: row!.deletedAt!.toISOString() };
      };
      const first = await remove();
      expect(await remaining()).toEqual(all);
      await storage.restore(first);
      expect(await remaining()).toEqual(all);
      await storage.destroy({ ...(await remove()), confirm: true });
      expect(await remaining()).toEqual([...others, ...others].sort());
      expect(await tx.$count(RoleGrant, eq(RoleGrant.roleId, role.id))).toBe(
        others.length * 2,
      );
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("preserves explicit roles on a retry and removes every HTTP grant for cascaded records", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const { blog, social } = subject.modules;
  const { role } = subject.module;
  const { permission } = role.module;
  const rollback = new Error("Rollback record access fixtures");

  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const article = await blog.article.create({
        data: { slug: randomUUID() },
      });
      const profile = await social.profile.create({
        data: { slug: randomUUID() },
      });
      const relation = await social.profilesToBlogModuleArticles.create({
        data: { profileId: profile.id, blogModuleArticleId: article.id },
      });
      const path = bylines + "/" + relation.id;
      const articlePath = articles + "/" + article.id;
      // Another collection can use the same UUID as the cascaded byline.
      const tx = consistencyContext.getStore()!.database!;
      await tx.insert(Article).values({ id: relation.id, slug: randomUUID() });
      const sibling = articles + "/" + relation.id;
      const { repository } = subject;
      const { protectedContent } = subject;
      const reads = ["GET", "HEAD"];
      await subject.protectedContent.issueRecordPermissions([
        articlePath,
        path,
      ]);
      const initial = await protectedContent.grants([path], reads);
      expect(initial.permissions).toHaveLength(1);
      const writer = await role.create({
        data: { slug: randomUUID(), title: randomUUID() },
      });
      const reader = await role.create({
        data: { slug: randomUUID(), title: randomUUID() },
      });
      await subject.protectedContent.issueRecordPermissions(
        [path, path],
        [writer.id, writer.id],
      );
      await subject.protectedContent.issueRecordPermissions([path]);
      await expect(
        subject.recordAccess.createPublicReadPermission(bylines, relation.id),
      ).rejects.toThrow("restricted audience");
      const restricted = await protectedContent.grants([path], reads);
      expect(restricted.links.map((row) => row.roleId)).toEqual([writer.id]);
      expect(restricted.permissions[0].id).toBe(initial.permissions[0].id);
      await subject.protectedContent.issueRecordPermissions(
        [path],
        [reader.id, writer.id],
      );
      const both = await protectedContent.grants([path], reads);
      expect(both.links.map((row) => row.roleId).sort()).toEqual(
        [reader.id, writer.id].sort(),
      );

      const linkPath = bindings + "/" + both.links[0].id;
      const exact = [articlePath, path, linkPath];
      await subject.protectedContent.issueRecordPermissions([linkPath]);
      await subject.protectedContent.issueRecordPermissions(
        [sibling],
        [writer.id],
      );
      for (const target of exact) {
        await permission.create({
          data: { type: "HTTP", method: "HEAD", path: target },
        });
      }
      await permission.create({
        data: { type: "HTTP", method: "PATCH", path },
      });
      const restorePath = bylines + "/trash/" + relation.id + "/restore";
      await permission.create({
        data: { type: "HTTP", method: "POST", path: restorePath },
      });
      const [otherType, similarPrefix] = await tx
        .insert(Permission)
        .values([
          { type: "RPC", method: "PATCH", path },
          { type: "HTTP", method: "PATCH", path: path + "-copy" },
        ])
        .returning();
      expect(
        (await protectedContent.grants(exact, reads)).permissions,
      ).toHaveLength(6);

      // PostgreSQL deletes the byline, its grants and then the role links.
      await tx.delete(Article).where(eq(Article.id, article.id));
      const remaining = await tx
        .select({ id: Permission.id })
        .from(Permission)
        .where(
          inArray(Permission.path, [...exact, restorePath, similarPrefix.path]),
        );
      expect(remaining.map(({ id }) => id).sort()).toEqual(
        [otherType.id, similarPrefix.id].sort(),
      );
      const retained = await protectedContent.grants([sibling], reads);
      expect(retained.permissions).toHaveLength(1);
      expect(retained.links.map(({ roleId }) => roleId)).toEqual([writer.id]);
      await expect(
        subject.isAuthorizedService.canReadRecord(undefined, sibling),
      ).resolves.toBe(false);
      await subject.protectedContent.removeRecordPermissions(exact);
      await social.profile.delete({ id: profile.id });
      throw rollback;
    }),
  ).rejects.toThrow(rollback);
}, 30000);

it("rolls back the new read when the project rejects its role binding", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const { role } = subject.module;
  const { rolesToPermissions } = role.module;
  const rollback = new Error("Rollback grant fixture");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const article = await subject.modules.blog.article.create({
        data: { slug: randomUUID() },
      });
      const route = articles + "/" + article.id;
      const owner = await role.create({
        data: { slug: randomUUID(), title: randomUUID() },
      });
      const binding = jest
        .spyOn(rolesToPermissions, "grantPermissions")
        .mockRejectedValueOnce(new Error("Project denied the grant"));
      try {
        await expect(
          subject.protectedContent.issueRecordPermissions([route], [owner.id]),
        ).rejects.toThrow("Project denied the grant");
      } finally {
        binding.mockRestore();
      }
      const { permissions } = await subject.protectedContent.grants(
        [route],
        ["GET"],
      );
      expect(permissions).toEqual([]);
      throw rollback;
    }),
  ).rejects.toThrow(rollback);
});

it("retains a role restriction through removal and refuses a purge that would publish a record", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const { role } = subject.module;
  const { permission, rolesToPermissions } = role.module;
  const rollback = new Error("Rollback restricted grant lifecycle");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const article = await subject.modules.blog.article.create({
        data: { slug: randomUUID() },
      });
      const route = articles + "/" + article.id;
      const owner = await role.create({
        data: { slug: randomUUID(), title: randomUUID() },
      });
      await subject.protectedContent.issueRecordPermissions(
        [route],
        [owner.id],
      );
      const { links } = await subject.protectedContent.grants([route], ["GET"]);
      const binding = links.find((link) => link.roleId === owner.id)!;
      const allowed = () =>
        subject.isAuthorizedService.canReadRecord(undefined, route);
      await expect(allowed()).resolves.toBe(false);
      const removed = await rolesToPermissions.delete({ id: binding.id });
      await expect(allowed()).resolves.toBe(false);
      await expect(
        rolesToPermissions.destroy({
          id: binding.id,
          deletedAt: removed.deletedAt!.toISOString(),
          confirm: true,
        }),
      ).rejects.toThrow("Conflict error");
      await rolesToPermissions.restore({
        id: binding.id,
        deletedAt: removed.deletedAt!.toISOString(),
      });
      const hidden = await role.delete({ id: owner.id });
      await expect(allowed()).resolves.toBe(false);
      await expect(
        role.destroy({
          id: owner.id,
          deletedAt: hidden.deletedAt!.toISOString(),
          confirm: true,
        }),
      ).rejects.toThrow("Conflict error");
      await role.restore({
        id: owner.id,
        deletedAt: hidden.deletedAt!.toISOString(),
      });
      const revoked = await permission.delete({ id: binding.permissionId });
      await expect(allowed()).resolves.toBe(false);
      await permission.destroy({
        id: binding.permissionId,
        deletedAt: revoked.deletedAt!.toISOString(),
        confirm: true,
      });
      await subject.protectedContent.issueRecordPermissions([route]);
      await expect(allowed()).resolves.toBe(true);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("keeps a shared restriction intact and removes only the destroyed owner's grants and empty personal role", async () => {
  const service = configureSubjectRecordAccess(createAppAssembly());
  const repository = service.repository;
  registerRecordRoute(subjectRoute, repository.configuration.repository);
  const rollback = new Error("Rollback owner destruction");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const tx = consistencyContext.getStore()!.database!;
      const [owner, sibling] = await tx
        .insert(Subject)
        .values([{ slug: randomUUID() }, { slug: randomUUID() }])
        .returning();
      const roleId = await service.protectedContent.personalRoleId(owner.id);
      const path = subjectRoute + "/" + owner.id;
      const siblingPath = subjectRoute + "/" + sibling.id;
      await service.protectedContent.issueRecordPermissions(
        [path, path + "/identities", siblingPath],
        [roleId],
      );
      await tx.insert(Permission).values({ path, method: "PATCH" });
      const [grant] = await tx
        .select()
        .from(Permission)
        .where(eq(Permission.path, siblingPath));
      const deleted = await repository.delete({ id: owner.id });
      const request = {
        id: owner.id,
        deletedAt: deleted.deletedAt.toISOString(),
        confirm: true as const,
      };
      await expect(repository.destroy(request)).rejects.toThrow("Reassign");
      expect(await tx.$count(Subject, eq(Subject.id, owner.id))).toBe(1);
      expect(await tx.$count(Permission, eq(Permission.path, path))).toBe(2);
      expect(
        await tx.$count(RoleGrant, eq(RoleGrant.permissionId, grant.id)),
      ).toBe(1);
      const replacement = await service.protectedContent.personalRoleId(
        sibling.id,
      );
      await tx
        .update(RoleGrant)
        .set({ roleId: replacement })
        .where(eq(RoleGrant.permissionId, grant.id));
      await repository.destroy(request);
      expect(await tx.$count(Subject, eq(Subject.id, owner.id))).toBe(0);
      expect(await tx.$count(Role, eq(Role.id, roleId))).toBe(0);
      expect(await tx.$count(Permission, eq(Permission.path, path))).toBe(0);
      expect(
        await tx.$count(Permission, eq(Permission.path, path + "/identities")),
      ).toBe(0);
      expect(
        await tx.$count(Permission, eq(Permission.path, siblingPath)),
      ).toBe(1);
      expect(
        await tx
          .select({ roleId: RoleGrant.roleId })
          .from(RoleGrant)
          .where(eq(RoleGrant.permissionId, grant.id)),
      ).toEqual([{ roleId: replacement }]);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("remaps protected permission paths and preserves display slugs when importing roles", async () => {
  const assembly = createAppAssembly();
  const subject = configureSubjectRecordAccess(assembly);
  const source = randomUUID();
  const local = randomUUID();
  registerRecordRoute(
    "/api/rbac/subjects",
    subject.repository.configuration.repository,
  );
  class ImportedPermission extends PermissionRepository {
    protected override async seedLocalId(_table: PgTable, id: string) {
      return id === source ? local : undefined;
    }
    prepare(data: Record<string, unknown>) {
      return this.prepareSeedRecord(data);
    }
  }
  class ImportedRole extends RoleRepository {
    prepare(data: Record<string, unknown>) {
      return this.prepareSeedRecord(data, []);
    }
  }
  const permissions = new ImportedPermission(
    new PermissionConfiguration(),
    assembly,
  );
  const roles = new ImportedRole(new RoleConfiguration(), assembly);
  const grant = {
    id: randomUUID(),
    type: "HTTP",
    method: "GET",
    path: "/api/rbac/subjects/" + source,
    deletedAt: null,
  };
  const prepared = await permissions.prepare(grant);
  expect(prepared.path).toBe("/api/rbac/subjects/" + local);
  expect(prepared.deletedAt).toBeNull();
  await expect(
    permissions.prepare({
      ...grant,
      path: "/api/rbac/subjects/" + randomUUID(),
    }),
  ).rejects.toThrow("Conflict error");
  await expect(
    roles.prepare({
      slug: "subject-" + source,
      title: "subject-" + source,
      variant: "personal",
    }),
  ).resolves.toMatchObject({
    slug: "subject-" + source,
    title: "subject-" + source,
  });
});

it("keeps existing links readable when a product, topic or payment intent is deleted and rejects new links until recovery", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const rollback = new Error("Rollback linked record fixtures");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const tx = consistencyContext.getStore()!.database!;
      const subjectId = randomUUID();
      const roleId = randomUUID();
      const productId = randomUUID();
      const topicId = randomUUID();
      const paymentIntentId = randomUUID();
      await tx.insert(Subject).values({ id: subjectId, slug: subjectId });
      await tx.insert(Role).values({ id: roleId, title: roleId, slug: roleId });
      await tx.insert(Product).values({ id: productId, slug: productId });
      await tx
        .insert(Topic)
        .values({ id: topicId, title: topicId, slug: topicId });
      await tx.insert(PaymentIntent).values({ id: paymentIntentId });
      for (const { service, data, setDeletedAt } of [
        {
          service: subject.module.role.module.rolesToEcommerceModuleProducts,
          data: { roleId, ecommerceModuleProductId: productId },
          setDeletedAt: (deletedAt: Date | null) =>
            tx
              .update(Product)
              .set({ deletedAt })
              .where(eq(Product.id, productId)),
        },
        {
          service: subject.module.subjectsToNotificationModuleTopics,
          data: { subjectId, notificationModuleTopicId: topicId },
          setDeletedAt: (deletedAt: Date | null) =>
            tx.update(Topic).set({ deletedAt }).where(eq(Topic.id, topicId)),
        },
        {
          service: subject.module.subjectsToBillingModulePaymentIntents,
          data: { subjectId, billingModulePaymentIntentId: paymentIntentId },
          setDeletedAt: (deletedAt: Date | null) =>
            tx
              .update(PaymentIntent)
              .set({ deletedAt })
              .where(eq(PaymentIntent.id, paymentIntentId)),
        },
      ]) {
        const { id } = await service.create({ data });
        const params = {
          filters: {
            and: [{ column: "id", method: "eq" as const, value: id }],
          },
        };
        const read = async () => ({
          ids: (await service.find({ params })).map((row) => row.id),
          count: await service.count({ params }),
          detail: (await service.findById({ id }))?.id,
        });
        const visible = { ids: [id], count: 1, detail: id };
        await expect(read()).resolves.toEqual(visible);
        await setDeletedAt(new Date());
        await expect(read()).resolves.toEqual(visible);
        await expect(service.create({ data })).rejects.toThrow(
          "Conflict error. The linked record is unavailable",
        );
        await setDeletedAt(null);
        await expect(read()).resolves.toEqual(visible);
      }
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});
