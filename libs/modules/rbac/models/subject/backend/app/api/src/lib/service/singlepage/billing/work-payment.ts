import Decimal from "decimal.js";
import { currencyPrecision } from "@sps/shared-utils";
import type {
  IModel as IReceipt,
  IWorkFundingSnapshot,
} from "@sps/billing/models/transaction/sdk/model";
import type { SubjectServiceDependencies } from "../index";

import type { IAccountOrderMovement } from "@sps/rbac/models/subject/sdk/model";
import { criteria, inIds } from "../ecommerce/customer-work/utils";

const Money = Decimal.clone({ precision: 96 });

interface IAcceptedWork {
  storeId: string;
  taskId: string;
  orderIds: string[];
  payer: "store-owner" | "customer";
  payerId: string;
  recipientId: string;
  providerSubjectId?: string;
  currencyId: string;
}

interface IWorkWallet {
  walletId: string;
  ownerId: string;
  assignmentId: string;
}

export class WorkPayment {
  constructor(private readonly subject: SubjectServiceDependencies) {}

  async select(input: IAcceptedWork) {
    const { ecommerce, billing } = this.subject.modules;
    const assignments = ecommerce.storesToBillingModuleWallets;
    const orderIds = [...new Set(input.orderIds)];
    const orderId = orderIds.length === 1 ? orderIds[0] : undefined;
    const scope = {
      storeId: input.storeId,
      role: "work-funding" as const,
      currencyId: input.currencyId,
    };
    return assignments.withAssignmentLocks([scope], async () => {
      let assigned: IWorkWallet | undefined;
      if (input.payer === "store-owner") {
        const acceptedOrders = await Promise.all(
          orderIds.map((id) => ecommerce.order.work.findByOrder(id)),
        );
        let current: IWorkWallet | undefined;
        if (!orderIds.length || acceptedOrders.some((work) => !work)) {
          const assignment = await assignments.settlement(
            input.storeId,
            "work-funding",
            input.currencyId,
          );
          if (assignment) {
            current = {
              walletId: assignment.walletId,
              ownerId: assignment.ownerId,
              assignmentId: assignment.id,
            };
          }
        }
        const sources = acceptedOrders.map((work) => {
          if (!work) {
            return current;
          }
          if (work.storeId !== input.storeId) {
            throw new Error(
              "Conflict error. Work order belongs to a different store",
            );
          }
          // Orders accepted before explicit funding keep their original default payer.
          return work.workFundingWallets?.find(
            (item) => item.currencyId === input.currencyId,
          );
        });
        assigned = sources.length ? sources[0] : current;
        if (
          sources.some(
            (source) =>
              source?.walletId !== assigned?.walletId ||
              source?.ownerId !== assigned?.ownerId ||
              source?.assignmentId !== assigned?.assignmentId,
          )
        ) {
          throw new Error(
            "Conflict error. Work orders have different funding wallets",
          );
        }
      }
      const ownership = this.subject.module.subjectsToBillingModuleWallets;
      if (
        assigned &&
        (await ownership.forWallet(assigned.walletId))?.subjectId !==
          assigned.ownerId
      ) {
        throw new Error(
          "Conflict error. Work funding wallet ownership changed",
        );
      }
      const payerId = assigned?.ownerId ?? input.payerId;
      const defaults = new Map<string, string>();
      const required = assigned
        ? [input.recipientId]
        : [payerId, input.recipientId];
      if (input.providerSubjectId) {
        if ([payerId, input.recipientId].includes(input.providerSubjectId)) {
          throw new Error(
            "Conflict error. Provider funds require a distinct recipient",
          );
        }
        required.push(input.providerSubjectId);
      }
      for (const id of [...new Set(required)].sort()) {
        defaults.set(id, await ownership.ensureDefaultWallet(id));
      }
      const payerWalletId = assigned?.walletId ?? defaults.get(payerId)!;
      const recipientWalletId = defaults.get(input.recipientId)!;
      const provider = input.providerSubjectId
        ? {
            subjectId: input.providerSubjectId,
            walletId: defaults.get(input.providerSubjectId)!,
          }
        : undefined;
      const walletIds = [payerWalletId, recipientWalletId];
      if (provider) {
        walletIds.push(provider.walletId);
      }
      const [currency, wallets] = await Promise.all([
        billing.currency.findById({ id: input.currencyId }),
        billing.wallet.find({
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "inArray",
                  value: walletIds,
                },
              ],
            },
          },
        }),
      ]);
      if (!currency) {
        throw new Error("Not found. Work currency");
      }
      if (
        assigned &&
        !wallets
          .find((wallet) => wallet.id === payerWalletId)
          ?.allowedCurrencyIds?.includes(currency.id)
      ) {
        throw new Error(
          "Conflict error. Work funding wallet does not support this currency",
        );
      }
      if (
        wallets.some(
          (wallet) =>
            wallet.currencyMode &&
            !wallet.allowedCurrencyIds?.includes(currency.id),
        )
      ) {
        throw new Error(
          "Conflict error. Work wallet does not support this currency",
        );
      }
      const precision = wallets.some((wallet) => wallet.currencyMode !== null)
        ? currencyPrecision(currency)
        : 12;
      const workFunding: IWorkFundingSnapshot = {
        payer: input.payer,
        payerWalletId,
        recipientWalletId,
        precision,
        ...(provider && { provider }),
        ...(assigned && { assignmentId: assigned.assignmentId }),
        ...(orderId && { orderId }),
      };
      return { payerId, workFunding };
    });
  }

  async legacyExpenses(
    storeId: string,
    orderId: string,
  ): Promise<IAccountOrderMovement[]> {
    const { crm, ecommerce, billing } = this.subject.modules;
    const [links, work] = await Promise.all([
      crm.tasksToEcommerceModuleOrders.find(criteria({ orderId })),
      ecommerce.order.work.findByOrder(orderId),
    ]);
    const taskIds = links.map((link) => link.taskId);
    if (work?.storeId === storeId) {
      taskIds.push(work.taskId);
    }
    if (!taskIds.length) {
      return [];
    }
    const operations = await billing.transaction.find(
      inIds("taskId", taskIds, { storeId, purpose: "agent-work" }),
    );
    const groups = new Map<string, { receipt: IReceipt; amount: string }>();
    for (const row of operations) {
      if (
        row.kind === "reserve" &&
        row.state === "settled" &&
        row.settlement &&
        (!row.workFunding ||
          (row.workFunding.payer === "store-owner" && !row.workFunding.orderId))
      ) {
        groups.set(row.id, { receipt: row, amount: row.settlement.workAmount });
      } else if (
        row.kind === "transfer" &&
        row.state === "posted" &&
        !row.reservationId
      ) {
        groups.set(row.id, { receipt: row, amount: row.amount });
      }
    }
    if (!groups.size) {
      return [];
    }
    const principalByMovement = new Map<string, string>(
      [...groups.keys()].map((id) => [id, id]),
    );
    for (const row of operations) {
      if (row.reservationId && groups.has(row.reservationId)) {
        principalByMovement.set(row.id, row.reservationId);
      }
    }
    const allocations = await ecommerce.ordersToBillingModuleTransactions.find(
      inIds("transactionId", principalByMovement.keys(), {
        purpose: "work-expense",
      }),
    );
    const allocated = new Map<string, Decimal>();
    for (const row of allocations) {
      const group = principalByMovement.get(row.transactionId)!;
      allocated.set(
        group,
        (allocated.get(group) ?? new Money(0)).plus(row.amount),
      );
    }
    const allOrders = await crm.tasksToEcommerceModuleOrders.find(
      inIds("taskId", taskIds),
    );
    const shared = new Set(
      allOrders
        .filter((link) => link.orderId !== orderId)
        .map((link) => link.taskId),
    );
    const result: IAccountOrderMovement[] = [];
    for (const { receipt, amount } of groups.values()) {
      const remainder = new Money(amount).minus(allocated.get(receipt.id) ?? 0);
      if (remainder.gt(0)) {
        result.push({
          id: receipt.id,
          receiptId: receipt.id,
          source: "wallet",
          purpose: "work-expense",
          amount: remainder.toFixed(),
          currencyId: receipt.currencyId,
          allocationStatus: shared.has(receipt.taskId!)
            ? "unallocated"
            : "legacy",
        });
      }
    }
    return result;
  }

  async allocate(receipt: IReceipt) {
    const source = receipt.workFunding;
    const amount = receipt.settlement?.workAmount;
    if (
      source?.payer !== "store-owner" ||
      !source.orderId ||
      !amount ||
      new Money(amount).lte(0)
    ) {
      return;
    }
    await this.subject.modules.ecommerce.ordersToBillingModuleTransactions.allocate(
      {
        transactionId: receipt.id,
        orderId: source.orderId,
        allocationKey: "accepted-work",
        amount,
        currencyId: receipt.currencyId,
        purpose: "work-expense",
      },
    );
  }
}
