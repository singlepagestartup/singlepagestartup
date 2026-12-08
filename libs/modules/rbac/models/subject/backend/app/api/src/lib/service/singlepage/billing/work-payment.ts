import Decimal from "decimal.js";
import { currencyPrecision } from "@sps/shared-utils";
import type {
  IWorkReceipt as IReceipt,
  IWorkFundingSnapshot,
} from "@sps/rbac/relations/subjects-to-billing-module-transactions/sdk/model";
import type { SubjectServiceDependencies } from "../index";

import type { IAccountOrderMovement } from "@sps/rbac/models/subject/sdk/model";
import { InsufficientWorkBalance, type WorkLedger } from "./work-ledger";
import { criteria, inIds } from "../ecommerce/customer-work/utils";

const Money = Decimal.clone({ precision: 96 });

export interface IWorkWallets {
  payerWalletId: string;
  recipientWalletId: string;
  recipientSubjectId: string;
  revenueAssignmentId: string;
  bankStoreId: string;
}

interface IRequestHold {
  storeId: string;
  taskId: string;
  orderId: string;
  eventId: string;
  customerId: string;
  currencyId: string;
  amount: string;
  markupPercent: string;
}

interface IAcceptedWork {
  storeId: string;
  taskId: string;
  orderIds: string[];
  payer: "store-owner" | "customer";
  payerId: string;
  recipientId: string;
  currencyId: string;
  actualCost?: true;
  requestHoldId?: string;
  approvedWallets?: IWorkWallets;
}

export class WorkPayment {
  constructor(
    private readonly subject: SubjectServiceDependencies<"repository">,
  ) {}

  private async eligibleWallets(
    subjectId: string,
    currencyId: string,
    bankStoreId: string,
    personalOnly = false,
  ) {
    const { billing, ecommerce } = this.subject.modules;
    const owned = (
      await this.subject.module.subjectsToBillingModuleWallets.accessible(
        subjectId,
      )
    ).filter((row) => row.subjectId === subjectId);
    if (!owned.length) return [];
    const ids = owned.map((row) => row.billingModuleWalletId);
    const [wallets, assignments] = await Promise.all([
      billing.wallet.find(inIds("id", ids)),
      ecommerce.storesToBillingModuleWallets.current({ walletIds: ids }),
    ]);
    const supported = new Map(
      wallets
        .filter((wallet) => wallet.allowedCurrencyIds?.includes(currencyId))
        .map((wallet) => [wallet.id, wallet]),
    );
    const serviced = new Set(
      assignments
        .filter(
          (row) => row.role === "servicing" && row.storeId === bankStoreId,
        )
        .map((row) => row.walletId),
    );
    const businessWallets = new Set(
      assignments
        .filter((row) => row.role !== "servicing")
        .map((row) => row.walletId),
    );
    return owned.filter(
      (row) =>
        supported.has(row.billingModuleWalletId) &&
        serviced.has(row.billingModuleWalletId) &&
        (!personalOnly || !businessWallets.has(row.billingModuleWalletId)),
    );
  }

  private async agentWallet(
    agentId: string,
    currencyId: string,
    bankStoreId: string,
  ) {
    const accounts = await this.eligibleWallets(
      agentId,
      currencyId,
      bankStoreId,
      true,
    );
    const designated = accounts.filter((row) => row.workPayout);
    const available = designated.length ? designated : accounts;
    if (available.length !== 1)
      throw new Error(
        "Configuration error. Select one bank-serviced USD account for the assigned agent",
      );
    return { subjectId: agentId, walletId: available[0].billingModuleWalletId };
  }

  private async storeBank(storeId: string) {
    const { billing, ecommerce } = this.subject.modules;
    const [usd] = await billing.currency.find(criteria({ slug: "usd" }));
    if (!usd) return;
    const assignments = ecommerce.storesToBillingModuleWallets;
    const storeWallet =
      (await assignments.settlement(storeId, "work-funding", usd.id)) ??
      (await assignments.settlement(storeId, "revenue", usd.id));
    if (!storeWallet) return;
    const [bank] = await assignments.current({
      walletId: storeWallet.walletId,
      role: "servicing",
    });
    return bank ? { bankStoreId: bank.storeId, currencyId: usd.id } : undefined;
  }

