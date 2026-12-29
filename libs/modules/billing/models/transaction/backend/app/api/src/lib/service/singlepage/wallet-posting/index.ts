import Decimal from "decimal.js";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { currencyPrecision } from "@sps/shared-utils";
import type { Service as Transactions } from "../index";
import type { Service as Balances } from "@sps/billing/relations/wallets-to-currencies/backend/app/api/src/lib/service";
import type { Service as TransactionLinks } from "@sps/billing/relations/transactions-to-transactions/backend/app/api/src/lib/service";
import type { Service as Parties } from "@sps/billing/relations/transactions-to-wallets/backend/app/api/src/lib/service";
import type {
  IAccountingTransfer,
  IWalletPosting,
  IWalletPostingReceipt,
} from "@sps/billing/models/transaction/sdk/model";

const Money = Decimal.clone({ precision: 96 });
const amount = z
  .string()
  .max(128)
  .regex(/^(0|[1-9]\d{0,25})(\.\d+)?$/)
  .transform((value) => new Money(value).toFixed());
const id = z.uuid();
const label = z.string().trim().min(1).max(180);
const accounting = z.strictObject({
  senderWalletId: id.toLowerCase(),
  recipientWalletId: id.toLowerCase(),
  currencyId: id.toLowerCase(),
  amount,
  operationKey: label,
  purpose: label,
  fee: z
    .strictObject({ recipientWalletId: id.toLowerCase(), amount })
    .optional(),
});
const posting = z
  .object({
    operationType: z.enum([
      "exchange",
      "transfer",
      "refund",
      "checkout",
      "payout",
    ]),
    operationKey: label,
    purpose: label,
    senderWalletId: id,
    recipientWalletId: id,
    currencyId: id,
    amount,
    movements: z
      .array(
        z
          .object({
            fromWalletId: id,
            toWalletId: id,
            currencyId: id,
            amount,
            chargeId: label.optional(),
          })
          .strict(),
      )
      .min(1)
      .max(256),
    charges: z
      .array(
        z
          .object({
            id: label,
            amount,
            currencyId: id,
            payerWalletId: id.optional(),
            recipientWalletId: id.optional(),
            providerConfirmation: z.string().min(1).optional(),
          })
          .strict(),
      )
      .max(254),
  })
  .strict();

export class WalletPosting {
  constructor(
    private readonly records: Transactions,
    private readonly balances: Balances,
    private readonly parties: Parties,
    private readonly links: TransactionLinks,
  ) {}

  async availableBalance(walletId: string, currencyId: string) {
    const total = await this.balances.total(walletId, currencyId);
    const { held } = await this.records.obligations(walletId, currencyId);
    return {
      total,
      held: new Money(held).toFixed(),
      available: new Money(total).minus(held).toFixed(),
    };
  }

  private verifyWalletMovements(input: IWalletPosting) {
    const principal = input.movements.filter((movement) => !movement.chargeId);
    const first = principal[0];
    if (
      !first ||
      first.fromWalletId !== input.senderWalletId ||
      first.toWalletId !== input.recipientWalletId ||
      first.currencyId !== input.currencyId ||
      first.amount !== input.amount ||
      input.senderWalletId === input.recipientWalletId
    ) {
      throw new Error(
        "Validation error. Principal movement differs from the accepted operation",
      );
    }
    const counter = principal[1];
    if (input.operationType === "exchange") {
      if (
        principal.length !== 2 ||
        counter.fromWalletId !== first.toWalletId ||
        counter.toWalletId !== first.fromWalletId ||
        counter.currencyId === first.currencyId
      ) {
        throw new Error(
          "Validation error. Exchange requires two opposite currency movements",
        );
      }
    } else if (principal.length !== 1) {
      throw new Error("Validation error. Expected a single principal movement");
    }
    const charges = new Map(input.charges.map((charge) => [charge.id, charge]));
    if (charges.size !== input.charges.length) {
      throw new Error("Validation error. Repeated charge identifier");
    }
    const posted = new Set<string>();
    for (const movement of input.movements) {
      if (
        new Money(movement.amount).lte(0) ||
        movement.fromWalletId === movement.toWalletId
      ) {
        throw new Error(
          "Validation error. Expected a positive movement between different wallets",
        );
      }
      if (!movement.chargeId) {
        continue;
      }
      const charge = charges.get(movement.chargeId);
      if (
        !charge ||
        posted.has(charge.id) ||
        charge.providerConfirmation ||
        charge.amount !== movement.amount ||
        charge.currencyId !== movement.currencyId ||
        charge.payerWalletId !== movement.fromWalletId ||
        charge.recipientWalletId !== movement.toWalletId
      ) {
        throw new Error(
          "Validation error. Charge differs from posted movement",
        );
      }
      posted.add(charge.id);
    }
    for (const charge of charges.values()) {
      if (
        !posted.has(charge.id) &&
        !charge.providerConfirmation &&
        charge.amount !== "0"
      ) {
        throw new Error(
          "Validation error. Missing charge movement or external confirmation",
        );
      }
    }
  }

