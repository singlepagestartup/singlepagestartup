import { eq, sql } from "drizzle-orm";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import type { IModel } from "@sps/billing/relations/transactions-to-wallets/sdk/model";
import { Repository } from "../../repository";

@injectable()
export class Service extends CRUDService<IModel> {
  ledgerProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  async walletHasPostings(walletId: string) {
    const links = this.ledgerProjection("wallet_postings");
    await links.track({
      and: [{ column: "walletId", method: "eq", value: walletId }],
    });
    const [posting] = await this.readQueries
      .select({ id: links.records.id })
      .from(links.records)
      .where(eq(links.records.walletId, walletId))
      .limit(1);
    return Boolean(posting);
  }
  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: IModel,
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

  declare repository: Repository;

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }

  // The posting service records the original parties first. Further links may annotate the receipt without changing its payer or payee.
  async participantProjection(transactionIds?: string[]) {
    const links = this.readProjection("receipt_wallet_links");
    await links.track(
      transactionIds
        ? {
            and: [
              {
                column: "transactionId",
                method: "inArray",
                value: transactionIds,
              },
            ],
          }
        : undefined,
    );
    const Table = links.records;
    return this.readQueries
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
      .groupBy(Table.transactionId)
      .having(
        sql`count(*) filter (where ${Table.variant} = 'sender') > 0
    and count(*) filter (where ${Table.variant} = 'recipient') > 0`,
      )
      .as("transaction_parties");
  }

  async participants(transactionId: string) {
    const parties = await this.participantProjection([transactionId]);
    const [party] = await this.readQueries
      .select()
      .from(parties)
      .where(eq(parties.transactionId, transactionId));
    return party;
  }

  async attachParticipants(
    transactionId: string,
    parties: {
      senderWalletId: string;
      recipientWalletId: string;
      providerWalletId?: string;
    },
  ) {
    const { senderWalletId, recipientWalletId, providerWalletId } = parties;
    return this.repository.inTransaction(async () => {
      await this.create({
        data: { transactionId, walletId: senderWalletId, variant: "sender" },
      });
      await this.create({
        data: {
          transactionId,
          walletId: recipientWalletId,
          variant: "recipient",
        },
      });
      if (providerWalletId) {
        await this.create({
          data: {
            transactionId,
            walletId: providerWalletId,
            variant: "provider",
          },
        });
      }
    });
  }
}
