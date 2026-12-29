/**
 * BDD Suite: storage constraints for a calendar entry.
 * Given a statement without settlement instructions
 * When the database timezone changes or a caller supplies payment fields
 * Then the calendar day stays fixed and invalid combinations cannot be stored.
 */
import { eq, sql } from "drizzle-orm";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table } from "@sps/billing/models/transaction/backend/repository/database";

const db = getDrizzle({});
const terms = {
  kind: "entry",
  state: "recorded",
  eventAt: new Date("2026-12-12T00:15:00+03:00"),
  eventDate: "2026-12-12",
  direction: "expense",
  purpose: "Travel",
  amount: "60",
} as const;
afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

it("keeps the day across midnight in either time zone", async () => {
  const rollback = new Error("Discard statement");
  await db
    .transaction(async (tx) => {
      await tx.execute(sql`set local time zone 'Pacific/Kiritimati'`);
      const [row] = await tx.insert(Table).values(terms).returning();
      await tx.execute(sql`set local time zone 'America/Los_Angeles'`);
      const [read] = await tx.select().from(Table).where(eq(Table.id, row.id));
      expect(read.eventAt).toEqual(terms.eventAt);
      expect(read.eventDate).toBe(terms.eventDate);
      throw rollback;
    })
    .catch((error) => {
      if (error !== rollback) throw error;
    });
});

it.each([
  { state: "posted" },
  { kind: "reserve" },
  { kind: "transfer" },
  { eventAt: null },
  { eventDate: null },
  { direction: null },
  { purpose: " " },
  { amount: "NaN" },
  { advanceAmount: "1" },
  { operationKey: "payment" },
  { provider: "provider" },
  { providerChargeId: "charge" },
] satisfies Partial<typeof Table.$inferInsert>[])(
  "rejects incompatible terms %p",
  async (data) => {
    await expect(
      db.transaction(async (tx) => {
        await tx.insert(Table).values({ ...terms, ...data });
        throw new Error("Unexpectedly accepted invalid terms");
      }),
    ).rejects.toMatchObject({ cause: { code: "23514" } });
  },
);
