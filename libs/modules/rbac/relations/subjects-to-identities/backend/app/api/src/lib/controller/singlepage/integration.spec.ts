/**
 * BDD Scenario: administration of provider connections.
 * Given an archived, an in-use and an unused connection,
 * When a reader without a detail grant or an authorized operator uses CRUD,
 * Then private connections stay concealed and only unused current connections can be removed.
 */
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { eq, sql } from "drizzle-orm";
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

it("conceals private provider records and protects their history through standard CRUD", async () => {
  const app = new Hono();
  const assembly = createAppAssembly();
  const service = createService(assembly);
  registerRecordRoute(route, service.repository.configuration?.repository);
  configureRecordAccess(
    {
      visibility: async (context) => () =>
        context?.req.header("authorization") ? undefined : sql`false`,
      create: jest.fn(),
      remove: jest.fn(),
    },
    assembly,
  );
  const controller = new Controller(service);
  const authorized = { headers: { authorization: "Bearer operator" } };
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
              provider: "openai",
              usage: "outbound_api",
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
          for (const filters of [
            params,
            new URLSearchParams({
              "filters[and]": JSON.stringify([
                { column: "identityId", method: "eq", value: identity.id },
              ]),
            }),
            new URLSearchParams({
              "filters[and]": JSON.stringify([
                { column: "id", method: "eq", value: id },
              ]),
            }),
          ]) {
            const generic = await app.request("/?" + filters);
            expect(generic.status).toBe(200);
            expect(await generic.json()).toEqual({
              metadataOnly: true,
              data: [],
            });
            const count = await app.request("/count?" + filters);
            expect(await count.json()).toEqual({ data: 0 });
          }
          expect(
            await service.find({
              params: {
                filters: {
                  and: [
                    { column: "subjectId", method: "eq", value: subjectId },
                  ],
                },
              },
            }),
          ).toEqual([]);
          expect(await service.findById({ id })).toBeUndefined();
          expect(await service.delete({ id })).toBeUndefined();

          const list = await app.request("/?" + params, authorized);
          expect(await list.json()).toEqual({
            metadataOnly: true,
            data: [
              {
                id,
                createdAt: expect.any(String),
                updatedAt: expect.any(String),
                orderIndex: 0,
              },
            ],
          });
          const count = await app.request("/count?" + params, authorized);
          expect(await count.json()).toEqual({ data: 1 });
          const inbound = new URLSearchParams({
            "filters[and]": JSON.stringify([
              { column: "subjectId", method: "eq", value: subjectId },
              {
                column: "variant",
                method: "notInArray",
                value: ["provider-connection", "provider-connection-history"],
              },
            ]),
          });
          const loginRecords = await app.request("/?" + inbound, authorized);
          expect(await loginRecords.json()).toEqual({
            metadataOnly: true,
            data: [],
          });
          const detail = await app.request("/" + id, authorized);
          expect(await detail.json()).toEqual({
            data: {
              id,
              variant,
              subjectId,
              identityId: identity.id,
              orderIndex: 0,
              className: null,
              createdAt: expect.any(String),
              updatedAt: expect.any(String),
            },
          });
          const patch = new FormData();
          patch.set("data", JSON.stringify({ orderIndex: 2 }));
          const update = await app.request("/" + id, {
            ...authorized,
            method: "PATCH",
            body: patch,
          });
          expect(update.status).toBe(403);
          const response = await app.request("/" + id, {
            ...authorized,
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
