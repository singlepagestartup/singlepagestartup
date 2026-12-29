/**
 * BDD Suite: Widget read authorization.
 * Given: two Widgets with exact public read permissions and separate disposable roles.
 * When: those permissions acquire roles, a reader joins one role and receives a temporary root grant.
 * Then: concrete Widget access follows current role membership, including revocation and query normalization.
 */
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { signJwt } from "@sps/backend-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { App as RbacApp } from "@sps/rbac/backend/app/api/src/lib/app";
import { route as subjectRoute } from "@sps/rbac/models/subject/sdk/model";
import {
  createAppAssembly,
  ExceptionFilter,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import {
  DATABASE_OPTIONS,
  KV_PROVIDER,
  RBAC_JWT_SECRET,
} from "@sps/shared-utils";
import { route as widgetRoute } from "@sps/website-builder/models/widget/sdk/model";
import { createService } from "../../../../bootstrap";
import { Handler } from ".";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("checks each Widget ID and current role through the Subject authorization controller", async () => {
  expect(["localhost", "127.0.0.1", "::1"]).toContain(DATABASE_OPTIONS.host);
  const assembly = createAppAssembly();
  const subject = createService(assembly);
  new RbacApp(new ExceptionFilter(), assembly).configureRecordAccess();
  const { widget } = subject.modules.websiteBuilder;
  const { permission, rolesToPermissions } = subject.module.role.module;
  const handler = new Handler(subject);
  const app = new Hono();
  const endpoint = subjectRoute + "/authentication/is-authorized";
  app.get(endpoint, (c, next) => handler.execute(c, next));
  const check = async (route: string, token?: string, method = "GET") => {
    const query = new URLSearchParams({
      "permission[route]": route,
      "permission[method]": method,
      "permission[type]": "HTTP",
    });
    const response = await app.request(endpoint + "?" + query, {
      headers: token ? { Authorization: token } : {},
    });
    return response.status;
  };

  const rollback = new Error("Rollback Widget permissions");
  try {
    await withConsistencyTransaction(getDrizzle({}), async () => {
      const first = await widget.create({ data: { variant: "default" } });
      const second = await widget.create({ data: { variant: "default" } });
      const opened = widgetRoute + "/" + first.id;
      const closed = widgetRoute + "/" + second.id;
      // The public reads are deliberate grants for these two test records.
      await permission.ensureRecordReads([opened, closed]);
      expect(await check(opened)).toBe(200);
      expect(await check(closed)).toBe(200);
      expect(await check(closed + "?preview=1")).toBe(200);

      const { permissions } = await subject.protectedContent.grants(
        [opened, closed],
        ["GET"],
      );
      expect(permissions).toHaveLength(2);
      const firstGrant = permissions.find((row) => row.path === opened)!;
      const secondGrant = permissions.find((row) => row.path === closed)!;
      // A role on the exact Widget grant controls this test regardless of
      // the public templates installed by the project.
      const closedRole = await subject.module.role.create({
        data: { slug: randomUUID(), title: "Closed Widget reader" },
      });
      await rolesToPermissions.create({
        data: { roleId: closedRole.id, permissionId: secondGrant.id },
      });
      expect(await check(closed)).toBe(403);
      expect(await check(closed + "?preview=1")).toBe(403);
      expect(await check(closed, undefined, "get")).toBe(403);
      expect(await check(opened)).toBe(200);

      const reader = await subject.create({ data: {} });
      const token = await signJwt(
        { subjectId: reader.id, type: "access", lifetimeInSeconds: 300 },
        RBAC_JWT_SECRET!,
      );
      const role = await subject.module.role.create({
        data: { slug: randomUUID(), title: "Widget reader" },
      });
      await rolesToPermissions.create({
        data: { roleId: role.id, permissionId: firstGrant.id },
      });
      expect(await check(opened)).toBe(403);
      expect(await check(opened, token)).toBe(403);
      const membership = await subject.module.subjectsToRoles.create({
        data: { roleId: role.id, subjectId: reader.id },
      });
      expect(await check(opened, token)).toBe(200);
      expect(await check(closed, token)).toBe(403);
      const access = subject.isAuthorizedService;
      expect(await access.hasRootPermission(reader.id)).toBe(false);
      const root = await permission.resolveRootPermission("HTTP");
      if (!root) {
        throw new Error(
          "The development database must contain its seeded root Permission",
        );
      }
      const grant = await rolesToPermissions.create({
        data: { roleId: role.id, permissionId: root.id },
      });
      expect(await access.hasRootPermission(reader.id)).toBe(true);
      expect(await check(closed, token)).toBe(200);
      await rolesToPermissions.delete({ id: grant.id });
      expect(await access.hasRootPermission(reader.id)).toBe(false);
      expect(await check(closed, token)).toBe(403);
      await subject.module.subjectsToRoles.delete({ id: membership.id });
      expect(await check(opened, token)).toBe(403);
      expect(await check(closed, token)).toBe(403);
      await widget.delete({ id: first.id });
      const remaining = await subject.protectedContent.grants(
        [opened, closed],
        ["GET"],
      );
      expect(remaining.permissions.map(({ id }) => id).sort()).toEqual(
        [firstGrant.id, secondGrant.id].sort(),
      );
      expect(await widget.findById({ id: first.id })).toBeFalsy();
      expect(await check(closed)).toBe(403);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) {
      throw error;
    }
    return;
  }
  throw new Error("The test transaction must roll back");
});