  async agentPayoutOptions(storeId: string, agentId: string) {
    const bank = await this.storeBank(storeId);
    if (!bank) return;
    const accounts = await this.eligibleWallets(
      agentId,
      bank.currencyId,
      bank.bankStoreId,
      true,
    );
    const designated = accounts.filter((row) => row.workPayout);
    const selected =
      designated.length === 1
        ? designated[0]
        : accounts.length === 1
          ? accounts[0]
          : undefined;
    return {
      bankStoreId: bank.bankStoreId,
      selectedWalletId: selected?.billingModuleWalletId,
      wallets: accounts.map((row) => ({
        id: row.billingModuleWalletId,
        title: row.title || row.billingModuleWalletId,
      })),
    };
  }

  async setAgentPayoutWallet(
    storeId: string,
    agentId: string,
    selectedId?: string,
  ) {
    return this.subject.repository.withWalletLocks(
      ["owner:" + agentId],
      async () => {
        const bank = await this.storeBank(storeId);
        if (!bank)
          throw new Error(
            "Configuration error. Assign a bank-serviced USD account to the store",
          );
        const accounts = await this.eligibleWallets(
          agentId,
          bank.currencyId,
          bank.bankStoreId,
          true,
        );
        const { billing, ecommerce } = this.subject.modules;
        let walletId =
          selectedId ??
          (accounts.length === 1
            ? accounts[0].billingModuleWalletId
            : undefined);
        if (!accounts.length && !selectedId) {
          const wallet = await billing.wallet.create({
            data: {
              currencyMode: "single",
              allowedCurrencyIds: [bank.currencyId],
            },
          });
          walletId = wallet.id;
          await this.subject.module.subjectsToBillingModuleWallets.create({
            data: {
              subjectId: agentId,
              billingModuleWalletId: walletId,
              variant: "secondary",
              title: "USD",
              workPayout: true,
            },
          });
          await ecommerce.storesToBillingModuleWallets.assign({
            storeId: bank.bankStoreId,
            role: "servicing",
            walletId,
          });
          return { walletId };
        }
        if (
          !walletId ||
          !accounts.some((row) => row.billingModuleWalletId === walletId)
        )
          throw new Error(
            "Validation error. Select a USD account owned by this agent at the store's bank",
          );
        for (const row of accounts) {
          if (row.workPayout && row.billingModuleWalletId !== walletId)
            await this.subject.module.subjectsToBillingModuleWallets.update({
              id: row.id,
              data: { workPayout: false },
            });
        }
        const chosen = accounts.find(
          (row) => row.billingModuleWalletId === walletId,
        )!;
        if (!chosen.workPayout)
          await this.subject.module.subjectsToBillingModuleWallets.update({
            id: chosen.id,
            data: { workPayout: true },
          });
        return { walletId };
      },
    );
  }

  async customerWallets(
    storeId: string,
    customerId: string,
    currencyId: string,
  ) {
    const { ecommerce, billing } = this.subject.modules;
    const assignments = ecommerce.storesToBillingModuleWallets;
    const ownership = this.subject.module.subjectsToBillingModuleWallets;
    const revenue = await assignments.settlement(
      storeId,
      "revenue",
      currencyId,
    );
    if (!revenue) {
      throw new Error(
        "Configuration error. The store has no revenue wallet for work in this currency",
      );
    }
    const [recipient, [bank], merchantWallet] = await Promise.all([
      ownership.forWallet(revenue.walletId),
      assignments.current({ walletId: revenue.walletId, role: "servicing" }),
      billing.wallet.findById({ id: revenue.walletId }),
    ]);
    if (
      !recipient ||
      !bank ||
      !merchantWallet?.allowedCurrencyIds?.includes(currencyId)
    ) {
      throw new Error(
        "Configuration error. The store revenue wallet must belong to a bank customer",
      );
    }
    const eligible = await this.eligibleWallets(
      customerId,
      currencyId,
      bank.storeId,
      true,
    );
    const candidates = eligible.filter(
      (row) => row.billingModuleWalletId !== revenue.walletId,
    );
    const primary = candidates.find((row) => row.variant === "default");
    return {
      primaryWalletId: primary?.billingModuleWalletId,
      wallets: candidates.map((row) => ({
        id: row.billingModuleWalletId,
        title: row.title || row.billingModuleWalletId,
      })),
      recipientWalletId: revenue.walletId,
      recipientSubjectId: recipient.subjectId,
      revenueAssignmentId: revenue.id,
      bankStoreId: bank.storeId,
    };
  }

