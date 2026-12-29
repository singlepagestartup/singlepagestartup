import type {
  TFundedExecution,
  Service as Executions,
} from "@sps/rbac/models/execution/backend/app/api/src/lib/service/singlepage";
import type { Service as SettlementLinks } from "@sps/billing/relations/transactions-to-transactions/backend/app/api/src/lib/service";
import type { Service as FundingOrders } from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/app/api/src/lib/service";
import type { Service as FundingAssignments } from "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-transactions/backend/app/api/src/lib/service";
import type { Service as ExecutionTransactions } from "@sps/rbac/relations/executions-to-billing-module-transactions/backend/app/api/src/lib/service";
import { isDeepStrictEqual } from "node:util";
import Decimal from "decimal.js";
import { z } from "zod";
import type { Service as Transactions } from "@sps/billing/models/transaction/backend/app/api/src/lib/service";
import type { Service as Subjects } from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/app/api/src/lib/service";

import type { Service as Balances } from "@sps/billing/relations/wallets-to-currencies/backend/app/api/src/lib/service";
import type { Service as Parties } from "@sps/billing/relations/transactions-to-wallets/backend/app/api/src/lib/service";
import type {
  IWorkReceipt as IReceipt,
  IWorkFundingSnapshot,
} from "@sps/rbac/relations/subjects-to-billing-module-transactions/sdk/model";

const Money = Decimal.clone({ precision: 56 });
const amount = z.string().regex(/^(0|[1-9]\d{0,25})(\.\d{1,18})?$/);
const key = z.string().trim().min(1).max(180);
const requestKey = (eventId: string) => `customer-work-request:${eventId}`;
const operation = z
  .object({
    storeId: z.uuid(),
    taskId: z.uuid(),
    senderId: z.uuid().nullable(),
    recipientId: z.uuid().nullable(),
    currencyId: z.uuid(),
    actorId: z.uuid(),
    operationKey: key.refine((value) => !value.startsWith("settlement:")),
    purpose: key,
    amount,
  })
  .strict();
interface IOperation extends Omit<z.infer<typeof operation>, "taskId"> {
  taskId: string | null;
}
interface IReservation extends IOperation {
  executionId?: string;
  workFunding?: IWorkFundingSnapshot;
  eventId?: string;
  stageId?: string;
  runBudget?: string;
  taskBudget?: string;
  budget?: string;
}
interface ISettlement {
  storeId: string;
  reservationKey: string;
  recipientId: string | null;
  providerSubjectId?: string;
  workAmount: string;
  providerAmount?: string;
}

type WorkMovement = "work" | "provider" | "advance" | "refund";

interface IWalletOwnership {
  defaultWallet(subjectId: string): Promise<string | undefined>;
  ensureDefaultWallet(subjectId: string): Promise<string>;
}

export class InsufficientWorkBalance extends Error {
  constructor(
    readonly reason: "wallet-balance" | "wallet-unavailable" = "wallet-balance",
  ) {
    super(
      reason === "wallet-unavailable"
        ? "Payment required. Select an eligible USD account at the merchant's bank"
        : "Payment required. Insufficient available wallet balance",
    );
  }
}

export class InsufficientStoreWorkBalance extends Error {
  constructor() {
    super(
      "Payment required. Insufficient available wallet balance for store work",
    );
  }
}

export class WorkLedger {
  constructor(
    private readonly transactions: Transactions,
    private readonly subjects: Subjects,
    private readonly executionTransactions: ExecutionTransactions,
    private readonly executions: () => Promise<Executions>,
    private readonly balances: Balances,
    private readonly transactionWallets: Parties,
    private readonly settlements: SettlementLinks,
    private readonly fundingOrders: FundingOrders,
    private readonly fundingAssignments: FundingAssignments,
    private readonly owners: IWalletOwnership,
    private readonly withLocks: <T>(
      keys: string[],
      run: () => Promise<T>,
    ) => Promise<T>,
    private readonly allocateWorkExpense?: (
      receipt: IReceipt,
      orderId?: string,
    ) => Promise<void>,
  ) {}

  private async parties(input: IOperation, funding?: IWorkFundingSnapshot) {
    if (funding) {
      return {
        senderWalletId: funding.payerWalletId,
        recipientWalletId: funding.recipientWalletId,
        currencyId: input.currencyId,
      };
    }
    if (!input.senderId || !input.recipientId) {
      throw new Error(
        "Permission error. Store work requires accepted wallet assignments",
      );
    }
    const owners = this.owners;
    // Take first-use ownership locks in a stable order across currencies.
    const ids = [input.senderId, input.recipientId].sort();
    const first = await owners.ensureDefaultWallet(ids[0]);
    const second = await owners.ensureDefaultWallet(ids[1]);
    return {
      senderWalletId: ids[0] === input.senderId ? first : second,
      recipientWalletId: ids[0] === input.recipientId ? first : second,
      currencyId: input.currencyId,
    };
  }

  private async savedWallets(reservation: IReceipt) {
    const parties = await this.transactionWallets.participants(reservation.id);
    if (!parties) {
      throw new Error("Data integrity error. Reservation wallets are missing");
    }
    return parties;
  }

