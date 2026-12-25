/**
 * BDD Suite: RBAC reads before journal delivery.
 * Given two API assemblies and a writer on the connected development database
 * When a grant moves or a subject changes their profile or ends a session
 * Then each subsequent request sees the committed state, even in a warm process.
 */
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { sign } from "hono/jwt";
import { Hono } from "hono";
import { createAppAssembly, consistencyContext } from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { ConsistencyStore } from "@sps/providers-db/consistency";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as Identity } from "@sps/rbac/models/identity/backend/repository/database";
import { Table as Permission } from "@sps/rbac/models/permission/backend/repository/database";
import { Table as Role } from "@sps/rbac/models/role/backend/repository/database";
import { Table as Membership } from "@sps/rbac/relations/subjects-to-roles/backend/repository/database";
import { Table as Grant } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { Table as Login } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { createService } from "../../../bootstrap";
import { Handler as Profile } from "../../../controller/startup/authentication/me";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_JWT_SECRET: "integration-read-cache",
  RBAC_READ_CACHE_TTL_MS: 30000,
}));

const db = getDrizzle({});
const store = new ConsistencyStore();
const first = createService(createAppAssembly());
const second = createService(createAppAssembly());

function request<T>(read: () => Promise<T>) {
  return consistencyContext.run(
    {
      complete: true,
      dependencies: new Map(),
      resources: new Set(),
      isCovered: (resource) => store.covered(resource),
    },
    read,
  );
}

const token = (id: string) =>
  sign(
    {
      subject: { id },
      typ: "access",
      iat: Math.floor(Date.now() / 1000) - 10,
      exp: Math.floor(Date.now() / 1000) + 600,
    },
    "integration-read-cache",
    "HS256",
  );

afterAll(async () => {
  await getPostgresClient().end();
  await resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("recomputes public access, old and new route grants and user membership on both replicas", async () => {
  const subjectId = randomUUID();
  const roleId = randomUUID();
  const otherRole = randomUUID();
  const a = randomUUID();
  const b = randomUUID();
  const binding = randomUUID();
  const jwt = await token(subjectId);
  const path = (id: string) => "/api/cache-test/" + id;
  const read = (service: typeof first, id: string, value?: string) =>
    request(() =>
      service.isAuthorized({
        permission: { type: "HTTP", method: "GET", route: path(id) },
        authorization: { value },
      }),
    );
  const resolve = jest.spyOn(
    first.module.role.module.permission,
    "resolveByRoute",
  );
  try {
    await db.insert(Subject).values({ id: subjectId });
    await db
      .insert(Role)
      .values([roleId, otherRole].map((id) => ({ id, slug: id, title: id })));
    await db
      .insert(Permission)
      .values([a, b].map((id) => ({ id, path: path(id) })));
    await db.insert(Membership).values({ subjectId, roleId });
    for (const api of [first, second]) {
      await expect(read(api, a)).resolves.toMatchObject({ public: true });
      await expect(read(api, b)).resolves.toMatchObject({ public: true });
    }
    const before = resolve.mock.calls.length;
    expect(before).toBeGreaterThan(0);
    await expect(read(first, a)).resolves.toMatchObject({ public: true });
    expect(resolve).toHaveBeenCalledTimes(before);
    await db.insert(Grant).values([
      { id: binding, roleId, permissionId: a },
      { roleId: otherRole, permissionId: a },
    ]);
    for (const api of [first, second]) {
      await expect(read(api, a)).rejects.toThrow("Permission error");
      await expect(read(api, a, jwt)).resolves.toMatchObject({ public: false });
    }
    await db
      .update(Grant)
      .set({ permissionId: b })
      .where(eq(Grant.id, binding));
    for (const api of [first, second]) {
      await expect(read(api, a, jwt)).rejects.toThrow("Permission error");
      await expect(read(api, b)).rejects.toThrow("Permission error");
      await expect(read(api, b, jwt)).resolves.toMatchObject({ public: false });
    }
    for (const hide of [
      (deletedAt: Date | null) =>
        db.update(Role).set({ deletedAt }).where(eq(Role.id, roleId)),
      (deletedAt: Date | null) =>
        db.update(Grant).set({ deletedAt }).where(eq(Grant.id, binding)),
      (deletedAt: Date | null) =>
        db
          .update(Membership)
          .set({ deletedAt })
          .where(eq(Membership.subjectId, subjectId)),
    ]) {
      await hide(new Date());
      for (const api of [first, second]) {
        await expect(read(api, b)).rejects.toThrow("Permission error");
        await expect(read(api, b, jwt)).rejects.toThrow("Permission error");
      }
      await hide(null);
      await expect(read(first, b, jwt)).resolves.toMatchObject({
        public: false,
      });
    }
    await db.delete(Membership).where(eq(Membership.subjectId, subjectId));
    await expect(read(first, b, jwt)).rejects.toThrow("Permission error");
    await db.delete(Grant).where(eq(Grant.id, binding));
    await expect(read(second, b)).resolves.toMatchObject({ public: true });
    await db
      .update(Permission)
      .set({ path: path(randomUUID()) })
      .where(eq(Permission.id, b));
    await expect(read(second, b)).rejects.toThrow("Permission error");
  } finally {
    resolve.mockRestore();
    await db.delete(Permission).where(inArray(Permission.id, [a, b]));
    await db.delete(Role).where(inArray(Role.id, [roleId, otherRole]));
    await db.delete(Subject).where(eq(Subject.id, subjectId));
  }
});

it("keeps profiles private, tracks identity links and refuses a revoked session on a hit", async () => {
  const a = randomUUID(),
    b = randomUUID(),
    identityId = randomUUID();
  const app = new Hono();
  const handler = new Profile(first);
  app.get("/me", (c, next) => request(() => handler.execute(c, next)));
  app.onError((error, c) =>
    c.json(
      { error: "denied" },
      "status" in error && error.status === 401 ? 401 : 500,
    ),
  );
  const read = (value: string) =>
    app.request("/me", { headers: { Authorization: "Bearer " + value } });
  const user = await token(a),
    visitor = await token(b);
  const load = jest.spyOn(first, "authenticationMe");
  try {
    await db.insert(Subject).values([{ id: a }, { id: b }]);
    await db.insert(Identity).values({ id: identityId });
    for (const value of [user, user, visitor]) {
      const res = await read(value);
      expect(res.headers.get("Cache-Control")).toBe("private, no-store");
      expect(await res.json()).toMatchObject({
        data: { id: value === user ? a : b, authenticated: false },
      });
    }
    expect(load).toHaveBeenCalledTimes(2);
    await db.insert(Login).values({ subjectId: a, identityId });
    const updated = await (await read(user)).json();
    expect(updated).toMatchObject({ data: { id: a, authenticated: true } });
    expect(updated).not.toHaveProperty("data.tokensValidAfter");
    await db.update(Subject).set({ slug: b }).where(eq(Subject.id, a));
    expect(await (await read(user)).json()).toMatchObject({
      data: { id: a, slug: b },
    });
    await db
      .update(Subject)
      .set({ tokensValidAfter: new Date() })
      .where(eq(Subject.id, a));
    expect((await read(user)).status).toBe(401);
    expect((await read(visitor)).status).toBe(200);
  } finally {
    load.mockRestore();
    await db.delete(Identity).where(eq(Identity.id, identityId));
    await db.delete(Subject).where(inArray(Subject.id, [a, b]));
  }
});
