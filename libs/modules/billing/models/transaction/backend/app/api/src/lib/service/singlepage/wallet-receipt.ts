import Decimal from "decimal.js";
import type {
  ITransactionDetails,
  IWalletCharge,
  IWalletMovement,
  IWalletOperation,
  IWalletPostingReceipt,
} from "@sps/billing/models/transaction/sdk/model";
import type { Service as Denominations } from "@sps/billing/relations/transactions-to-currencies/backend/app/api/src/lib/service";
import type { Service as TransactionLinks } from "@sps/billing/relations/transactions-to-transactions/backend/app/api/src/lib/service";
import type { Service as Parties } from "@sps/billing/relations/transactions-to-wallets/backend/app/api/src/lib/service";
import type { ISelectSchema as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import type { Repository } from "../../repository";
import { WalletPosting } from "../startup/wallet-posting";

type Denomination = Awaited<ReturnType<Denominations["find"]>>[number];
type TransactionLink = Awaited<ReturnType<TransactionLinks["find"]>>[number];
type Party = Awaited<ReturnType<Parties["find"]>>[number];
type ReceiptRows = Awaited<ReturnType<WalletReceipt["load"]>>;

function invalid(id: string, detail: string): never {
  throw new Error(`Configuration error. Billing transaction ${id}: ${detail}`);
}

export class WalletReceipt {
  constructor(
    private readonly repository: Repository,
    private readonly denominations: Denominations,
    private readonly links: TransactionLinks,
    private readonly parties: Parties,
  ) {}

  private async load(
    rows: Transaction[],
    mode: "records" | "history" | "holds" | "populate",
  ) {
    const ids = rows.map(({ id }) => id);
    const postingIds = rows
      .filter(({ operationType }) => operationType)
      .map(({ id }) => id);
    const childIds = rows
      .filter(({ kind }) => kind === "movement" || kind === "charge")
      .map(({ id }) => id);
    const [links, parentLinks] = await Promise.all([
      postingIds.length
        ? this.links.find({
            params: {
              filters: {
                and: [
                  {
                    column: "sourceTransactionId",
                    method: "inArray",
                    value: postingIds,
                  },
                  {
                    column: "variant",
                    method: "inArray",
                    value: ["movement", "charge", "charge-movement"],
                  },
                ],
              },
            },
          })
        : [],
      childIds.length
        ? this.links.find({
            params: {
              filters: {
                and: [
                  {
                    column: "targetTransactionId",
                    method: "inArray",
                    value: childIds,
                  },
                  {
                    column: "variant",
                    method: "inArray",
                    value: ["movement", "charge"],
                  },
                ],
              },
            },
          })
        : [],
    ]);

    const componentIds = [
      ...new Set(links.map(({ targetTransactionId }) => targetTransactionId)),
    ];
    const denominationIds = [...new Set([...ids, ...componentIds])];
    const partyIds = [
      ...new Set([
        ...(mode === "records" ? postingIds : ids),
        ...componentIds,
        ...childIds,
      ]),
    ];
    const [children, denominations, parties, settlements] = await Promise.all([
      componentIds.length
        ? this.repository.find({
            params: {
              filters: {
                and: [{ column: "id", method: "inArray", value: componentIds }],
              },
            },
          })
        : [],
      this.denominations.find({
        params: {
          filters: {
            and: [
              {
                column: "transactionId",
                method: "inArray",
                value: denominationIds,
              },
              { column: "variant", method: "eq", value: "denomination" },
            ],
          },
        },
      }),
      partyIds.length
        ? this.parties.find({
            params: {
              filters: {
                and: [
                  {
                    column: "transactionId",
                    method: "inArray",
                    value: partyIds,
                  },
                ],
              },
              orderBy: { and: [{ column: "createdAt", method: "asc" }] },
            },
          })
        : [],
      mode === "history"
        ? this.links.find({
            params: {
              filters: {
                and: [
                  {
                    column: "sourceTransactionId",
                    method: "inArray",
                    value: ids,
                  },
                  { column: "variant", method: "eq", value: "settlement" },
                ],
              },
              orderBy: { and: [{ column: "createdAt", method: "asc" }] },
            },
          })
        : [],
    ]);
    const denominationsById = new Map<string, Denomination>();
    for (const denomination of denominations) {
      if (denominationsById.has(denomination.transactionId)) {
        invalid(denomination.transactionId, "multiple denominations");
      }
      denominationsById.set(denomination.transactionId, denomination);
    }
    const linksBySource = new Map<string, TransactionLink[]>();
    for (const link of links) {
      const current = linksBySource.get(link.sourceTransactionId) ?? [];
      current.push(link);
      linksBySource.set(link.sourceTransactionId, current);
    }
    const partiesById = new Map<string, Map<Party["variant"], string>>();
    for (const party of parties) {
      const roles = partiesById.get(party.transactionId) ?? new Map();
      if (
        party.variant !== "sender" &&
        party.variant !== "recipient" &&
        party.variant !== "payer" &&
        party.variant !== "provider" &&
        party.variant !== "advance-recipient"
      ) {
        continue;
      }
      const previous = roles.get(party.variant);
      if (previous && previous !== party.walletId) {
        invalid(party.transactionId, `conflicting ${party.variant} wallets`);
      }
      roles.set(party.variant, party.walletId);
      partiesById.set(party.transactionId, roles);
    }
    const reservationIds = new Map<string, string>();
    for (const settlement of settlements) {
      if (!reservationIds.has(settlement.sourceTransactionId)) {
        reservationIds.set(
          settlement.sourceTransactionId,
          settlement.targetTransactionId,
        );
      }
    }
    return {
      denominationsById,
      linksBySource,
      parties,
      partiesById,
      childrenById: new Map<string, Transaction>(
        children.map((child) => [child.id, child] as const),
      ),
      parentsByChild: new Map<string, TransactionLink["variant"]>(
        parentLinks.map(
          ({ targetTransactionId, variant }) =>
            [targetTransactionId, variant] as const,
        ),
      ),
      reservationIds,
    };
  }

  private denomination(data: ReceiptRows, id: string) {
    const denomination = data.denominationsById.get(id);
    if (!denomination) {
      invalid(id, "missing denomination");
    }
    return denomination;
  }

  private requiredParty(data: ReceiptRows, id: string, role: Party["variant"]) {
    const walletId = data.partiesById.get(id)?.get(role);
    if (!walletId) {
      invalid(id, `missing ${role} wallet`);
    }
    return walletId;
  }

  private addOrdered<T>(items: Map<number, T>, link: TransactionLink, item: T) {
    const index = link.orderIndex;
    if (index === null || index < 0 || items.has(index)) {
      invalid(link.sourceTransactionId, `invalid ${link.variant} order`);
    }
    items.set(index, item);
  }

  private ordered<T>(id: string, items: Map<number, T>) {
    return Array.from({ length: items.size }, (_, index) => {
      const item = items.get(index);
      if (!item) {
        invalid(id, "missing ordered component");
      }
      return item;
    });
  }

  private posting(
    row: Transaction,
    data: ReceiptRows,
  ): IWalletPostingReceipt | null {
    if (!row.operationType) {
      return null;
    }
    if (
      !row.operationKey ||
      row.kind !== "transfer" ||
      row.state !== "posted"
    ) {
      invalid(row.id, "invalid wallet operation");
    }

    const currencyPrecisions: Record<string, number> = {};
    const currencyIdFor = (id: string) => {
      const { currencyId, precision } = this.denomination(data, id);
      if (precision === null) {
        invalid(id, "missing posted currency precision");
      }
      if (
        currencyPrecisions[currencyId] !== undefined &&
        currencyPrecisions[currencyId] !== precision
      ) {
        invalid(id, "conflicting posted currency precision");
      }
      currencyPrecisions[currencyId] = precision;
      return currencyId;
    };

    const currencyId = currencyIdFor(row.id);
    const recipientWalletId = this.requiredParty(data, row.id, "recipient");
    const senderWalletId =
      row.operationType === "deposit"
        ? recipientWalletId
        : this.requiredParty(data, row.id, "sender");
    const amount = new Decimal(row.amount).toFixed();
    const chargesById = new Map<string, IWalletCharge>();
    const orderedCharges = new Map<number, IWalletCharge>();
    const additionalMovements = new Map<number, IWalletMovement>();

    const links = data.linksBySource.get(row.id) ?? [];
    for (const link of links) {
      if (link.variant !== "charge") {
        continue;
      }
      const child = data.childrenById.get(link.targetTransactionId);
      if (
        !child ||
        child.kind !== "charge" ||
        !child.chargeLabel ||
        chargesById.has(child.id)
      ) {
        invalid(row.id, "invalid charge relation");
      }
      const parties = data.partiesById.get(child.id);
      const payerWalletId = parties?.get("payer");
      const chargeRecipientWalletId = parties?.get("recipient");
      const charge = {
        id: child.chargeLabel,
        currencyId: currencyIdFor(child.id),
        amount: new Decimal(child.amount).toFixed(),
        ...(payerWalletId && { payerWalletId }),
        ...(chargeRecipientWalletId && {
          recipientWalletId: chargeRecipientWalletId,
        }),
        ...(child.providerConfirmation !== null && {
          providerConfirmation: child.providerConfirmation,
        }),
      };
      chargesById.set(child.id, charge);
      this.addOrdered(orderedCharges, link, charge);
    }

    let counterMovements = 0;
    const postedCharges = new Set<string>();
    for (const link of links) {
      if (link.variant === "movement") {
        const child = data.childrenById.get(link.targetTransactionId);
        if (!child || child.kind !== "movement") {
          invalid(row.id, "invalid wallet movement relation");
        }
        this.addOrdered(additionalMovements, link, {
          currencyId: currencyIdFor(child.id),
          amount: new Decimal(child.amount).toFixed(),
          fromWalletId: this.requiredParty(data, child.id, "sender"),
          toWalletId: this.requiredParty(data, child.id, "recipient"),
        });
        counterMovements++;
      }
      if (link.variant === "charge-movement") {
        const charge = chargesById.get(link.targetTransactionId);
        if (
          !charge ||
          charge.providerConfirmation ||
          postedCharges.has(link.targetTransactionId) ||
          !charge.payerWalletId ||
          !charge.recipientWalletId
        ) {
          invalid(row.id, "invalid posted charge relation");
        }
        this.addOrdered(additionalMovements, link, {
          currencyId: charge.currencyId,
          amount: charge.amount,
          fromWalletId: charge.payerWalletId,
          toWalletId: charge.recipientWalletId,
          chargeId: charge.id,
        });
        postedCharges.add(link.targetTransactionId);
      }
    }

    for (const [id, charge] of chargesById) {
      if (
        charge.amount !== "0" &&
        !charge.providerConfirmation &&
        !postedCharges.has(id)
      ) {
        invalid(row.id, "missing posted charge relation");
      }
    }
    if (counterMovements !== (row.operationType === "exchange" ? 1 : 0)) {
      invalid(row.id, "invalid number of exchange movements");
    }
    if (row.operationType === "deposit") {
      if (links.length) {
        invalid(row.id, "external credit has wallet movements or charges");
      }
    } else {
      const principal = {
        fromWalletId: senderWalletId,
        toWalletId: recipientWalletId,
        currencyId,
        amount,
      };
      const lastIndex = additionalMovements.size;
      for (let index = 0; index <= lastIndex; index++) {
        if (!additionalMovements.has(index)) {
          additionalMovements.set(index, principal);
          break;
        }
      }
    }

    const input = {
      operationType: row.operationType,
      operationKey: row.operationKey,
      purpose: row.purpose,
      senderWalletId,
      recipientWalletId,
      currencyId,
      amount,
      movements: this.ordered(row.id, additionalMovements),
      charges: this.ordered(row.id, orderedCharges),
    };
    return {
      ...input,
      currencyPrecisions,
      totals: WalletPosting.totals(input),
    };
  }

  private project(row: Transaction, data: ReceiptRows): ITransactionDetails {
    const {
      workAmount,
      providerAmount,
      chargeLabel,
      providerConfirmation,
      provider,
      providerChargeId,
      providerInvoicePaymentId,
      providerBalanceTransactionId,
      ...fields
    } = row;
    const denomination = this.denomination(data, row.id);
    if (row.kind === "movement" || row.kind === "charge") {
      const zeroWorkCharge =
        row.kind === "charge" &&
        row.purpose === "customer-work-payment" &&
        new Decimal(row.amount).isZero();
      if (!zeroWorkCharge && data.parentsByChild.get(row.id) !== row.kind) {
        invalid(row.id, "missing parent wallet operation");
      }
      if (row.kind === "movement") {
        this.requiredParty(data, row.id, "sender");
        this.requiredParty(data, row.id, "recipient");
      }
    }
    if (workAmount === null && providerAmount !== null) {
      invalid(row.id, "missing settled work amount");
    }
    return {
      ...fields,
      currencyId: denomination.currencyId,
      fundingPrecision: row.operationType ? null : denomination.precision,
      settlement:
        workAmount === null
          ? null
          : {
              workAmount: new Decimal(workAmount).toFixed(),
              ...(providerAmount !== null && {
                providerAmount: new Decimal(providerAmount).toFixed(),
              }),
            },
      walletPosting: this.posting(row, data),
      ...(chargeLabel !== null && { chargeLabel }),
      ...(provider !== null && { provider }),
      ...(providerInvoicePaymentId !== null && { providerInvoicePaymentId }),
      ...(providerChargeId !== null && { providerChargeId }),
      ...(providerBalanceTransactionId !== null && {
        providerBalanceTransactionId,
      }),
      ...(providerConfirmation !== null && { providerConfirmation }),
    };
  }

  async read(rows: Transaction[]) {
    if (!rows.length) {
      return [];
    }
    const data = await this.load(rows, "records");
    return rows.map((row) => this.project(row, data));
  }

  async holds(rows: Transaction[]) {
    if (!rows.length) {
      return [];
    }
    const data = await this.load(rows, "holds");
    return rows.map(({ id, amount, advanceAmount }) => {
      const senderWalletId = this.requiredParty(data, id, "sender");
      this.requiredParty(data, id, "recipient");
      const { currencyId, precision } = this.denomination(data, id);
      return {
        currencyId,
        precision: precision ?? 12,
        senderWalletId,
        advanceRecipientWalletId: data.partiesById
          .get(id)
          ?.get("advance-recipient"),
        amount,
        advanceAmount,
      };
    });
  }

  private async walletHistoryLinks(
    data: ReceiptRows,
    rowIds: string[],
    walletId: string,
  ) {
    const pageIds = new Set(
      rowIds.filter((id) => {
        const roles = data.partiesById.get(id);
        return (
          roles?.get("sender") === walletId ||
          roles?.get("recipient") === walletId ||
          roles?.get("advance-recipient") === walletId
        );
      }),
    );
    const linksByTransaction = new Map<string, TransactionLink[]>();
    if (!pageIds.size) {
      return linksByTransaction;
    }
    const [outgoing, incoming] = await Promise.all(
      ["sourceTransactionId", "targetTransactionId"].map((column) =>
        this.links.find({
          params: {
            filters: {
              and: [
                { column, method: "inArray", value: [...pageIds] },
                {
                  column: "variant",
                  method: "inArray",
                  value: ["settlement", "request-hold", "allocation", "refund"],
                },
              ],
            },
          },
        }),
      ),
    );
    const links = new Map(
      [...outgoing, ...incoming].map((link) => [link.id, link]),
    );
    const relatedIds = new Set<string>();
    for (const { sourceTransactionId, targetTransactionId } of links.values()) {
      if (!pageIds.has(sourceTransactionId)) {
        relatedIds.add(sourceTransactionId);
      }
      if (!pageIds.has(targetTransactionId)) {
        relatedIds.add(targetTransactionId);
      }
    }
    const scopedParties = relatedIds.size
      ? await this.parties.find({
          params: {
            filters: {
              and: [
                {
                  column: "transactionId",
                  method: "inArray",
                  value: [...relatedIds],
                },
                { column: "walletId", method: "eq", value: walletId },
                {
                  column: "variant",
                  method: "inArray",
                  value: ["sender", "recipient", "advance-recipient"],
                },
              ],
            },
          },
        })
      : [];
    const scopedIds = new Set([
      ...pageIds,
      ...scopedParties.map(({ transactionId }) => transactionId),
    ]);
    for (const link of links.values()) {
      if (
        !scopedIds.has(link.sourceTransactionId) ||
        !scopedIds.has(link.targetTransactionId)
      ) {
        continue;
      }
      const transactionId = pageIds.has(link.sourceTransactionId)
        ? link.sourceTransactionId
        : link.targetTransactionId;
      const current = linksByTransaction.get(transactionId) ?? [];
      current.push(link);
      linksByTransaction.set(transactionId, current);
    }
    return linksByTransaction;
  }

  async walletHistory(
    rows: Transaction[],
    walletId: string,
  ): Promise<IWalletOperation[]> {
    if (!rows.length) {
      return [];
    }
    const data = await this.load(rows, "populate");
    const historyLinks = await this.walletHistoryLinks(
      data,
      rows.map(({ id }) => id),
      walletId,
    );
    return rows.map((row) => {
      const record = this.project(row, data);
      const {
        id,
        createdAt,
        currencyId,
        kind,
        state,
        purpose,
        amount,
        operationType,
      } = record;
      const roles = data.partiesById.get(id);
      const senderWalletId = roles?.get("sender");
      const recipientWalletId = roles?.get("recipient");
      const principal =
        senderWalletId === walletId || recipientWalletId === walletId;
      const advance = roles?.get("advance-recipient") === walletId;
      const visibleTransactions = new Set<string>();
      if (principal || advance) {
        visibleTransactions.add(id);
      }
      const links = data.linksBySource.get(id) ?? [];
      const movements: IWalletOperation["movements"] = [];
      if (operationType === "deposit" && recipientWalletId === walletId) {
        movements.push({
          transactionId: id,
          currencyId,
          amount: record.walletPosting?.amount ?? amount,
          direction: "credit",
          counterpartyWalletId: null,
        });
      } else if (record.walletPosting) {
        for (const [
          index,
          movement,
        ] of record.walletPosting.movements.entries()) {
          const link = links.find(
            (item) =>
              item.orderIndex === index &&
              (item.variant === "movement" ||
                item.variant === "charge-movement"),
          );
          const transactionId = link?.targetTransactionId ?? id;
          if (movement.fromWalletId === walletId) {
            visibleTransactions.add(transactionId);
            movements.push({
              transactionId,
              currencyId: movement.currencyId,
              amount: movement.amount,
              direction: "debit",
              counterpartyWalletId: movement.toWalletId,
            });
          }
          if (movement.toWalletId === walletId) {
            visibleTransactions.add(transactionId);
            movements.push({
              transactionId,
              currencyId: movement.currencyId,
              amount: movement.amount,
              direction: "credit",
              counterpartyWalletId: movement.fromWalletId,
            });
          }
        }
      } else if (kind === "transfer" && state === "posted") {
        if (senderWalletId === walletId) {
          movements.push({
            transactionId: id,
            currencyId,
            amount,
            direction: "debit",
            counterpartyWalletId: recipientWalletId ?? null,
          });
        }
        if (recipientWalletId === walletId) {
          movements.push({
            transactionId: id,
            currencyId,
            amount,
            direction: "credit",
            counterpartyWalletId: senderWalletId ?? null,
          });
        }
      }
      return {
        id,
        createdAt: createdAt.toISOString(),
        kind,
        state,
        purpose,
        operationType,
        currencyId: principal || advance ? currencyId : null,
        amount: principal ? amount : advance ? record.advanceAmount : null,
        movements,
        transactionsToWallets: data.parties
          .filter(
            (party) =>
              party.walletId === walletId &&
              visibleTransactions.has(party.transactionId),
          )
          .map(({ id, transactionId, walletId, variant }) => ({
            id,
            transactionId,
            walletId,
            variant,
          })),
        transactionsToCurrencies: [...visibleTransactions].map(
          (transactionId) => {
            const { id, currencyId, variant, precision } = this.denomination(
              data,
              transactionId,
            );
            return { id, transactionId, currencyId, variant, precision };
          },
        ),
        transactionsToTransactions: [
          ...links.filter((link) =>
            visibleTransactions.has(link.targetTransactionId),
          ),
          ...(historyLinks.get(id) ?? []),
        ].map(
          ({
            id,
            sourceTransactionId,
            targetTransactionId,
            variant,
            orderIndex,
          }) => ({
            id,
            sourceTransactionId,
            targetTransactionId,
            variant,
            orderIndex,
          }),
        ),
      };
    });
  }

  async history(rows: Transaction[]) {
    if (!rows.length) {
      return [];
    }
    const data = await this.load(rows, "history");
    return rows.map((row) => {
      const projected = this.project(row, data);
      const senderWalletId =
        projected.walletPosting?.senderWalletId ??
        this.requiredParty(data, row.id, "sender");
      const recipientWalletId =
        projected.walletPosting?.recipientWalletId ??
        this.requiredParty(data, row.id, "recipient");
      return {
        ...projected,
        reservationId: data.reservationIds.get(row.id) ?? null,
        senderWalletId,
        recipientWalletId,
        advanceRecipientWalletId: data.partiesById
          .get(row.id)
          ?.get("advance-recipient"),
      };
    });
  }
}