  private async reservedParties(
    input: IOperation,
    reservation: IReceipt,
    movement: WorkMovement,
  ) {
    const saved = await this.savedWallets(reservation);
    const parties = {
      senderWalletId: saved.senderWalletId,
      recipientWalletId: saved.recipientWalletId,
      currencyId: input.currencyId,
    };
    if (movement === "work") {
      return parties;
    }
    if (movement === "refund") {
      if (!saved.advanceRecipientWalletId) {
        throw new Error("Data integrity error. The advance wallet is missing");
      }
      return {
        ...parties,
        senderWalletId: saved.advanceRecipientWalletId,
        recipientWalletId: saved.senderWalletId,
      };
    }
    if (movement === "provider") {
      parties.senderWalletId = saved.recipientWalletId;
    }
    const provider = reservation.workFunding?.provider;
    if (
      reservation.advanceRecipientId === input.recipientId &&
      saved.advanceRecipientWalletId
    ) {
      parties.recipientWalletId = saved.advanceRecipientWalletId;
    } else if (provider?.subjectId === input.recipientId) {
      parties.recipientWalletId = provider.walletId;
    } else if (
      input.recipientId &&
      input.recipientId !== reservation.recipientId
    ) {
      parties.recipientWalletId = await this.owners.ensureDefaultWallet(
        input.recipientId,
      );
    }
    return parties;
  }

  private walletKey(subjectId: string, currencyId: string) {
    return `balance:${subjectId}:${currencyId}`;
  }

  private positive(input: IOperation, funding?: IWorkFundingSnapshot) {
    const sameWallet = funding
      ? funding.payerWalletId === funding.recipientWalletId
      : input.senderId === input.recipientId;
    if (new Money(input.amount).lte(0) || sameWallet) {
      throw new Error(
        "Validation error. A positive transfer between different wallets is required",
      );
    }
  }

  private previous<T extends IReceipt>(
    row: T,
    input: IOperation,
    kind: IReceipt["kind"],
    budget?: string,
  ) {
    if (
      row.kind !== kind ||
      row.senderId !== input.senderId ||
      row.recipientId !== input.recipientId ||
      row.currencyId !== input.currencyId ||
      row.actorId !== input.actorId ||
      row.purpose !== input.purpose ||
      row.taskId !== input.taskId ||
      !new Money(row.amount).eq(input.amount) ||
      (budget !== undefined &&
        (!row.budget || !new Money(row.budget).eq(budget)))
    ) {
      throw new Error(
        "Conflict error. The wallet operation key already identifies different terms",
      );
    }
    return row;
  }

  private async fundCheck(
    input: IOperation,
    budget?: string,
    eventId?: string,
    runBudget?: string,
    stageId?: string,
    taskBudget?: string,
    workFunding?: IWorkFundingSnapshot,
  ) {
    const walletId =
      workFunding?.payerWalletId ??
      (input.senderId && (await this.owners.defaultWallet(input.senderId)));
    if (!walletId) {
      throw new InsufficientWorkBalance();
    }
    const parties = await this.parties(input, workFunding);
    const walletIds = [walletId, parties.recipientWalletId];
    if (workFunding?.provider) {
      if (workFunding.provider.walletId === parties.recipientWalletId) {
        throw new Error(
          "Validation error. Merchant and agent payments require different wallets",
        );
      }
      walletIds.push(workFunding.provider.walletId);
    }
    await this.balances.checkWorkCurrency(
      walletIds,
      input.currencyId,
      [
        input.amount,
        ...[budget, runBudget, taskBudget].filter(
          (v): v is string => v !== undefined,
        ),
      ],
      workFunding?.precision,
    );
    const total = await this.balances.total(walletId, input.currencyId);
    const { held } = await this.transactions.obligations(
      walletId,
      input.currencyId,
    );
    const obligations =
      input.taskId &&
      (budget !== undefined ||
        runBudget !== undefined ||
        taskBudget !== undefined)
        ? await this.subjects.budgetCommitted(
            input.storeId,
            input.taskId,
            input.currencyId,
            eventId,
            stageId,
          )
        : undefined;
    if (new Money(total).minus(held).lt(input.amount)) {
      if (workFunding?.actualCost) {
        throw new InsufficientStoreWorkBalance();
      }
      throw new InsufficientWorkBalance();
    }
    if (
      stageId &&
      budget !== undefined &&
      obligations &&
      new Money(obligations.stageCommitted).plus(input.amount).gt(budget)
    ) {
      throw new Error("Payment required. Stage spending limit reached");
    }
    const taskLimit = stageId ? taskBudget : budget;
    if (
      taskLimit !== undefined &&
      obligations &&
      new Money(obligations.committed).plus(input.amount).gt(taskLimit)
    ) {
      throw new Error("Payment required. Task spending limit reached");
    }
    if (
      runBudget &&
      obligations &&
      new Money(obligations.runCommitted).plus(input.amount).gt(runBudget)
    ) {
      throw new Error("Payment required. Run spending limit reached");
    }
  }