  async approveWallets(
    storeId: string,
    customerId: string,
    currencyId: string,
    selectedId?: string,
  ) {
    const { wallets, primaryWalletId, ...recipient } =
      await this.customerWallets(storeId, customerId, currencyId);
    const payerWalletId =
      selectedId ??
      primaryWalletId ??
      (wallets.length === 1 ? wallets[0].id : undefined);
    if (
      !payerWalletId ||
      !wallets.some((wallet) => wallet.id === payerWalletId)
    ) {
      throw new InsufficientWorkBalance("wallet-unavailable");
    }
    return { payerWalletId, ...recipient };
  }

  private async validateCustomerWallets(
    input: { storeId: string; payerId: string; currencyId: string },
    accepted: NonNullable<IAcceptedWork["approvedWallets"]>,
  ) {
    const { billing, ecommerce } = this.subject.modules;
    const ownership = this.subject.module.subjectsToBillingModuleWallets;
    const assignments = ecommerce.storesToBillingModuleWallets;
    const ids = [accepted.payerWalletId, accepted.recipientWalletId];
    const [payer, recipient, revenueRecord, currency, wallets, servicing] =
      await Promise.all([
        ownership.forWallet(accepted.payerWalletId),
        ownership.forWallet(accepted.recipientWalletId),
        assignments.findById({ id: accepted.revenueAssignmentId }),
        billing.currency.findById({ id: input.currencyId }),
        billing.wallet.find(inIds("id", ids)),
        assignments.current({
          walletIds: ids,
          role: "servicing",
          storeId: accepted.bankStoreId,
        }),
      ]);
    const [revenue] = await assignments.withCurrencies(
      revenueRecord ? [revenueRecord] : [],
    );
    if (
      payer?.subjectId !== input.payerId ||
      recipient?.subjectId !== accepted.recipientSubjectId ||
      revenue?.walletId !== accepted.recipientWalletId ||
      revenue.variant !== "revenue" ||
      revenue.storeId !== input.storeId ||
      revenue.currencyId !== input.currencyId ||
      currency?.slug !== "usd" ||
      wallets.length !== 2 ||
      servicing.length !== 2 ||
      wallets.some(
        (wallet) => !wallet.allowedCurrencyIds?.includes(input.currencyId),
      )
    ) {
      throw new Error(
        "Conflict error. Approved USD work accounts are unavailable",
      );
    }
    return currencyPrecision(currency);
  }

  async holdRequest(ledger: WorkLedger, input: IRequestHold) {
    const prior = await ledger.customerRequest(input.storeId, input.eventId);
    if (prior) {
      if (
        prior.taskId !== input.taskId ||
        prior.workFunding?.orderId !== input.orderId ||
        prior.senderId !== input.customerId ||
        prior.currencyId !== input.currencyId
      ) {
        throw new Error("Conflict error. Customer work hold is unavailable");
      }
      if (prior.state === "held") {
        return prior;
      }
      throw new Error(
        "Conflict error. Customer work request has already finished",
      );
    }
    const { orderId, taskId, storeId, customerId, currencyId } = input;
    const selectedId =
      await this.subject.modules.ecommerce.order.work.selectedWorkPayer({
        orderId,
        taskId,
        storeId,
        customerId,
      });
    const accepted = await this.approveWallets(
      storeId,
      customerId,
      currencyId,
      selectedId,
    );
    const precision = await this.validateCustomerWallets(
      { ...input, payerId: input.customerId },
      accepted,
    );
    return ledger.reserveCustomerRequest({
      storeId: input.storeId,
      taskId: input.taskId,
      eventId: input.eventId,
      senderId: input.customerId,
      recipientId: accepted.recipientSubjectId,
      actorId: input.customerId,
      currencyId: input.currencyId,
      amount: input.amount,
      workFunding: {
        payer: "customer",
        payerWalletId: accepted.payerWalletId,
        recipientWalletId: accepted.recipientWalletId,
        precision,
        assignmentId: accepted.revenueAssignmentId,
        orderId: input.orderId,
        requestMarkupPercent: input.markupPercent,
      },
    });
  }

