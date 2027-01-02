import { RegistrationWallet } from "../../../startup/billing/accounts/registration";
import { PersonalWallet } from "../../../startup/billing/accounts/access/personal-wallet";
import Decimal from "decimal.js";
import { currencyPrecision } from "@sps/shared-utils";
import type {
  IWorkReceipt as IReceipt,
  IWorkFundingSnapshot,
} from "@sps/rbac/relations/subjects-to-billing-module-transactions/sdk/model";
import type { SubjectServiceDependencies } from "../../index";

import type { IAccountOrderMovement } from "@sps/rbac/models/subject/sdk/model";
import { InsufficientWorkBalance, type WorkLedger } from "../work-ledger";
import { criteria, inIds } from "../../ecommerce/customer-work/utils";

const Money = Decimal.clone({ precision: 96 });

interface IRequestHold {
  storeId: string;
  taskId: string;
  orderId: string;
  eventId: string;
  customerId: string;
  currencyId: string;
  amount: string;
}

interface IStoreWork {
  storeId: string;
  orderIds: string[];
  recipientId: string;
  currencyId: string;
  actualCost?: true;
  requestHoldId?: string;
}

export class WorkConfigurationError extends Error {
  constructor(
    readonly causeType: "store" | "payout" | "choice",
    detail: string,
  ) {
    super("Configuration error. " + detail);
  }
}

export class WorkPayment {
  constructor(
    private readonly subject: SubjectServiceDependencies<
      | "repository"
      | "findById"
      | "billingModuleWalletCreate"
      | "billingModuleWalletIdServicingStart"
      | "storeEmployees"
    >,
  ) {}