  private async post(
    input: IOperation,
    reservation?: IReceipt,
    movement: WorkMovement = "work",
  ) {
    let parties;
    if (reservation) {
      parties = await this.reservedParties(input, reservation, movement);
    } else {
      parties = await this.parties(input);
    }
    if (parties.senderWalletId === parties.recipientWalletId) {
      throw new Error(
        "Validation error. A transfer requires two different wallets",
      );
    }
    const walletIds = new Set([
      parties.senderWalletId,
      parties.recipientWalletId,
    ]);
    const funding = reservation?.workFunding;
    if (funding) {
      walletIds.add(funding.payerWalletId);
      walletIds.add(funding.recipientWalletId);
      if (funding.provider) {
        walletIds.add(funding.provider.walletId);
      }
    }
    await this.balances.checkWorkCurrency([...walletIds], input.currencyId, [
      input.amount,
    ]);
    await this.balances.applyDelta(
      parties.senderWalletId,
      input.currencyId,
      new Money(input.amount).negated().toFixed(),
    );
    await this.balances.applyDelta(
      parties.recipientWalletId,
      input.currencyId,
      input.amount,
    );
    return this.createReceipt(input, parties, {
      reservationId: reservation?.id,
    });
  }

  private async createReceipt(
    input: IOperation,
    parties: {
      senderWalletId: string;
      recipientWalletId: string;
      currencyId: string;
    },
    terms: Pick<
      IReservation,
      | "budget"
      | "runBudget"
      | "eventId"
      | "stageId"
      | "workFunding"
      | "executionId"
    > & { reserved?: boolean; reservationId?: string },
  ) {
    let fundingPrecision = terms.workFunding?.precision;
    if (terms.reserved && fundingPrecision === undefined) {
      fundingPrecision = Math.max(
        12,
        new Money(terms.budget ?? 0).dp(),
        new Money(terms.runBudget ?? 0).dp(),
      );
    }
    const receipt = await this.transactions.createFinancialRecord({
      precision: fundingPrecision,
      data: {
        kind: terms.reserved ? "reserve" : "transfer",
        state: terms.reserved ? "held" : "posted",
        currencyId: input.currencyId,
        amount: input.amount,
        purpose: input.purpose,
      },
    });
    await this.transactionWallets.attachParticipants(receipt.id, {
      ...parties,
      providerWalletId: terms.workFunding?.provider?.walletId,
    });
    if (terms.reservationId) {
      await this.settlements.create({
        data: {
          variant: "settlement",
          sourceTransactionId: receipt.id,
          targetTransactionId: terms.reservationId,
        },
      });
    }
    if (terms.workFunding?.orderId) {
      await this.fundingOrders.create({
        data: {
          transactionId: receipt.id,
          orderId: terms.workFunding.orderId,
          variant: "work-funding",
        },
      });
    }
    if (terms.workFunding?.assignmentId) {
      await this.fundingAssignments.create({
        data: {
          billingModuleTransactionId: receipt.id,
          storesToBillingModuleWalletsId: terms.workFunding.assignmentId,
          variant: "work-funding",
        },
      });
    }
    if (terms.workFunding?.requestHoldId) {
      await this.settlements.create({
        data: {
          variant: "request-hold",
          sourceTransactionId: receipt.id,
          targetTransactionId: terms.workFunding.requestHoldId,
        },
      });
    }
    if (terms.executionId) {
      await this.executionTransactions.create({
        data: {
          executionId: terms.executionId,
          billingModuleTransactionId: receipt.id,
          variant: "reservation",
        },
      });
    }
    await this.subjects.record({
      storeId: input.storeId,
      data: {
        transactionId: receipt.id,
        operationKey: input.operationKey,
        subjectId: input.actorId,
        providerSubjectId: terms.workFunding?.provider?.subjectId,
        senderId: input.senderId,
        recipientId: input.recipientId,
        workFunding: terms.workFunding
          ? {
              payer: terms.workFunding.payer,
              actualCost: terms.workFunding.actualCost,
            }
          : undefined,
      },
    });
    const saved = await this.receipt(input.storeId, input.operationKey);
    if (terms.executionId && saved.taskId !== input.taskId) {
      throw new Error(
        "Conflict error. The work receipt origin does not match the funded task",
      );
    }
    return saved;
  }

  private async receipt(storeId: string, key: string) {
    const receipt = await this.subjects.byKey(storeId, key);
    if (!receipt) {
      throw new Error("Not found. Work transaction");
    }
    return receipt;
  }

  private keys(input: IOperation) {
    return [
      ...[input.senderId, input.recipientId].flatMap((id) =>
        id ? ["owner:" + id, this.walletKey(id, input.currencyId)] : [],
      ),
      `key:${input.storeId}:${input.operationKey}`,
    ];
  }

  async transfer(data: z.infer<typeof operation>) {
    const input = operation.parse(data);
    this.positive(input);
    return this.withLocks(this.keys(input), async () => {
      const prior = await this.subjects.byKey(
        input.storeId,
        input.operationKey,
      );
      if (prior) {
        return this.previous(prior, input, "transfer");
      }
      await this.fundCheck(input);
      return this.post(input);
    });
  }

  async reserve(data: IReservation & { executionId: string; eventId: string }) {
    if (!data.executionId || data.purpose === "customer-work-hold") {
      throw new Error(
        "Validation error. A provider reservation requires its execution",
      );
    }
    const executions = await this.executions();
    return executions.withReservationExecution(
      data.executionId,
      (execution, checkNewReservation) =>
        this.reserveFunds(data, { execution, checkNewReservation }),
      data.storeId,
    );
  }

