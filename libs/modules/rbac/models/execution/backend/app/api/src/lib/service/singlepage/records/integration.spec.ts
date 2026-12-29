/**
 * BDD Scenario: administration of execution history.
 * Given paid, running and independent finished executions,
 * When an administrator corrects a request copy and removes the finished record,
 * Then only the independent record can be hidden and permanently destroyed.
 */
import { randomUUID } from "node:crypto";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { eq } from "drizzle-orm";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database";
import { Table as BillingLink } from "@sps/rbac/relations/executions-to-billing-module-transactions/backend/repository/database";
import { createService } from "../../../bootstrap";
import { Controller } from "../../../controller";
import { Hono } from "hono";

it("edits the decision request copy and deletes only an unreferenced terminal execution", async () => {
  const service = createService(createAppAssembly());
  const controller = new Controller(service);
  const app = new Hono();
  for (const { method, path, handler } of controller.httpRoutes) {
    app.on(method, path, handler);
  }
  function patch(id: string, data: unknown) {
    const body = new FormData();
    body.set("data", JSON.stringify(data));
    return app.request(`/${id}`, { method: "PATCH", body });
  }
  function remove(id: string) {
    return app.request(`/${id}`, { method: "DELETE" });
  }
  const db = getDrizzle({});
  const undo = new Error("Rollback execution record test");
  const id = randomUUID();
  try {
    await expect(
      db.transaction((tx) =>
        withConsistencyDatabase(tx, async () => {
          const row = {
            id,
            currencyId: randomUUID(),
            capability: "decision" as const,
            stepKey: "stage-check",
            assignmentRevision: 1,
            provider: "openai" as const,
            model: "test",
            externalAccount: "test",
            requestDigest: "original-request-digest",
            maximum: "0",
            state: "delivered" as const,
            terms: {
              maxInputTokens: 1,
              maxOutputTokens: 1,
              inputUsdPerMillion: "0",
              outputUsdPerMillion: "0",
              workMultiplier: "1",
              version: "1",
            },
          };
          const [paid, independent, running] = await tx
            .insert(Execution)
            .values([
              row,
              { ...row, id: randomUUID(), stepKey: "skill-selection" },
              { ...row, id: randomUUID(), state: "dispatching" },
            ])
            .returning();
          const [payment] = await tx
            .insert(Transaction)
            .values({
              kind: "payment",
              state: "posted",
              amount: "0",
              purpose: "test",
            })
            .returning();
          await tx.insert(BillingLink).values({
            executionId: paid.id,
            billingModuleTransactionId: payment.id,
          });
          const decisionInput = [
            { role: "user" as const, content: "Redacted" },
          ];
          const edited = await patch(paid.id, { decisionInput });
          expect(edited.status).toBe(200);
          expect(await edited.json()).toMatchObject({
            data: {
              decisionInput,
              requestDigest: row.requestDigest,
              state: row.state,
            },
          });
          const detail = await app.request(`/${paid.id}`);
          expect(detail.status).toBe(200);
          expect(await detail.json()).toMatchObject({
            data: { decisionInput },
          });
          const ordinary = await patch(independent.id, {
            model: "corrected",
            decisionInput,
          });
          expect(ordinary.status).toBe(200);
          const corrected = await ordinary.json();
          expect(corrected).toMatchObject({
            data: {
              model: "corrected",
              stepKey: "skill-selection",
              decisionInput,
              deletedAt: null,
            },
          });
          expect((await patch(paid.id, { decisionInput: {} })).status).toBe(
            422,
          );
          expect((await patch(paid.id, { state: "reserved" })).status).toBe(
            409,
          );
          expect((await remove(paid.id)).status).toBe(409);
          expect((await patch(running.id, { decisionInput })).status).toBe(409);
          expect((await remove(running.id)).status).toBe(409);
          const bulk = await patch("bulk", [
            { id: running.id, data: { model: "bypass" } },
          ]);
          expect(bulk.status).toBe(409);
          const removed = await remove(independent.id);
          expect(removed.status).toBe(200);
          const [archived] = await tx
            .select({
              deletedAt: Execution.deletedAt,
              updatedAt: Execution.updatedAt,
            })
            .from(Execution)
            .where(eq(Execution.id, independent.id));
          expect(archived.deletedAt).toBeInstanceOf(Date);
          const deletedAt = archived.deletedAt!.toISOString();
          expect(await removed.json()).toEqual({
            data: {
              ...corrected.data,
              deletedAt,
              updatedAt: archived.updatedAt.toISOString(),
            },
          });
          expect((await app.request(`/${independent.id}`)).status).toBe(404);
          for (const { id } of [paid, running]) {
            const retained = await app.request(`/${id}`);
            expect(retained.status).toBe(200);
            expect(await retained.json()).toMatchObject({
              data: { id, deletedAt: null },
            });
          }
          await expect(
            service
              .records()
              .destroy({ id: independent.id, deletedAt, confirm: true }),
          ).resolves.toEqual({ id: independent.id, destroyed: true });
          expect(
            await tx
              .select({ id: Execution.id })
              .from(Execution)
              .where(eq(Execution.id, independent.id)),
          ).toEqual([]);
          const [receipt] = await tx
            .select()
            .from(Transaction)
            .where(eq(Transaction.id, payment.id));
          expect(receipt.state).toBe("posted");
          throw undo;
        }),
      ),
    ).rejects.toBe(undo);
    expect(
      await db
        .select({ id: Execution.id })
        .from(Execution)
        .where(eq(Execution.id, id)),
    ).toEqual([]);
  } finally {
    await getPostgresClient().end();
    resetPostgresClient();
    const kv = new KvProvider({ type: KV_PROVIDER }).client;
    if (kv.client && "disconnect" in kv.client) {
      kv.client.disconnect();
    }
  }
}, 30000);