  private async customerPayment(
    input: IAcceptedWork,
    accepted: NonNullable<IAcceptedWork["approvedWallets"]>,
  ) {
    const precision = await this.validateCustomerWallets(input, accepted);
    const provider = await this.agentWallet(
      input.recipientId,
      input.currencyId,
      accepted.bankStoreId,
    );
    if (
      provider.walletId === accepted.payerWalletId ||
      provider.walletId === accepted.recipientWalletId
    )
      throw new Error(
        "Configuration error. The assigned agent needs a distinct receiving USD account",
      );
    const workFunding: IWorkFundingSnapshot = {
      provider,
      payer: "customer",
      payerWalletId: accepted.payerWalletId,
      recipientWalletId: accepted.recipientWalletId,
      precision,
      assignmentId: accepted.revenueAssignmentId,
      ...(input.orderIds.length === 1 && { orderId: input.orderIds[0] }),
    };
    return {
      payerId: input.payerId,
      recipientId: accepted.recipientSubjectId,
      workFunding,
    };
  }

  private async storePayment(input: IAcceptedWork) {
    const { billing, ecommerce } = this.subject.modules;
    const assignments = ecommerce.storesToBillingModuleWallets;
    const owners = this.subject.module.subjectsToBillingModuleWallets;
    const fundingScope = {
      storeId: input.storeId,
      role: "work-funding" as const,
      currencyId: input.currencyId,
    };
    return assignments.withAssignmentLocks([fundingScope], async () => {
      const [current, currency, orders] = await Promise.all([
        assignments.settlement(
          fundingScope.storeId,
          fundingScope.role,
          fundingScope.currencyId,
        ),
        billing.currency.findById({ id: input.currencyId }),
        Promise.all(
          input.orderIds.map((orderId) =>
            ecommerce.order.work.findByOrder(orderId),
          ),
        ),
      ]);
      if (currency?.slug !== "usd")
        throw new Error("Configuration error. Store work requires USD funding");
      const sources = orders.map((order) => {
        if (order && order.storeId !== input.storeId) {
          throw new Error(
            "Conflict error. Work order belongs to a different store",
          );
        }
        return (
          order?.workFundingWallets?.find(
            (funding) => funding.currencyId === input.currencyId,
          )?.walletId ?? current?.walletId
        );
      });
      const walletId = sources.length ? sources[0] : current?.walletId;
      if (!walletId || sources.some((id) => id !== walletId)) {
        throw new Error(
          "Configuration error. Assign a USD work-funding account to the paying store",
        );
      }
      const [payer, wallet, [bank]] = await Promise.all([
        owners.forWallet(walletId),
        billing.wallet.findById({ id: walletId }),
        assignments.current({ walletId, role: "servicing" }),
      ]);
      if (!payer || !bank || !wallet?.allowedCurrencyIds?.includes(currency.id))
        throw new Error(
          "Configuration error. Configure a bank-serviced work-funding USD account for the store",
        );
      const agent = await this.agentWallet(
        input.recipientId,
        currency.id,
        bank.storeId,
      );
      if (walletId === agent.walletId)
        throw new Error(
          "Configuration error. The assigned agent needs a distinct receiving USD account",
        );
      const accepted = orders[0]?.workFundingWallets?.find(
        (row) => row.currencyId === currency.id,
      );
      const workFunding: IWorkFundingSnapshot = {
        payer: "store-owner",
        ...(input.actualCost && { actualCost: true }),
        ...(input.requestHoldId && { requestHoldId: input.requestHoldId }),
        payerWalletId: walletId,
        recipientWalletId: agent.walletId,
        precision: currencyPrecision(currency),
        assignmentId: accepted?.assignmentId ?? current?.id,
        ...(input.orderIds.length === 1 && { orderId: input.orderIds[0] }),
      };
      return {
        payerId: payer.subjectId,
        recipientId: agent.subjectId,
        workFunding,
      };
    });
  }

