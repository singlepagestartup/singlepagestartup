import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { activeRecord, DatabaseRepository } from "@sps/shared-backend-api";
import { eq, sql } from "drizzle-orm";
import { QueryBuilder } from "drizzle-orm/pg-core";
import { Table } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";

// The posting service records the original parties first. Further links may annotate the receipt without changing its payer or payee.
export const walletParties = new QueryBuilder()
  .select({
    transactionId: Table.transactionId,
    senderWalletId:
      sql<string>`(array_agg(${Table.walletId} order by ${Table.createdAt}, ${Table.id}) filter (where ${Table.variant} = 'sender'))[1]`.as(
        "sender_wallet_id",
      ),
    recipientWalletId:
      sql<string>`(array_agg(${Table.walletId} order by ${Table.createdAt}, ${Table.id}) filter (where ${Table.variant} = 'recipient'))[1]`.as(
        "recipient_wallet_id",
      ),
    providerWalletId: sql<
      string | null
    >`(array_agg(${Table.walletId} order by ${Table.createdAt}, ${Table.id}) filter (where ${Table.variant} = 'provider'))[1]`.as(
      "provider_wallet_id",
    ),
    advanceRecipientWalletId: sql<
      string | null
    >`(array_agg(${Table.walletId} order by ${Table.createdAt}, ${Table.id}) filter (where ${Table.variant} = 'advance-recipient'))[1]`.as(
      "advance_recipient_wallet_id",
    ),
  })
  .from(Table)
  .where(activeRecord(Table))
  .groupBy(Table.transactionId)
  .having(
    sql`count(*) filter (where ${Table.variant} = 'sender') > 0
    and count(*) filter (where ${Table.variant} = 'recipient') > 0`,
  )
  .as("transaction_parties");

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (
      [
        "sender",
        "recipient",
        "advance-recipient",
        "provider",
        "payer",
      ].includes(record.variant)
    ) {
      throw new Error(
        "Conflict error. Wallet parties belong to the financial ledger",
      );
    }
  }

  async participants(transactionId: string) {
    await this.trackRead({
      and: [{ column: "transactionId", method: "eq", value: transactionId }],
    });
    const [parties] = await this.db
      .select()
      .from(walletParties)
      .where(eq(walletParties.transactionId, transactionId));
    return parties;
  }
}
