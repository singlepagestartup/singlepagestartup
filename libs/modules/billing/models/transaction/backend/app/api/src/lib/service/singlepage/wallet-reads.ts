import type { IAppAssembly } from "@sps/shared-backend-api";
import { createService as createBalances } from "@sps/billing/relations/wallets-to-currencies/backend/app/api/src/lib/bootstrap";
import { createService as createParties } from "@sps/billing/relations/transactions-to-wallets/backend/app/api/src/lib/bootstrap";
import { createService as createDenominations } from "@sps/billing/relations/transactions-to-currencies/backend/app/api/src/lib/bootstrap";
import { createService as createLinks } from "@sps/billing/relations/transactions-to-transactions/backend/app/api/src/lib/bootstrap";
import {
  and,
  desc,
  eq,
  exists,
  inArray,
  ne,
  notExists,
  notInArray,
  or,
  sql,
  type SQLWrapper,
} from "drizzle-orm";
import type { IModel } from "@sps/billing/models/transaction/sdk/model";
import type { Service as Transactions } from "./index";

export interface IWalletOperationPage {
  before?: string;
  limit?: number;
  transactionId?: string;
  kind?: "exchange";
  currencyIds?: string[];
}

export class WalletReads {
  constructor(
    private readonly service: Transactions,
    private readonly assembly: IAppAssembly,
  ) {}

  async hasAccountHistory(endpoint: "currencyId" | "walletId", id: string) {
    const linked =
      endpoint === "currencyId"
        ? await createDenominations(this.assembly).currencyHasPostings(id)
        : await createParties(this.assembly).walletHasPostings(id);
    if (linked) return true;
    const balance = createBalances(this.assembly).ledgerProjection(
      "ledger_balances",
    );

    await balance.track({
      and: [{ column: endpoint, method: "eq", value: id }],
    });

    const [funded] = await this.service.readQueries
      .select({ id: balance.records.id })
      .from(balance.records)
      .where(
        and(eq(balance.records[endpoint], id), ne(balance.records.amount, "0")),
      )
      .limit(1);
    return Boolean(funded);
  }