  async post(data: IWalletPosting) {
    const parsed = posting.safeParse(data);
    if (!parsed.success) {
      throw new Error("Validation error. Invalid wallet operation");
    }
    const input = parsed.data;
    this.verifyWalletMovements(input);
    return this.postValidated(input);
  }

  async postAccountingTransfer(data: IAccountingTransfer) {
    const parsed = accounting.safeParse(data);
    if (!parsed.success) {
      throw new Error("Validation error. Invalid accounting transfer");
    }
    const { fee, ...terms } = parsed.data;
    const { senderWalletId, recipientWalletId, currencyId, amount } = terms;
    const input: IWalletPosting = {
      ...terms,
      operationType: "accounting",
      movements: [
        {
          fromWalletId: senderWalletId,
          toWalletId: recipientWalletId,
          currencyId,
          amount,
        },
      ],
      charges: [],
    };
    if (fee) {
      input.charges.push({
        ...fee,
        id: "accounting-fee",
        payerWalletId: senderWalletId,
        currencyId,
      });
      input.movements.push({
        fromWalletId: senderWalletId,
        toWalletId: fee.recipientWalletId,
        currencyId,
        amount: fee.amount,
        chargeId: "accounting-fee",
      });
    }
    this.verifyWalletMovements(input);
    return this.postValidated(input);
  }

  /** Posts funds confirmed outside the wallet ledger. No wallet acts as the payer. */
  async creditExternal(data: {
    walletId: string;
    currencyId: string;
    amount: string;
    operationKey: string;
    purpose: string;
  }) {
    const input = z
      .strictObject({
        walletId: id,
        currencyId: id,
        amount,
        operationKey: label,
        purpose: label,
      })
      .parse(data);
    if (new Money(input.amount).lte(0)) {
      throw new Error("Validation error. External credit must be positive");
    }
    // The deposit receipt uses one account and has no transfer movements.
    const { walletId, ...fields } = input;
    return this.postValidated({
      ...fields,
      operationType: "deposit",
      senderWalletId: walletId,
      recipientWalletId: walletId,
      movements: [],
      charges: [],
    });
  }

  private async postValidated(input: IWalletPosting) {
    return this.records.repository.atomic(async () => {
      await this.records.repository.lockOperation(
        input.operationType === "deposit"
          ? "external-credit"
          : input.senderWalletId,
        input.operationType,
        input.operationKey,
      );
      const prior =
        input.operationType === "deposit"
          ? await this.records.externalCreditByKey(input.operationKey)
          : await this.records.walletOperationByKey(
              input.senderWalletId,
              input.operationType,
              input.operationKey,
            );
      if (prior) {
        const { currencyPrecisions, totals, ...priorTerms } =
          prior.walletPosting ?? {};
        const comparable = {
          ...input,
          movements: input.movements.map((movement) =>
            Object.fromEntries(
              Object.entries(movement).filter(
                ([, value]) => value !== undefined,
              ),
            ),
          ),
          charges: input.charges.map((charge) =>
            Object.fromEntries(
              Object.entries(charge).filter(([, value]) => value !== undefined),
            ),
          ),
        };
        if (!isDeepStrictEqual(priorTerms, comparable)) {
          throw new Error(
            "Conflict error. Wallet operation key identifies different terms",
          );
        }
        return prior;
      }
      const currencyIds = [
        ...new Set([
          input.currencyId,
          ...input.movements.map((row) => row.currencyId),
          ...input.charges.map((row) => row.currencyId),
        ]),
      ];
      const ids = input.movements.flatMap((movement) => [
        movement.fromWalletId,
        movement.toWalletId,
      ]);
      const { wallets, currencies } = await this.balances.lockAccounts(
        [...new Set([input.recipientWalletId, ...ids])],
        currencyIds,
      );
      const accountingDebit =
        input.operationType === "accounting" &&
        wallets.find((wallet) => wallet.id === input.senderWalletId)
          ?.allowNegativeBalance === true;
      const precision = new Map(
        currencies.map((currency) => [
          currency.id,
          currencyPrecision(currency),
        ]),
      );
      for (const row of [input, ...input.movements, ...input.charges]) {
        if (
          new Money(row.amount).dp() >
          this.currencyPrecision(precision, row.currencyId)
        ) {
          throw new Error(
            "Validation error. Amount exceeds currency precision",
          );
        }
      }
      const posting = this.constructor as typeof WalletPosting;
      for (const { walletId, currencyId, net } of posting.totals(input)) {
        // A fee can be withheld from the incoming amount. Only the net debit
        // needs funds on the account before this operation.
        const delta = new Money(net);
        if (delta.isZero()) continue;
        const { total, available } = await this.availableBalance(
          walletId,
          currencyId,
        );
        const mayOverdraw =
          accountingDebit &&
          walletId === input.senderWalletId &&
          currencyId === input.currencyId;
        if (
          !mayOverdraw &&
          delta.isNegative() &&
          new Money(available).plus(delta).lt(0)
        ) {
          throw new Error(
            "Payment required. Insufficient available wallet balance",
          );
        }
        if (new Money(total).plus(delta).abs().gte("1e26")) {
          throw new Error(
            "Validation error. Wallet balance exceeds the supported range",
          );
        }
        await this.balances.applyDelta(walletId, currencyId, net);
      }
      return this.savePosting(input, precision);
    });
  }