  private async reserveFunds(
    data: IReservation,
    origin?: {
      execution: TFundedExecution;
      checkNewReservation: () => Promise<void>;
    },
  ) {
    const {
      executionId,
      budget,
      taskBudget,
      runBudget,
      eventId,
      stageId,
      workFunding,
      ...input
    } = operation
      .extend({
        taskId: z.uuid().nullable(),
        executionId: z.uuid().optional(),
        workFunding: z
          .object({
            payer: z.enum(["customer", "store-owner"]),
            actualCost: z.literal(true).optional(),
            payerWalletId: z.uuid(),
            recipientWalletId: z.uuid(),
            provider: z
              .object({ subjectId: z.uuid(), walletId: z.uuid() })
              .strict()
              .optional(),
            precision: z.number().int().min(0).max(18),
            assignmentId: z.uuid().optional(),
            orderId: z.uuid().optional(),
            requestHoldId: z.uuid().optional(),
          })
          .strict()
          .optional(),
        budget: amount.optional(),
        taskBudget: amount.optional(),
        runBudget: amount.optional(),
        eventId: z.uuid().optional(),
        stageId: key.optional(),
      })
      .parse(data);
    if (runBudget !== undefined && eventId === undefined) {
      throw new Error(
        "Validation error. A run limit and event ID are required together",
      );
    }
    if (
      workFunding?.actualCost &&
      (workFunding.payer !== "store-owner" ||
        workFunding.provider ||
        budget !== undefined ||
        taskBudget !== undefined ||
        runBudget !== undefined)
    ) {
      throw new Error(
        "Validation error. Actual-cost settlement requires uncapped store-funded work",
      );
    }
    if (
      input.taskId === null &&
      (!workFunding?.actualCost ||
        !workFunding.assignmentId ||
        workFunding.orderId ||
        stageId ||
        workFunding.requestHoldId ||
        input.purpose !== "agent-work")
    ) {
      throw new Error(
        "Permission error. Direct work requires actual-cost store funding",
      );
    }
    const holdId = workFunding?.requestHoldId;
    const isRequestHold = input.purpose === "customer-work-hold";
    if (!isRequestHold && (!executionId || !eventId)) {
      throw new Error(
        "Validation error. An execution reservation requires its originating work event",
      );
    }
    if (
      (holdId &&
        (!workFunding?.actualCost || !workFunding.orderId || !eventId)) ||
      (isRequestHold &&
        (!eventId ||
          input.operationKey !== requestKey(eventId) ||
          workFunding?.payer !== "customer" ||
          !workFunding?.orderId ||
          workFunding.provider ||
          holdId))
    ) {
      throw new Error("Validation error. Invalid customer work hold terms");
    }
    if (workFunding?.assignmentId) {
      if (workFunding.payer === "store-owner") {
        input.senderId = null;
      } else {
        input.recipientId = null;
      }
    }
    if ((!input.senderId || !input.recipientId) && !workFunding?.assignmentId) {
      throw new Error(
        "Permission error. Store work requires an accepted assignment",
      );
    }
    this.positive(input, workFunding);
    return this.withLocks(
      [
        ...this.keys(input),
        ...(executionId ? [`execution:${executionId}`] : []),
        ...(holdId ? [`request-hold:${holdId}`] : []),
        ...(input.taskId
          ? [`task-budget:${input.storeId}:${input.taskId}:${input.currencyId}`]
          : []),
      ],
      async () => {
        const prior = await this.subjects.byKey(
          input.storeId,
          input.operationKey,
        );
        if (executionId) {
          const execution = origin?.execution;
          if (
            !origin ||
            !execution ||
            (!prior &&
              !["dispatching", "reserved"].includes(execution.state)) ||
            execution.storeId !== input.storeId ||
            execution.taskId !== input.taskId ||
            execution.eventId !== eventId ||
            execution.requesterId !== input.actorId ||
            execution.currencyId !== input.currencyId ||
            !new Money(execution.maximum).eq(input.amount) ||
            (!prior &&
              (execution.executorId !== input.recipientId ||
                (workFunding?.provider &&
                  execution.executorId !== workFunding.provider.subjectId)))
          ) {
            throw new Error(
              "Conflict error. The reservation differs from its execution",
            );
          }
          if (!prior) {
            await origin.checkNewReservation();
          }
          const linked = await this.reservationLink(executionId);
          if (
            (linked ?? null) !== (prior?.id ?? null) ||
            (prior && prior.executionId !== executionId)
          ) {
            throw new Error(
              "Conflict error. The reservation belongs to a different execution",
            );
          }
        }
        if (prior) {
          if (
            !isDeepStrictEqual(
              prior.workFunding ?? null,
              workFunding ? JSON.parse(JSON.stringify(workFunding)) : null,
            ) ||
            (executionId && prior.eventId !== eventId) ||
            Boolean(prior.budget) !== Boolean(budget) ||
            Boolean(prior.runBudget) !== Boolean(runBudget) ||
            (prior.runBudget &&
              runBudget &&
              !new Money(prior.runBudget).eq(runBudget))
          ) {
            throw new Error("Conflict error. Run reservation terms changed");
          }
          return this.previous(prior, input, "reserve", budget);
        }
        if (holdId) {
          const hold = await this.reservationById(input.storeId, holdId);
          if (
            hold.state !== "held" ||
            hold.taskId !== input.taskId ||
            hold.currencyId !== input.currencyId ||
            hold.purpose !== "customer-work-hold" ||
            hold.workFunding?.orderId !== workFunding?.orderId
          ) {
            throw new Error(
              "Conflict error. Customer work hold is unavailable",
            );
          }
        }
        await this.fundCheck(
          input,
          budget,
          eventId,
          runBudget,
          stageId,
          taskBudget,
          workFunding,
        );
        const parties = await this.parties(input, workFunding);
        return this.createReceipt(input, parties, {
          executionId,
          reserved: true,
          budget,
          runBudget,
          eventId,
          stageId,
          workFunding,
        });
      },
    );
  }