  private async eligibleWallets(
    subjectId: string,
    bankStoreId: string,
    debitCurrencyId?: string,
  ) {
    const { billing, ecommerce } = this.subject.modules;
    const owned = await new PersonalWallet(this.subject).read(subjectId);
    if (!owned.length) return [];
    const ids = owned.map((row) => row.billingModuleWalletId);
    const [currencies, assignments] = await Promise.all([
      debitCurrencyId
        ? billing.walletsToCurrencies.currencyIdsByWallet(ids)
        : undefined,
      ecommerce.storesToBillingModuleWallets.current({ walletIds: ids }),
    ]);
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
        (!debitCurrencyId ||
          currencies
            ?.get(row.billingModuleWalletId)
            ?.includes(debitCurrencyId)) &&
        serviced.has(row.billingModuleWalletId) &&
        !businessWallets.has(row.billingModuleWalletId),
    );
  }

  async registerEmployee(storeId: string, agentId: string) {
    return this.subject.repository.withWalletLocks(
      ["owner:" + agentId],
      async () => {
        const owners = this.subject.module.subjectsToBillingModuleWallets;
        if ((await owners.accessible(agentId)).length) return;
        const bank = await this.storeBank(storeId);
        await new RegistrationWallet(this.subject).openPayout(
          agentId,
          bank?.bankStoreId,
        );
      },
    );
  }

  // The store may choose its funding bank after hiring. Only an untouched
  // primary payout can follow that choice. Closed or moved accounts stay put.
  private async pendingPayout(storeId: string, agentId: string) {
    const owned = await new PersonalWallet(this.subject).read(agentId);
    const pending = owned.find(
      (row) => row.workPayout && row.variant === "default",
    );
    if (!pending) return;
    if (!(await this.subject.storeEmployees.employee(storeId, agentId))) return;
    const assignments =
      this.subject.modules.ecommerce.storesToBillingModuleWallets;
    const filter = criteria({ walletId: pending.billingModuleWalletId });
    if (
      (await assignments.find(filter)).length ||
      (
        await assignments.find({
          params: { ...filter.params, deleted: "only" },
        })
      ).length
    )
      return;
    return pending;
  }

  private async startPendingPayout(
    storeId: string,
    agentId: string,
    bankStoreId: string,
    selectedId?: string,
  ) {
    const members = this.subject.module.subjectsToEcommerceModuleStores;
    await members.lockMemberships(agentId, [storeId]);
    const pending = await this.pendingPayout(storeId, agentId);
    if (
      !pending ||
      (selectedId && selectedId !== pending.billingModuleWalletId)
    )
      return;
    const walletId = pending.billingModuleWalletId;
    const assignments =
      this.subject.modules.ecommerce.storesToBillingModuleWallets;
    const scope = { walletId, role: "servicing" as const };
    return assignments.withAssignmentLocks([scope], async () => {
      if ((await assignments.find(criteria({ walletId }))).length)
        throw new Error("Conflict error. Employee account servicing changed");
      await assignments.assign({ storeId: bankStoreId, ...scope });
      return walletId;
    });
  }

  private async agentWallet(
    storeId: string,
    agentId: string,
    bankStoreId: string,
  ) {
    return this.subject.repository.withWalletLocks(
      ["owner:" + agentId],
      async () => {
        const accounts = await this.eligibleWallets(agentId, bankStoreId);
        const designated = accounts.filter((row) => row.workPayout);
        const available = designated.length ? designated : accounts;
        const walletId =
          available.length === 1
            ? available[0].billingModuleWalletId
            : !available.length
              ? await this.startPendingPayout(storeId, agentId, bankStoreId)
              : undefined;
        if (!walletId)
          throw new WorkConfigurationError(
            available.length ? "choice" : "payout",
            "Select one account for the assigned agent at the store’s bank",
          );
        return { subjectId: agentId, walletId };
      },
    );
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
    return bank ? { bankStoreId: bank.storeId } : undefined;
  }

  async agentPayoutOptions(storeId: string, agentId: string) {
    const bank = await this.storeBank(storeId);
    const accounts = bank
      ? await this.eligibleWallets(agentId, bank.bankStoreId)
      : [];
    if (!accounts.length) {
      const pending = await this.pendingPayout(storeId, agentId);
      if (pending) accounts.push(pending);
      else if (!bank) return;
    }
    const designated = accounts.filter((row) => row.workPayout);
    const selected =
      designated.length === 1
        ? designated[0]
        : accounts.length === 1
          ? accounts[0]
          : undefined;
    return {
      bankStoreId: bank?.bankStoreId,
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
    selectedId: string | undefined,
    authorize: () => Promise<void>,
  ) {
    return this.subject.repository.withWalletLocks(
      ["owner:" + agentId],
      async () => {
        await authorize();
        const bank = await this.storeBank(storeId);
        if (!bank)
          throw new Error(
            "Configuration error. Assign a bank-serviced USD account to the store",
          );
        const accounts = await this.eligibleWallets(agentId, bank.bankStoreId);
        const walletId =
          selectedId ??
          (accounts.length === 1
            ? accounts[0].billingModuleWalletId
            : undefined);
        if (!accounts.length) {
          const pending = await this.startPendingPayout(
            storeId,
            agentId,
            bank.bankStoreId,
            selectedId,
          );
          if (pending) return { walletId: pending };
          if (!selectedId)
            return {
              walletId: await new RegistrationWallet(this.subject).openPayout(
                agentId,
                bank.bankStoreId,
              ),
            };
        }
        if (
          !walletId ||
          !accounts.some((row) => row.billingModuleWalletId === walletId)
        )
          throw new Error(
            "Validation error. Select an account owned by this agent at the store's bank",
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

  private async customerWallets(
    storeId: string,
    customerId: string,
    currencyId: string,
  ) {
    const { ecommerce, billing } = this.subject.modules;
    const assignments = ecommerce.storesToBillingModuleWallets;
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
    const [[bank], recipient, currency] = await Promise.all([
      assignments.current({ walletId: revenue.walletId, role: "servicing" }),
      billing.wallet.findById({ id: revenue.walletId }),
      billing.currency.findById({ id: currencyId }),
    ]);
    if (currency?.slug !== "usd" || !bank || !recipient) {
      throw new Error(
        "Configuration error. The store revenue wallet must belong to a bank customer",
      );
    }
    const eligible = await this.eligibleWallets(
      customerId,
      bank.storeId,
      currencyId,
    );
    const candidates = eligible.filter(
      (row) => row.billingModuleWalletId !== revenue.walletId,
    );
    const primary = candidates.find((row) => row.variant === "default");
    const payer =
      primary ?? (candidates.length === 1 ? candidates[0] : undefined);
    if (!payer) throw new InsufficientWorkBalance("wallet-unavailable");
    return {
      payerWalletId: payer.billingModuleWalletId,
      recipientWalletId: revenue.walletId,
      revenueAssignmentId: revenue.id,
      precision: currencyPrecision(currency),
    };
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
    const accepted = await this.customerWallets(
      input.storeId,
      input.customerId,
      input.currencyId,
    );
    return ledger.reserveCustomerRequest({
      storeId: input.storeId,
      taskId: input.taskId,
      eventId: input.eventId,
      senderId: input.customerId,
      recipientId: null,
      actorId: input.customerId,
      currencyId: input.currencyId,
      amount: input.amount,
      workFunding: {
        payer: "customer",
        payerWalletId: accepted.payerWalletId,
        recipientWalletId: accepted.recipientWalletId,
        precision: accepted.precision,
        assignmentId: accepted.revenueAssignmentId,
        orderId: input.orderId,
      },
    });
  }

  async employeeChatReserveUsd(
    storeId: string,
    currencyId: string,
    precision: number,
  ) {
    const fallback = process.env.EMPLOYEE_CHAT_RESERVE_USD?.trim() || "1";
    return this.subject.modules.ecommerce.storesToProducts.storeWorkReserveUsd(
      storeId,
      currencyId,
      precision,
      fallback,
    );
  }

  async storePayment(input: IStoreWork) {
    const { billing, ecommerce } = this.subject.modules;
    const assignments = ecommerce.storesToBillingModuleWallets;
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
        throw new WorkConfigurationError(
          "store",
          "Assign a USD work-funding account to the paying store",
        );
      }
      const accepted = orders[0]?.workFundingWallets?.find(
        (row) => row.currencyId === currency.id,
      );
      const assignmentId = accepted?.assignmentId ?? current?.id;
      if (!assignmentId) {
        throw new Error("Conflict error. Store work has no funding assignment");
      }
      const [supported, [bank]] = await Promise.all([
        billing.walletsToCurrencies.hasCurrency(walletId, currency.id),
        assignments.current({ walletId, role: "servicing" }),
      ]);
      if (!bank || !supported)
        throw new WorkConfigurationError(
          "store",
          "Configure a bank-serviced work-funding USD account for the store",
        );
      const agent = await this.agentWallet(
        input.storeId,
        input.recipientId,
        bank.storeId,
      );
      if (walletId === agent.walletId)
        throw new WorkConfigurationError(
          "payout",
          "The assigned agent needs a separate receiving account",
        );
      const workFunding: IWorkFundingSnapshot = {
        payer: "store-owner",
        ...(input.actualCost && { actualCost: true }),
        ...(input.requestHoldId && { requestHoldId: input.requestHoldId }),
        payerWalletId: walletId,
        recipientWalletId: agent.walletId,
        precision: currencyPrecision(currency),
        assignmentId,
        ...(input.orderIds.length === 1 && { orderId: input.orderIds[0] }),
      };
      return {
        payerId: null,
        recipientId: agent.subjectId,
        workFunding,
      };
    });
  }

  async legacyExpenses(
    storeId: string,
    orderId: string,
  ): Promise<IAccountOrderMovement[]> {
    const { ecommerce, billing } = this.subject.modules;
    const [links, work] = await Promise.all([
      ecommerce.ordersToCrmModuleTasks.find(criteria({ orderId })),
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
    const allOrders = await ecommerce.ordersToCrmModuleTasks.find(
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
