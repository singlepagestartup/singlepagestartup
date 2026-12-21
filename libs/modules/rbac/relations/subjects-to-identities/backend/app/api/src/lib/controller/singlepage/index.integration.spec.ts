/**
 * BDD Scenario: administration of provider connections.
 * Given an archived, an in-use and an unused connection,
 * When a generic client or an administrator tries to remove them,
 * Then only the administrator can remove an unused current connection.
 */
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { eq } from "drizzle-orm";
import {
  createAppAssembly,
  configureRecordAccess,
  registerRecordRoute,
  ParseQueryMiddleware,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as Identity } from "@sps/rbac/models/identity/backend/repository/database";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database";
import { route } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { Table as Link } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { Controller } from "../";
import { createService } from "../../bootstrap";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

it("protects the history of provider connections across both delete endpoints", async () => {
  const app = new Hono();
  const assembly = createAppAssembly();
  const service = createService(assembly);
  registerRecordRoute(route, service.repository.configuration?.repository);
  configureRecordAccess(
    {
      visibility: async () => () => undefined,
      create: jest.fn(),
      remove: jest.fn(),
    },
    assembly,
  );
  const controller = new Controller(service);
  app.use(new ParseQueryMiddleware().init());
  for (const { method, path, handler } of controller.httpRoutes)
    app.on(method, path, handler);
  const rollback = new Error("Rollback provider fixtures");
  await expect(
    getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        for (const state of ["archived", "in-use", "unused"]) {
          const subjectId = randomUUID();
          const id = randomUUID();
          await tx.insert(Subject).values({ id: subjectId, slug: subjectId });
          const [identity] = await tx
            .insert(Identity)
            .values({
              provider: "email",
              email: id + "@example.test",
            })
            .returning();
          const variant =
            state === "archived"
              ? "provider-connection-history"
              : "provider-connection";
          const version = randomUUID();
          await tx.insert(Link).values({
            id,
            variant,
            subjectId,
            identityId: identity.id,
            label: "test",
            externalAccount: "private account",
            version,
            active: true,
          });
          if (state === "in-use") {
            await tx.insert(Execution).values({
              assignmentRevision: 1,
              capability: "decision",
              currencyId: randomUUID(),
              providerConnectionId: id,
              providerIdentityId: identity.id,
              credentialVersion: version,
              provider: "openai",
              externalAccount: "private account",
              model: "test",
              terms: {
                maxInputTokens: 1,
                maxOutputTokens: 1,
                inputUsdPerMillion: "0",
                outputUsdPerMillion: "0",
                workMultiplier: "1",
                version: "1",
              },
              maximum: "0",
              state: "delivered",
            });
          }
          const params = new URLSearchParams({
            "filters[and]": JSON.stringify([
              { column: "subjectId", method: "eq", value: subjectId },
            ]),
          });
          const generic = await app.request("/?" + params);
          expect(generic.status).toBe(200);
          expect(await generic.json()).toMatchObject({ data: [] });
          await app.request("/" + id, { method: "DELETE" });
          const admin = await app.request("/admin-records?" + params);
          expect(await admin.json()).toEqual({
            data: [{ id, variant, subjectId, identityId: identity.id }],
          });
          const response = await app.request("/admin-records/" + id, {
            method: "DELETE",
          });
          expect(response.status).toBe(state === "unused" ? 200 : 409);
          const remaining = await tx
            .select({ id: Link.id })
            .from(Link)
            .where(eq(Link.id, id));
          expect(remaining).toEqual(state === "unused" ? [] : [{ id }]);
        }
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
});