  customerRequest(storeId: string, eventId: string) {
    return this.subjects.byKey(storeId, requestKey(eventId));
  }

  reserveCustomerRequest(
    data: Omit<
      IReservation,
      "operationKey" | "purpose" | "eventId" | "executionId"
    > & {
      eventId: string;
    },
  ) {
    return this.reserveFunds({
      ...data,
      executionId: undefined,
      purpose: "customer-work-hold",
      operationKey: requestKey(data.eventId),
    });
  }

  async finishCustomerRequest(storeId: string, eventId: string) {
    const hold = await this.customerRequest(storeId, eventId);
    if (!hold) {
      return true;
    }
    const payment: IOperation = {
      storeId,
      taskId: hold.taskId!,
      currencyId: hold.currencyId,
      senderId: hold.senderId,
      recipientId: hold.recipientId,
      actorId: hold.actorId,
      amount: "0",
      operationKey: `settlement:${hold.id}:customer-request`,
      purpose: "customer-work-payment",
    };
    return this.withLocks(
      [...this.keys(payment), `request-hold:${hold.id}`],
      async () => {
        const current = await this.reservationById(storeId, hold.id);
        const terms = current.workFunding;
        if (
          current.operationKey !== requestKey(eventId) ||
          !current.taskId ||
          current.purpose !== "customer-work-hold" ||
          !terms?.orderId
        ) {
          throw new Error(
            "Conflict error. Customer work hold terms are missing",
          );
        }
        if (current.state !== "held") {
          return true;
        }
        const work = await this.subjects.requestWork(
          storeId,
          current.taskId,
          current.id,
        );
        if (work.some(({ state }) => state === "held")) {
          return false;
        }
        let total = new Money(0);
        for (const row of work) {
          const charge = await this.subjects.byKey(
            storeId,
            `settlement:${row.id}:customer`,
          );
          if (charge) {
            total = total.plus(charge.amount);
          }
        }
        await this.transactions.updateReservation({
          id: current.id,
          data: {
            state: total.isZero() ? "released" : "settled",
            ...(!total.isZero() && { workAmount: total.toFixed() }),
          },
        });
        return true;
      },
    );
  }

  async recordCustomerCharge(input: {
    storeId: string;
    taskId: string;
    executionId: string;
    customerId: string;
    currencyId: string;
    orderId?: string;
    holdId?: string;
    providerReservationId?: string;
    amount: string;
  }) {
    const executions = await this.executions();
    const execution = await executions.findExecution(input.executionId);
    if (
      !execution ||
      execution.storeId !== input.storeId ||
      execution.taskId !== input.taskId ||
      execution.currencyId !== input.currencyId
    ) {
      throw new Error(
        "Conflict error. The customer payment requires its execution",
      );
    }
    const linked = await this.reservationLink(execution.id);
    if (linked !== input.providerReservationId) {
      throw new Error(
        "Conflict error. The provider reservation belongs to a different execution",
      );
    }
    if (linked) {
      const reservation = await this.reservationForExecution(
        input.storeId,
        execution.id,
      );
      if (
        reservation.workFunding?.requestHoldId !== input.holdId ||
        (reservation.workFunding?.orderId &&
          reservation.workFunding.orderId !== input.orderId)
      ) {
        throw new Error(
          "Conflict error. The execution's customer hold or order changed",
        );
      }
    } else if (input.holdId) {
      throw new Error(
        "Conflict error. An execution reservation is required to charge a customer hold",
      );
    }
    const amount = new Money(input.amount);
    if (amount.isZero()) {
      const charge = await this.transactions.createFinancialRecord({
        data: {
          kind: "charge",
          state: "posted",
          currencyId: input.currencyId,
          amount: "0",
          purpose: "customer-work-payment",
        },
      });
      return charge.id;
    }
    const reference = input.providerReservationId ?? input.executionId;
    const operationKey = `settlement:${reference}:customer`;
    const { holdId, orderId } = input;
    if (!holdId || !orderId) {
      throw new Error(
        "Conflict error. The customer payment has no reservation",
      );
    }
    const hold = await this.reservationById(input.storeId, holdId);
    const payment: IOperation = {
      storeId: input.storeId,
      taskId: input.taskId,
      actorId: hold.actorId,
      senderId: input.customerId,
      recipientId: hold.recipientId,
      currencyId: input.currencyId,
      amount: amount.toFixed(),
      operationKey,
      purpose: "customer-work-payment",
    };
    return this.withLocks(
      [...this.keys(payment), `request-hold:${hold.id}`],
      async () => {
        const current = await this.reservationById(input.storeId, hold.id);
        const previous = await this.subjects.byKey(input.storeId, operationKey);
        if (previous) {
          return this.previous(previous, payment, "transfer").id;
        }
        if (
          current.state !== "held" ||
          current.senderId !== input.customerId ||
          current.taskId !== input.taskId ||
          current.currencyId !== input.currencyId ||
          current.workFunding?.orderId !== orderId
        ) {
          throw new Error(
            "Conflict error. The customer work reservation is unavailable",
          );
        }
        const charge = await this.post(payment, current);
        const consumed = Money.min(
          new Money(current.advanceAmount).plus(amount),
          current.amount,
        );
        await this.transactions.updateReservation({
          id: current.id,
          data: {
            advanceAmount: consumed.toFixed(),
          },
        });
        await this.allocateWorkExpense?.(charge, orderId);
        return charge.id;
      },
    );
  }

