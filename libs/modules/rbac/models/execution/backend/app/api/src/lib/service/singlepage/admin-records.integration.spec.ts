import { randomUUID } from "node:crypto";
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
import { createService } from "../../bootstrap";

it("edits the decision request copy and deletes only an unreferenced terminal execution", async () => {
  const service = createService(createAppAssembly());
  const db = getDrizzle({});
  const undo = new Error("Rollback admin record test");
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
              { ...row, id: randomUUID() },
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
          await expect(
            service.updateAdminRecord(paid.id, { decisionInput }),
          ).resolves.toMatchObject({
            decisionInput,
            requestDigest: row.requestDigest,
            state: row.state,
          });
          await expect(
            service.updateAdminRecord(paid.id, {
              decisionInput,
              state: "reserved",
            }),
          ).rejects.toThrow();
          await expect(service.deleteAdminRecord(paid.id)).rejects.toThrow(
            "billing transaction",
          );
          await expect(
            service.updateAdminRecord(running.id, { decisionInput }),
          ).rejects.toThrow("in progress");
          await expect(service.deleteAdminRecord(running.id)).rejects.toThrow(
            "in progress",
          );
          await expect(
            service.deleteAdminRecord(independent.id),
          ).resolves.toMatchObject({ id: independent.id });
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
  }
}, 30000);