  private currencyPrecision(
    precisions: Map<string, number>,
    currencyId: string,
  ) {
    const precision = precisions.get(currencyId);
    if (precision === undefined) {
      throw new Error("Configuration error. Currency precision is missing");
    }
    return precision;
  }

  private async savePosting(
    input: IWalletPosting,
    precisions: Map<string, number>,
  ) {
    const receipt = await this.records.insertDenominated({
      currencyId: input.currencyId,
      precision: this.currencyPrecision(precisions, input.currencyId),
      data: {
        amount: input.amount,
        purpose: input.purpose,
        operationType: input.operationType,
        operationKey: input.operationKey,
        kind: "transfer",
        state: "posted",
      },
    });

    if (input.operationType === "deposit") {
      await this.parties.create({
        data: {
          transactionId: receipt.id,
          walletId: input.recipientWalletId,
          variant: "recipient",
        },
      });
    } else {
      await this.parties.attachParticipants(receipt.id, {
        senderWalletId: input.senderWalletId,
        recipientWalletId: input.recipientWalletId,
      });
    }

    const chargeIds = new Map<string, string>();
    for (const [orderIndex, charge] of input.charges.entries()) {
      const row = await this.records.insertDenominated({
        currencyId: charge.currencyId,
        precision: this.currencyPrecision(precisions, charge.currencyId),
        data: {
          amount: charge.amount,
          purpose: "charge",
          kind: "charge",
          state: "posted",
          chargeLabel: charge.id,
          providerConfirmation: charge.providerConfirmation,
        },
      });
      await this.links.create({
        data: {
          sourceTransactionId: receipt.id,
          targetTransactionId: row.id,
          variant: "charge",
          orderIndex,
        },
      });
      if (charge.payerWalletId) {
        await this.parties.create({
          data: {
            transactionId: row.id,
            walletId: charge.payerWalletId,
            variant: "payer",
          },
        });
      }
      if (charge.recipientWalletId) {
        await this.parties.create({
          data: {
            transactionId: row.id,
            walletId: charge.recipientWalletId,
            variant: "recipient",
          },
        });
      }
      chargeIds.set(charge.id, row.id);
    }

    const principalIndex = input.movements.findIndex(
      (movement) => !movement.chargeId,
    );
    for (const [orderIndex, movement] of input.movements.entries()) {
      if (orderIndex === principalIndex) {
        continue;
      }
      if (movement.chargeId) {
        const chargeId = chargeIds.get(movement.chargeId);
        if (!chargeId) {
          throw new Error("Configuration error. Posted charge is missing");
        }
        await this.links.create({
          data: {
            sourceTransactionId: receipt.id,
            targetTransactionId: chargeId,
            variant: "charge-movement",
            orderIndex,
          },
        });
        continue;
      }
      const row = await this.records.insertDenominated({
        currencyId: movement.currencyId,
        precision: this.currencyPrecision(precisions, movement.currencyId),
        data: {
          amount: movement.amount,
          purpose: "exchange-counter",
          kind: "movement",
          state: "posted",
        },
      });
      await this.links.create({
        data: {
          sourceTransactionId: receipt.id,
          targetTransactionId: row.id,
          variant: "movement",
          orderIndex,
        },
      });
      await this.parties.attachParticipants(row.id, {
        senderWalletId: movement.fromWalletId,
        recipientWalletId: movement.toWalletId,
      });
    }

    const [posted] = await this.records.readReceipts([receipt]);
    return posted;
  }

  static totals(input: IWalletPosting): IWalletPostingReceipt["totals"] {
    if (input.operationType === "deposit") {
      return [
        {
          walletId: input.recipientWalletId,
          currencyId: input.currencyId,
          credited: input.amount,
          debited: "0",
          net: input.amount,
        },
      ];
    }

    const changes = new Map<
      string,
      {
        walletId: string;
        currencyId: string;
        debited: Decimal;
        credited: Decimal;
      }
    >();
    for (const movement of input.movements) {
      for (const walletId of [movement.fromWalletId, movement.toWalletId]) {
        const key = walletId + ":" + movement.currencyId;
        const entry = changes.get(key) ?? {
          walletId,
          currencyId: movement.currencyId,
          debited: new Money(0),
          credited: new Money(0),
        };
        if (walletId === movement.fromWalletId) {
          entry.debited = entry.debited.plus(movement.amount);
        } else {
          entry.credited = entry.credited.plus(movement.amount);
        }
        changes.set(key, entry);
      }
    }

    return [...changes.values()].map(
      ({ walletId, currencyId, debited, credited }) => ({
        walletId,
        currencyId,
        debited: debited.toFixed(),
        credited: credited.toFixed(),
        net: credited.minus(debited).toFixed(),
      }),
    );
  }
}