  pendingReconciliations(limit: number, storeId?: string) {
    return this.subjects.pendingReconciliations(limit, storeId);
  }

  async reservationById(storeId: string, reservationId: string) {
    const rows = await this.subjects.byTransactionIds(storeId, [reservationId]);
    const [reservation] = rows;
    if (rows.length !== 1 || !reservation || reservation.kind !== "reserve") {
      throw new Error("Not found. Work reservation");
    }
    return reservation;
  }

  private async reservationLink(executionId: string) {
    const links = await this.executionTransactions.find({
      params: {
        filters: {
          and: [
            { column: "executionId", method: "eq", value: executionId },
            { column: "variant", method: "eq", value: "reservation" },
          ],
        },
        limit: 2,
      },
    });
    if (links.length > 1) {
      throw new Error(
        "Conflict error. The execution has multiple reservations",
      );
    }
    return links[0]?.billingModuleTransactionId;
  }

  async reservationForExecution(storeId: string, executionId: string) {
    const id = await this.reservationLink(executionId);
    if (!id) {
      throw new Error("Not found. Provider execution reservation");
    }
    const receipt = await this.reservationById(storeId, id);
    if (
      receipt.executionId !== executionId ||
      receipt.purpose === "customer-work-hold"
    ) {
      throw new Error(
        "Conflict error. The reservation belongs to a different execution",
      );
    }
    return receipt;
  }

  async changeProviderWork(
    storeId: string,
    executionId: string,
    update: (
      previous: IReceipt["providerWork"],
    ) => NonNullable<IReceipt["providerWork"]>,
  ) {
    const reservation = await this.reservationForExecution(
      storeId,
      executionId,
    );
    return this.withLocks(
      [`key:${storeId}:${reservation.operationKey}`],
      async () => {
        await this.subjects.updateProviderWork(
          storeId,
          executionId,
          reservation.id,
          update,
        );
        return this.reservationForExecution(storeId, executionId);
      },
    );
  }

  async advanceForExecution(data: IOperation, executionId: string) {
    const reservation = await this.reservationForExecution(
      data.storeId,
      executionId,
    );
    const reservationKey = reservation.operationKey;
    const expectedId = reservation.id;
    const input = operation.parse(data);
    if (
      reservation.workFunding?.payer === "store-owner" &&
      reservation.workFunding.assignmentId
    ) {
      // Provider commands carry the acting Subject. The reservation already
      // identifies which Store wallet funds the advance.
      input.senderId = null;
    }
    this.positive(input);
    return this.withLocks(
      [...this.keys(input), `key:${input.storeId}:${reservationKey}`],
      async () => {
        const row = await this.reservation(
          input.storeId,
          reservationKey,
          expectedId,
        );
        if (
          row.providerWork?.executorId !== input.recipientId ||
          !row.providerWork.connectionId ||
          row.providerWork.providerSettlement === "external"
        ) {
          throw new Error(
            "Conflict error. The advance must pay the execution's provider",
          );
        }
        const previous = await this.subjects.byKey(
          input.storeId,
          input.operationKey,
        );
        if (previous) {
          if (previous.reservationId !== row.id) {
            throw new Error("Conflict error. Different advance reservation");
          }
          return this.previous(previous, input, "transfer");
        }
        const advanced = new Money(row.advanceAmount).plus(input.amount);
        if (
          row.purpose === "customer-work-hold" ||
          row.workFunding?.requestHoldId !== undefined ||
          (row.workFunding?.provider &&
            row.workFunding.provider.subjectId !== input.recipientId) ||
          row.state !== "held" ||
          row.senderId !== input.senderId ||
          row.currencyId !== input.currencyId ||
          row.taskId !== input.taskId ||
          (row.advanceRecipientId &&
            row.advanceRecipientId !== input.recipientId) ||
          advanced.gt(row.amount)
        ) {
          throw new Error(
            "Conflict error. Advance differs from the funded reservation",
          );
        }
        const receipt = await this.post(input, row, "advance");
        if (!row.advanceRecipientId) {
          const advanceWallets = await this.savedWallets(receipt);
          await this.transactionWallets.create({
            data: {
              transactionId: row.id,
              walletId: advanceWallets.recipientWalletId,
              variant: "advance-recipient",
            },
          });
        }
        await this.transactions.updateReservation({
          id: row.id,
          data: {
            advanceAmount: advanced.toFixed(),
          },
        });
        return receipt;
      },
    );
  }