  async select(input: IAcceptedWork) {
    if (input.payer === "store-owner") {
      return this.storePayment(input);
    }
    if (!input.approvedWallets) {
      throw new Error(
        "Payment required. Approve a bank-serviced USD account before starting work",
      );
    }
    return this.customerPayment(input, input.approvedWallets);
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
    const operations =
      await this.subject.module.subjectsToBillingModuleTransactions.forTasks(
        storeId,
        taskIds,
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
    const allocations =
      await ecommerce.ordersToBillingModuleTransactions.findAllocations({
        receiptIds: [...principalByMovement.keys()],
        variants: ["work-expense"],
      });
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

  async allocate(receipt: IReceipt, requestOrderId?: string) {
    const allocations =
      this.subject.modules.ecommerce.ordersToBillingModuleTransactions;
    if (requestOrderId) {
      await allocations.allocate({
        orderId: requestOrderId,
        transactionId: receipt.id,
        purpose: "purchase",
        currencyId: receipt.currencyId,
        amount: receipt.amount,
      });
      return;
    }

    const source = receipt.workFunding;
    const amount = receipt.settlement?.workAmount;
    if (!source?.orderId || !amount || new Money(amount).lte(0)) return;
    if (source.payer === "customer") {
      if (
        !source.provider ||
        !(
          receipt.providerWork?.providerMode === "server" ||
          receipt.providerWork?.providerSettlement === "external"
        )
      )
        return;
      const receipts = this.subject.module.subjectsToBillingModuleTransactions;
      const transfers = [
        {
          leg: "work",
          amount,
          receiptPurpose: "customer-work-payment",
          purpose: "purchase" as const,
        },
        {
          leg: "provider",
          amount: receipt.settlement?.providerAmount,
          receiptPurpose: "agent-work-payout",
          purpose: "work-expense" as const,
        },
      ];
      for (const transfer of transfers) {
        if (!transfer.amount || new Money(transfer.amount).lte(0)) continue;
        const movement = await receipts.byKey(
          receipt.storeId,
          `settlement:${receipt.id}:${transfer.leg}`,
        );
        if (
          !movement ||
          movement.reservationId !== receipt.id ||
          movement.purpose !== transfer.receiptPurpose ||
          movement.kind !== "transfer" ||
          movement.state !== "posted"
        ) {
          throw new Error(
            "Conflict error. The order's settled agent payment is missing its posted transfer",
          );
        }
        await this.subject.modules.ecommerce.ordersToBillingModuleTransactions.allocate(
          {
            orderId: source.orderId,
            transactionId: movement.id,
            purpose: transfer.purpose,
            currencyId: receipt.currencyId,
            amount: movement.amount,
          },
        );
      }
      return;
    }
    const payout = source.actualCost
      ? await this.subject.module.subjectsToBillingModuleTransactions.byKey(
          receipt.storeId,
          `settlement:${receipt.id}:work`,
        )
      : receipt;
    if (
      !payout ||
      (source.actualCost &&
        (payout.reservationId !== receipt.id ||
          payout.purpose !== "agent-work-payout" ||
          payout.state !== "posted"))
    ) {
      throw new Error("Conflict error. The order's agent payout is missing");
    }
    await allocations.allocate({
      transactionId: payout.id,
      orderId: source.orderId,
      amount,
      currencyId: receipt.currencyId,
      purpose: "work-expense",
    });
  }
}
