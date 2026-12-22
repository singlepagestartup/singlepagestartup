/**
 * BDD Suite: invoice timestamps
 * Given the creation date is assigned by the server
 * When a caller supplies a date or a provider resends an invoice
 * Then the original date cannot be forged, overwritten or erased.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  consistencyContext,
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { createService } from "../../bootstrap";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

async function withInvoices(
  run: (service: ReturnType<typeof createService>) => Promise<void>,
) {
  const rollback = new Error("Rollback invoice fixtures");
  try {
    await withConsistencyTransaction(getDrizzle({}), async () => {
      await run(createService(createAppAssembly()));
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}

it("rejects forged dates on both creation paths and lets the database date new invoices", async () => {
  await withInvoices(async (service) => {
    const tx = consistencyContext.getStore()!.database!;
    const providerId = randomUUID();
    const forged = { providerId, createdAt: new Date("2000-01-01T00:00:00Z") };
    await expect(service.create({ data: forged })).rejects.toThrow(
      "server assigned",
    );
    await expect(service.findOrCreate({ data: forged })).rejects.toThrow(
      "server assigned",
    );
    expect(
      await tx.select().from(Invoice).where(eq(Invoice.providerId, providerId)),
    ).toEqual([]);

    // PostgreSQL assigns the same transaction timestamp to both inserts.
    const [reference] = await tx.insert(Invoice).values({}).returning();
    const created = await service.create({
      data: { providerId, status: "open" },
    });
    expect(created).toMatchObject({
      createdAt: reference.createdAt,
      status: "open",
    });
  });
});

it.each(["2000-01-01T00:00:00Z", null, "invalid"])(
  "rejects %s without partially updating the invoice on generic and conditional writes",
  async (date) => {
    await withInvoices(async (service) => {
      const invoice = await service.create({ data: { status: "open" } });
      const { id } = invoice;
      for (const extra of [{}, { metadata: {}, _expectedMetadata: {} }]) {
        await expect(
          service.update({
            id,
            data: {
              ...extra,
              createdAt: date as unknown as Date,
              status: "paid",
            },
          }),
        ).rejects.toThrow("immutable");
        await expect(service.findById({ id })).resolves.toEqual(invoice);
      }
    });
  },
);

it("accepts a provider's unchanged date on payment and retry without modifying the payload", async () => {
  await withInvoices(async (service) => {
    const { id, createdAt } = await service.create({
      data: { status: "open" },
    });
    const stamp = new Date(createdAt).toISOString();
    const data = { id, status: "paid", createdAt: stamp as unknown as Date };
    for (let attempt = 0; attempt < 2; attempt++) {
      await service.update({ id, data });
      await expect(service.findById({ id })).resolves.toMatchObject({
        id,
        createdAt,
        status: "paid",
      });
      expect(data.createdAt).toBe(stamp);
    }
  });
});