  private refund(row: IReceipt, amount: Decimal): IOperation {
    if (!row.advanceRecipientId) {
      throw new Error("Conflict error. Advance recipient missing");
    }
    return {
      storeId: row.storeId,
      taskId: row.taskId,
      currencyId: row.currencyId,
      senderId: row.advanceRecipientId,
      recipientId: row.senderId,
      actorId: row.actorId,
      amount: amount.toFixed(),
      operationKey: `settlement:${row.id}:refund`,
      purpose: "unused-provider-advance",
    };
  }

  async releaseByReservationId(storeId: string, reservationId: string) {
    const reservation = await this.reservationById(storeId, reservationId);
    return this.release(storeId, reservation.operationKey, reservationId);
  }

  async release(storeId: string, reservationKey: string, expectedId?: string) {
    const first = await this.reservation(storeId, reservationKey, expectedId);
    const wallets = [
      this.walletKey(first.senderId ?? first.senderWalletId, first.currencyId),
    ];
    const executor = first.providerWork?.executorId ?? first.advanceRecipientId;
    if (executor) {
      wallets.push(this.walletKey(executor, first.currencyId));
    }
    return this.withLocks(
      [...wallets, `key:${storeId}:${reservationKey}`],
      async () => {
        const row = await this.reservation(storeId, reservationKey, first.id);
        if (row.purpose === "customer-work-hold") {
          throw new Error(
            "Conflict error. Finish the original request to release its hold",
          );
        }
        if (row.state === "settled") {
          throw new Error(
            "Conflict error. The reservation has already settled",
          );
        }
        if (row.state === "released") {
          return row;
        }
        if (
          row.workFunding?.actualCost &&
          row.providerWork?.usd &&
          new Money(row.providerWork.usd).gt(0)
        ) {
          throw new Error(
            "Conflict error. Recorded provider usage must be settled",
          );
        }
        if (row.advanceRecipientId && new Money(row.advanceAmount).gt(0)) {
          await this.post(
            this.refund(row, new Money(row.advanceAmount)),
            row,
            "refund",
          );
        }
        await this.transactions.updateReservation({
          id: row.id,
          data: { state: "released" },
        });
        return this.receipt(storeId, reservationKey);
      },
    );
  }

  private async reservation(
    storeId: string,
    operationKey: string,
    expectedId?: string,
  ) {
    const row = await this.subjects.byKey(storeId, operationKey);
    if (
      !row ||
      row.kind !== "reserve" ||
      (!row.executionId && row.purpose !== "customer-work-hold") ||
      (expectedId && row.id !== expectedId)
    ) {
      throw new Error("Not found. Work reservation");
    }
    return row;
  }

  // Only a verified provider result may settle; an unknown outcome retains the hold.
  async settleByReservationId(
    data: Omit<ISettlement, "reservationKey" | "recipientId"> & {
      reservationId: string;
      recipientId?: string;
    },
  ) {
    const { reservationId, ...terms } = data;
    const reservation = await this.reservationById(
      terms.storeId,
      reservationId,
    );
    const recipientId = terms.recipientId ?? reservation.recipientId;

    return this.settle(
      {
        ...terms,
        recipientId,
        reservationKey: reservation.operationKey,
      },
      reservationId,
    );
  }

