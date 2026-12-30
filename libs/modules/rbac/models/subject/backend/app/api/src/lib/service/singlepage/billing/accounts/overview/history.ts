import type {
  IAccountReceipt,
  IWalletHistoryParams,
} from "@sps/rbac/models/subject/sdk/model";
import type { AccountServices } from "../access";
import { inIds } from "../../../ecommerce/customer-work/utils";

export class AccountHistory {
  constructor(protected readonly subject: AccountServices) {}
  protected get ecommerce() {
    return this.subject.modules.ecommerce;
  }
  async history(
    ownedIds: Set<string>,
    params: IWalletHistoryParams = { limit: 50 },
    currencies?: ReadonlySet<string>,
  ) {
    const history =
      await this.subject.modules.billing.transaction.listWalletOperations(
        [...ownedIds],
        { ...params, currencyIds: currencies ? [...currencies] : undefined },
      );
    const receiptIds = history.items.map((row) => row.id);
    if (!receiptIds.length) {
      return { items: [], nextCursor: history.nextCursor };
    }
    const [refunds, work, initiators] = await Promise.all([
      this.ecommerce.ordersToBillingModuleTransactions.refundOrigins(
        receiptIds,
      ),
      this.subject.module.subjectsToBillingModuleTransactions.forWalletHistory([
        ...new Set(
          history.items.flatMap((row) =>
            row.reservationId ? [row.id, row.reservationId] : [row.id],
          ),
        ),
      ]),
      this.subject.module.subjectsToBillingModuleTransactions.initiators(
        receiptIds,
      ),
    ]);
    const originals = new Map(
      history.items.map((row) => [row.id, row.walletPosting]),
    );
    const missing = new Set(
      [...refunds.values()].filter((id) => !originals.has(id)),
    );
    const acceptedIds = [...new Set([...receiptIds, ...refunds.values()])];
    const [checkouts, quotes, earlierReceipts] = await Promise.all([
      this.ecommerce.order.walletSettlement.acceptedForReceipts(acceptedIds),
      this.ecommerce.storesToProducts.bank.acceptedForReceipts(acceptedIds),
      missing.size
        ? this.subject.modules.billing.transaction.findReceipt(
            inIds("id", missing),
          )
        : [],
    ]);
    for (const receipt of earlierReceipts) {
      originals.set(receipt.id, receipt.walletPosting);
    }
    const workByTransaction = new Map(work.map((row) => [row.id, row]));
    // A wallet may see a fee without participating in the transfer itself.
    const transfers = history.items.filter(
      (row) =>
        (row.walletPosting?.operationType ?? row.kind) === "transfer" &&
        row.state === "posted" &&
        (ownedIds.has(row.senderWalletId) ||
          ownedIds.has(row.recipientWalletId)) &&
        (!currencies || currencies.has(row.currencyId)),
    );
    const recipientAssignments = transfers.flatMap(({ id }) => {
      const assignmentId = quotes.get(id)?.recipientAssignmentId;
      return assignmentId ? [assignmentId] : [];
    });
    const assignments = recipientAssignments.length
      ? await this.ecommerce.storesToBillingModuleWallets.find(
          inIds("id", recipientAssignments, { variant: "bank-settlement" }),
        )
      : [];
    const settlements = new Map(assignments.map((row) => [row.id, row]));
    const storeIds = new Set([
      ...work.map((row) => row.storeId),
      ...assignments.map((row) => row.storeId),
    ]);
    const stores = storeIds.size
      ? await this.ecommerce.store.find(inIds("id", storeIds))
      : [];
    const storesById = new Map(stores.map((store) => [store.id, store]));
    const parties = new Map(
      transfers.map(({ id, senderWalletId, recipientWalletId }) => {
        const quote = quotes.get(id);
        // A servicing bank is not the payee. Use the assignment accepted with the quote.
        const assignment =
          quote && settlements.get(quote.recipientAssignmentId);
        const recipient =
          assignment &&
          assignment.walletId === recipientWalletId &&
          assignment.storeId === quote?.storeId
            ? storesById.get(assignment.storeId)
            : undefined;
        return [
          id,
          {
            senderWalletId,
            recipientWalletId,
            ...(recipient && {
              recipientStoreTitle:
                recipient.title?.ru || recipient.title?.en || recipient.slug,
            }),
          },
        ];
      }),
    );
    const receipts: IAccountReceipt[] = [];
    for (const row of history.items) {
      const post = row.walletPosting;
      if (!post) {
        if (currencies && !currencies.has(row.currencyId)) {
          continue;
        }
        const walletIds = [row.senderWalletId, row.recipientWalletId].filter(
          (id): id is string => Boolean(id && ownedIds.has(id)),
        );
        const movements: IAccountReceipt["movements"] = [];
        if (row.kind === "transfer" && row.state === "posted") {
          if (row.senderWalletId && ownedIds.has(row.senderWalletId))
            movements.push({
              walletId: row.senderWalletId,
              amount: "-" + row.amount,
              currencyId: row.currencyId,
            });
          if (row.recipientWalletId && ownedIds.has(row.recipientWalletId))
            movements.push({
              walletId: row.recipientWalletId,
              amount: row.amount,
              currencyId: row.currencyId,
            });
        }
        const workRecord = workByTransaction.get(row.id);
        const reservation = row.reservationId
          ? workByTransaction.get(row.reservationId)
          : workRecord;
        const storeId = reservation?.storeId ?? workRecord?.storeId;
        const supplier = storeId ? storesById.get(storeId) : undefined;
        const agentPayout =
          row.purpose === "agent-work-payout" ||
          (reservation?.workFunding?.payer === "store-owner" &&
            row.purpose === "agent-work" &&
            row.kind === "transfer" &&
            Boolean(reservation.workFunding.assignmentId));
        let reservationAmounts: IAccountReceipt["reservationAmounts"];
        if (row.kind === "reserve") {
          const chargedAmount =
            row.purpose === "customer-work-hold" && row.state === "settled"
              ? row.settlement?.workAmount
              : undefined;
          reservationAmounts = walletIds.map((walletId) => ({
            walletId,
            amount: row.amount,
            currencyId: row.currencyId,
            chargedAmount,
          }));
          const advanceWallet = row.advanceRecipientWalletId;
          if (
            advanceWallet &&
            ownedIds.has(advanceWallet) &&
            !walletIds.includes(advanceWallet)
          ) {
            walletIds.push(advanceWallet);
            reservationAmounts.push({
              walletId: advanceWallet,
              amount: row.advanceAmount,
              currencyId: row.currencyId,
              advance: true,
            });
          }
        }
        receipts.push({
          id: row.id,
          ...parties.get(row.id),
          initiatorId: initiators.get(row.id) ?? undefined,
          storeId,
          storeTitle:
            supplier?.title?.ru ||
            supplier?.title?.en ||
            supplier?.adminTitle ||
            supplier?.slug,
          workPayer: agentPayout
            ? "store-owner"
            : reservation?.workFunding?.payer,
          agentSubjectId: agentPayout
            ? (workRecord?.recipientId ?? undefined)
            : undefined,
          createdAt: new Date(row.createdAt).toISOString(),
          kind: row.kind,
          status: row.state,
          reservationAmounts,
          purpose: row.purpose,
          walletIds,
          movements,
          historicalTerms: reservation?.workFunding ? "recorded" : "unknown",
        });
        continue;
      }
      const movements: IAccountReceipt["movements"] = post.movements
        .filter(
          (movement) => !currencies || currencies.has(movement.currencyId),
        )
        .flatMap((movement) => [
          ...(ownedIds.has(movement.fromWalletId)
            ? [
                {
                  walletId: movement.fromWalletId,
                  currencyId: movement.currencyId,
                  amount: "-" + movement.amount,
                },
              ]
            : []),
          ...(ownedIds.has(movement.toWalletId)
            ? [
                {
                  walletId: movement.toWalletId,
                  currencyId: movement.currencyId,
                  amount: movement.amount,
                },
              ]
            : []),
        ]);
      if (post.operationType === "deposit") {
        for (const credit of post.totals) {
          if (
            ownedIds.has(credit.walletId) &&
            (!currencies || currencies.has(credit.currencyId))
          ) {
            movements.push({
              walletId: credit.walletId,
              currencyId: credit.currencyId,
              amount: credit.credited,
            });
          }
        }
      }
      const originalId = refunds.get(row.id) ?? row.id;
      const checkout = checkouts.get(originalId);
      const bank = quotes.get(originalId) ?? checkout?.bank;
      const acceptedFees = checkout?.charges ?? bank?.charges ?? [];
      const fees = post.charges.flatMap((charge) => {
        if (currencies && !currencies.has(charge.currencyId)) {
          return [];
        }
        if (
          !(charge.payerWalletId && ownedIds.has(charge.payerWalletId)) &&
          !(charge.recipientWalletId && ownedIds.has(charge.recipientWalletId))
        )
          return [];
        const fee = this.ecommerce.storesToProducts.bank.chargeForLabel(
          acceptedFees,
          charge.id,
          originals.get(originalId)?.charges ?? [],
        );
        return [
          {
            id: charge.id,
            amount: charge.amount,
            currencyId: charge.currencyId,
            refundable: fee?.refundable ?? null,
            formula: fee?.formula,
            payer: fee?.payer,
            recipientStoreId: fee?.recipientStoreId,
          },
        ];
      });
      if (movements.length)
        receipts.push({
          id: row.id,
          ...parties.get(row.id),
          initiatorId: initiators.get(row.id) ?? undefined,
          kind: post.operationType,
          createdAt: new Date(row.createdAt).toISOString(),
          storeId: bank?.storeId ?? checkout?.servicing?.storeId,
          purpose: post.purpose,
          status: row.state,
          historicalTerms:
            bank || checkout || post.operationType === "deposit"
              ? "recorded"
              : "unknown",
          versionId: bank?.versionId,
          offerId: bank?.offerId,
          rate: bank?.rate,
          monetaryQuantity: bank?.quantity,
          fees,
          totals: post.totals?.filter(
            (t) =>
              ownedIds.has(t.walletId) &&
              (!currencies || currencies.has(t.currencyId)),
          ),
          walletIds: [...new Set(movements.map((m) => m.walletId))],
          movements,
        });
    }
    return { items: receipts, nextCursor: history.nextCursor };
  }
}