  async walletOperationByKey(
    senderWalletId: string,
    operationType: NonNullable<IModel["operationType"]>,
    operationKey: string,
  ) {
    const posted = this.service.ledgerProjection("posted_operation");
    const parties = createParties(this.assembly);
    const sender = parties.ledgerProjection("posted_sender");
    const active = parties.readProjection("active_sender");
    await posted.track();
    await sender.track();
    await active.track();
    // An archived posting must still reserve its idempotency key.
    const [record] = await this.service.readQueries
      .select()
      .from(posted.records)
      .where(
        and(
          eq(posted.records.operationType, operationType),
          eq(posted.records.operationKey, operationKey),
          exists(
            this.service.readQueries
              .select({ id: sender.records.id })
              .from(sender.records)
              .where(
                and(
                  eq(sender.records.transactionId, posted.records.id),
                  eq(sender.records.variant, "sender"),
                  eq(sender.records.walletId, senderWalletId),
                ),
              ),
          ),
        ),
      )
      .limit(1);
    if (!record) return undefined;
    const [participant] = await this.service.readQueries
      .select({ id: active.records.id })
      .from(active.records)
      .where(
        and(
          eq(active.records.transactionId, record.id),
          eq(active.records.variant, "sender"),
          eq(active.records.walletId, senderWalletId),
        ),
      )
      .limit(1);
    if (!participant)
      throw new Error(
        "Conflict error. Wallet operation is no longer available",
      );
    return record;
  }
  async walletOperationRows(
    walletIds: string[],
    limit: number,
    { before, transactionId, kind, currencyIds }: IWalletOperationPage = {},
  ) {
    const operation = this.service.readProjection("account_transactions");
    const parties = createParties(this.assembly).readProjection(
      "operation_participants",
    );
    const movementLinks = createLinks(this.assembly).readProjection(
      "operation_movements",
    );
    await operation.track();
    await parties.track();
    await movementLinks.track();
    const currencies = currencyIds
      ? createDenominations(this.assembly).readProjection(
          "operation_currencies",
        )
      : undefined;
    await currencies?.track();
    // A commission wallet may participate only in a fee movement. Match the
    // currency on the same row as the wallet, including when checking a cursor.
    const currencyScope = (id: SQLWrapper) =>
      currencies && currencyIds
        ? exists(
            this.service.readQueries
              .select({ id: currencies.records.id })
              .from(currencies.records)
              .where(
                and(
                  eq(currencies.records.transactionId, id),
                  eq(currencies.records.variant, "denomination"),
                  inArray(currencies.records.currencyId, currencyIds),
                ),
              ),
          )
        : undefined;
    const walletScope = (receiptId: SQLWrapper) => {
      const direct = this.service.readQueries
        .select({ id: parties.records.id })
        .from(parties.records)
        .where(
          and(
            eq(parties.records.transactionId, receiptId),
            currencyScope(parties.records.transactionId),
            inArray(parties.records.variant, [
              "sender",
              "recipient",
              "advance-recipient",
            ]),
            inArray(parties.records.walletId, walletIds),
          ),
        );
      const movement = this.service.readQueries
        .select({ id: movementLinks.records.id })
        .from(movementLinks.records)
        .innerJoin(
          parties.records,
          and(
            eq(
              parties.records.transactionId,
              movementLinks.records.targetTransactionId,
            ),
          ),
        )
        .where(
          and(
            eq(movementLinks.records.sourceTransactionId, receiptId),
            currencyScope(parties.records.transactionId),
            inArray(movementLinks.records.variant, [
              "movement",
              "charge-movement",
            ]),
            inArray(parties.records.variant, ["sender", "recipient", "payer"]),
            inArray(parties.records.walletId, walletIds),
          ),
        );
      return or(exists(direct), exists(movement));
    };
    const cursor = this.service.readProjection("wallet_operation_cursor");
    if (before)
      await cursor.track({
        and: [{ column: "id", method: "eq", value: before }],
      });
    const earlier = before
      ? sql`(${operation.records.createdAt},${operation.records.id}) < (${this.service.readQueries
          .select({
            createdAt: cursor.records.createdAt,
            id: cursor.records.id,
          })
          .from(cursor.records)
          .where(
            and(
              eq(cursor.records.id, before),
              notInArray(cursor.records.kind, ["movement", "charge"]),
              kind ? eq(cursor.records.operationType, kind) : undefined,
              walletScope(cursor.records.id),
            ),
          )})`
      : undefined;
    return this.service.readQueries
      .select()
      .from(operation.records)
      .where(
        and(
          notInArray(operation.records.kind, ["movement", "charge"]),
          transactionId ? eq(operation.records.id, transactionId) : undefined,
          kind ? eq(operation.records.operationType, kind) : undefined,
          walletScope(operation.records.id),
          earlier,
        ),
      )
      .orderBy(desc(operation.records.createdAt), desc(operation.records.id))
      .limit(limit);
  }

  async heldRows(params: { walletId?: string; currencyId?: string }) {
    const operation = this.service.readProjection("held_transactions");
    const parties = createParties(this.assembly).readProjection(
      "held_participants",
    );
    const currencies = createDenominations(this.assembly).readProjection(
      "held_currencies",
    );
    await parties.track();
    await currencies.track();
    await operation.track({
      and: [{ column: "state", method: "eq", value: "held" }],
    });
    const { walletId, currencyId } = params;
    const walletLinks = this.service.readQueries
      .select({ id: parties.records.id })
      .from(parties.records)
      .where(
        and(
          eq(parties.records.transactionId, operation.records.id),
          inArray(parties.records.variant, [
            "sender",
            "recipient",
            "advance-recipient",
            "provider",
          ]),
          walletId ? eq(parties.records.walletId, walletId) : undefined,
        ),
      );
    const denominations = this.service.readQueries
      .select({ id: currencies.records.id })
      .from(currencies.records)
      .where(
        and(
          eq(currencies.records.transactionId, operation.records.id),
          eq(currencies.records.variant, "denomination"),
        ),
      );
    const matchesCurrency = currencyId
      ? this.service.readQueries
          .select({ id: currencies.records.id })
          .from(currencies.records)
          .where(
            and(
              eq(currencies.records.transactionId, operation.records.id),
              eq(currencies.records.variant, "denomination"),
              eq(currencies.records.currencyId, currencyId),
            ),
          )
      : undefined;
    return this.service.readQueries
      .select()
      .from(operation.records)
      .where(
        and(
          eq(operation.records.state, "held"),
          walletId ? exists(walletLinks) : undefined,
          matchesCurrency
            ? or(exists(matchesCurrency), notExists(denominations))
            : undefined,
        ),
      );
  }
}