  async settle(data: ISettlement, expectedId?: string) {
    const input = z
      .object({
        storeId: z.uuid(),
        reservationKey: key,
        recipientId: z.uuid().nullable(),
        providerSubjectId: z.uuid().optional(),
        workAmount: amount,
        providerAmount: amount.optional(),
      })
      .strict()
      .parse(data);
    const row = await this.reservation(
      input.storeId,
      input.reservationKey,
      expectedId,
    );
    const work = new Money(input.workAmount);
    const compute = new Money(input.providerAmount ?? "0");
    const server = row.providerWork?.providerMode === "server";
    const funding = row.workFunding;
    if (row.purpose === "customer-work-hold") {
      throw new Error(
        "Conflict error. Finish the original request to settle its hold",
      );
    }
    const agent = funding?.provider;
    const needsProviderTransfer =
      Boolean(agent) ||
      (!server && row.providerWork?.providerSettlement !== "external");
    const hasProviderTransfer =
      input.providerSubjectId !== undefined &&
      input.providerAmount !== undefined;
    if (server && funding?.provider) {
      const usd = row.providerWork?.usd;
      if (
        usd === undefined ||
        !compute.eq(
          Money.min(work, usd).toDecimalPlaces(
            funding.precision,
            Decimal.ROUND_HALF_UP,
          ),
        )
      ) {
        throw new Error(
          "Validation error. Settlement differs from funded work",
        );
      }
    }
    if (
      needsProviderTransfer !== hasProviderTransfer ||
      (input.providerSubjectId === undefined) !==
        (input.providerAmount === undefined) ||
      (agent && agent.subjectId !== input.providerSubjectId) ||
      (hasProviderTransfer &&
        (agent?.subjectId ?? row.providerWork?.executorId) !==
          input.providerSubjectId) ||
      row.recipientId !== input.recipientId ||
      (!funding?.actualCost && work.gt(row.amount)) ||
      compute.gt(work) ||
      (!agent &&
        input.providerSubjectId !== undefined &&
        (input.providerSubjectId === input.recipientId ||
          input.providerSubjectId === row.senderId))
    ) {
      throw new Error("Validation error. Settlement differs from funded work");
    }
    const customerAgentJob =
      funding?.payer === "customer" &&
      agent &&
      (server || row.providerWork?.providerSettlement === "external");
    const workKey = `settlement:${row.id}:work`;
    const providerKey = `settlement:${row.id}:provider`;
    const workPayment: IOperation = {
      storeId: row.storeId,
      taskId: row.taskId,
      currencyId: row.currencyId,
      actorId: row.actorId,
      senderId: row.senderId,
      recipientId: row.recipientId,
      amount: work.toFixed(),
      operationKey: workKey,
      purpose: customerAgentJob
        ? "customer-work-payment"
        : funding?.actualCost
          ? "agent-work-payout"
          : row.purpose,
    };
    let providerPayment: IOperation | undefined;
    if (input.providerSubjectId) {
      providerPayment = {
        ...workPayment,
        senderId: row.recipientId,
        recipientId: input.providerSubjectId,
        amount: compute.toFixed(),
        operationKey: providerKey,
        purpose: customerAgentJob ? "agent-work-payout" : "provider-work",
      };
    }
    const keys = [
      ...this.keys(workPayment),
      ...(providerPayment ? this.keys(providerPayment) : []),
      `key:${row.storeId}:${row.operationKey}`,
    ];
    return this.withLocks(keys, async () => {
      const current = await this.reservation(
        row.storeId,
        row.operationKey,
        row.id,
      );
      if (current.state === "released") {
        throw new Error("Conflict error. Released reservation");
      }
      if (
        current.advanceRecipientId &&
        current.advanceRecipientId !== input.providerSubjectId
      ) {
        throw new Error("Conflict error. Wrong advance recipient");
      }
      if (current.workFunding?.actualCost) {
        const measured = current.providerWork?.usd;
        if (
          !measured ||
          !work.eq(
            new Money(measured).toDecimalPlaces(
              current.workFunding.precision,
              Decimal.ROUND_HALF_UP,
            ),
          )
        ) {
          throw new Error(
            "Validation error. The payout must match the recorded provider cost",
          );
        }
      }
      const advance = new Money(current.advanceAmount);
      const used = Money.min(advance, compute);
      const payments: { movement: WorkMovement; terms: IOperation }[] = [
        {
          movement: "work",
          terms: { ...workPayment, amount: work.minus(used).toFixed() },
        },
      ];
      if (providerPayment) {
        payments.push({
          movement: "provider",
          terms: { ...providerPayment, amount: compute.minus(used).toFixed() },
        });
      }
      if (advance.gt(used)) {
        payments.push({
          movement: "refund",
          terms: this.refund(current, advance.minus(used)),
        });
      }
      if (current.state === "settled") {
        if (
          !current.settlement ||
          current.settlement.providerSubjectId !== input.providerSubjectId ||
          !work.eq(current.settlement.workAmount) ||
          !compute.eq(current.settlement.providerAmount ?? "0")
        ) {
          throw new Error("Conflict error. Settlement terms changed");
        }
        const receipts: IReceipt[] = [];
        for (const { terms: payment } of payments) {
          const previous = await this.subjects.byKey(
            row.storeId,
            payment.operationKey,
          );
          if (previous) {
            receipts.push(this.previous(previous, payment, "transfer"));
          } else if (!new Money(payment.amount).isZero()) {
            throw new Error("Conflict error. Settlement amount changed");
          }
        }
        await this.allocateWorkExpense?.(current);
        return receipts;
      }
      if (current.workFunding?.actualCost && work.gt(current.amount)) {
        const { payerWalletId, recipientWalletId, precision } =
          current.workFunding;
        await this.balances.checkWorkCurrency(
          [payerWalletId, recipientWalletId],
          current.currencyId,
          [work.toFixed()],
          precision,
        );
        const total = await this.balances.total(
          payerWalletId,
          current.currencyId,
        );
        const { held } = await this.transactions.obligations(
          payerWalletId,
          current.currencyId,
        );
        const extra = work.minus(current.amount);
        if (new Money(total).minus(held).lt(extra)) {
          throw new Error(
            "Payment required. Insufficient available wallet balance to settle actual work",
          );
        }
      }
      const receipts: IReceipt[] = [];
      for (const { terms: payment, movement } of payments) {
        if (new Money(payment.amount).gt(0)) {
          receipts.push(await this.post(payment, current, movement));
        }
      }
      if (input.providerSubjectId) {
        await this.subjects.create({
          data: {
            variant: "settlement-provider",
            transactionId: row.id,
            subjectId: input.providerSubjectId,
          },
        });
      }
      await this.transactions.updateReservation({
        id: row.id,
        data: {
          state: "settled",
          workAmount: work.toFixed(),
          providerAmount: providerPayment ? compute.toFixed() : undefined,
        },
      });
      const settled = await this.receipt(row.storeId, row.operationKey);
      await this.allocateWorkExpense?.(settled);
      return receipts;
    });
  }
}
