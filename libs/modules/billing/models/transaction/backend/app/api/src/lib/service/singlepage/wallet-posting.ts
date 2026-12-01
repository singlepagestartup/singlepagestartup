import Decimal from "decimal.js";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { currencyPrecision } from "@sps/shared-utils";
import type { Service as Transactions } from "./index";
import type { Service as Balances } from "@sps/billing/relations/wallets-to-currencies/backend/app/api/src/lib/service";
import type { Service as Parties } from "@sps/billing/relations/transactions-to-wallets/backend/app/api/src/lib/service";
import type {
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
const posting = z
  .object({
    operationType: z.enum([
      "exchange",
      "transfer",
      "refund",
      "checkout",
      "payout",
    ]),
    actorId: id,
    storeId: id,
    operationKey: label,
    purpose: label,
    senderId: id,
    recipientId: id,
    senderWalletId: id,
    recipientWalletId: id,
    currencyId: id,
    amount,
    legs: z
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
          .passthrough(),
      )
      .max(254),
    acceptedTerms: z.record(z.string(), z.unknown()),
  })
  .strict();

export class WalletPosting {
  constructor(
    private readonly records: Transactions,
    private readonly balances: Balances,
    private readonly parties: Parties,
  ) {}

  async availableBalance(walletId: string, currencyId: string) {
    const total = await this.balances.total(walletId, currencyId);
    const { held } = await this.records.repository.obligations(
      walletId,
      currencyId,
    );
    return {
      total,
      held: new Money(held).toFixed(),
      available: new Money(total).minus(held).toFixed(),
    };
  }

  private verifyLegs(input: IWalletPosting) {
    const principal = input.legs.filter((leg) => !leg.chargeId);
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
    for (const leg of input.legs) {
      if (new Money(leg.amount).lte(0) || leg.fromWalletId === leg.toWalletId) {
        throw new Error(
          "Validation error. Expected a positive movement between different wallets",
        );
      }
      if (!leg.chargeId) {
        continue;
      }
      const charge = charges.get(leg.chargeId);
      if (
        !charge ||
        posted.has(charge.id) ||
        charge.providerConfirmation ||
        charge.amount !== leg.amount ||
        charge.currencyId !== leg.currencyId ||
        charge.payerWalletId !== leg.fromWalletId ||
        charge.recipientWalletId !== leg.toWalletId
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
    this.verifyLegs(input);
    return this.records.repository.atomic(async () => {
      await this.records.repository.lockOperation(
        input.actorId,
        input.operationType,
        input.operationKey,
      );
      const prior = await this.records.walletOperationByKey(
        input.actorId,
        input.operationType,
        input.operationKey,
      );
      if (prior) {
        const { currencyPrecisions, totals, ...priorTerms } =
          prior.walletPosting ?? {};
        if (!isDeepStrictEqual(priorTerms, JSON.parse(JSON.stringify(input)))) {
          throw new Error(
            "Conflict error. Wallet operation key identifies different terms",
          );
        }
        return prior;
      }
      const currencyIds = [
        ...new Set(
          [...input.legs, ...input.charges].map((row) => row.currencyId),
        ),
      ];
      const currencies =
        await this.balances.repository.lockCurrencies(currencyIds);
      const precision = new Map(
        currencies.map((currency) => [
          currency.id,
          currencyPrecision(currency),
        ]),
      );
      const ids = input.legs.flatMap((leg) => [
        leg.fromWalletId,
        leg.toWalletId,
      ]);
      const rows = await this.balances.repository.lockWallets([
        ...new Set(ids),
      ]);
      const wallets = new Map(rows.map((row) => [row.id, row]));
      const changes = new Map<
        string,
        {
          walletId: string;
          currencyId: string;
          debited: Decimal;
          credited: Decimal;
        }
      >();
      for (const row of [...input.legs, ...input.charges]) {
        if (new Money(row.amount).dp() > precision.get(row.currencyId)!) {
          throw new Error(
            "Validation error. Amount exceeds currency precision",
          );
        }
      }
      for (const leg of input.legs) {
        for (const walletId of [leg.fromWalletId, leg.toWalletId]) {
          const wallet = wallets.get(walletId)!;
          if (
            !wallet.currencyMode ||
            !wallet.allowedCurrencyIds?.includes(leg.currencyId)
          ) {
            throw new Error(
              "Validation error. Wallet does not support this currency",
            );
          }
          const key = walletId + ":" + leg.currencyId;
          const change = changes.get(key) ?? {
            walletId,
            currencyId: leg.currencyId,
            debited: new Money(0),
            credited: new Money(0),
          };
          if (walletId === leg.fromWalletId) {
            change.debited = change.debited.plus(leg.amount);
          } else {
            change.credited = change.credited.plus(leg.amount);
          }
          changes.set(key, change);
        }
      }
      const totals: IWalletPostingReceipt["totals"] = [];
      for (const {
        walletId,
        currencyId,
        debited,
        credited,
      } of changes.values()) {
        const delta = credited.minus(debited);
        totals.push({
          walletId,
          currencyId,
          debited: debited.toFixed(),
          credited: credited.toFixed(),
          net: delta.toFixed(),
        });
        const { total, available } = await this.availableBalance(
          walletId,
          currencyId,
        );
        if (delta.isNegative() && new Money(available).plus(delta).lt(0)) {
          throw new Error(
            "Payment required. Insufficient available wallet balance",
          );
        }
        if (new Money(total).plus(delta).abs().gte("1e26")) {
          throw new Error(
            "Validation error. Wallet balance exceeds the supported range",
          );
        }
        await this.balances.applyDelta(walletId, currencyId, delta.toFixed());
      }
      const {
        legs,
        charges,
        acceptedTerms,
        senderWalletId,
        recipientWalletId,
        ...fields
      } = input;
      const receipt = await this.records.create({
        data: {
          ...fields,
          kind: "transfer",
          state: "posted",
          walletPosting: {
            ...input,
            currencyPrecisions: Object.fromEntries(precision),
            totals,
          },
        },
      });
      await this.parties.create({
        data: {
          transactionId: receipt.id,
          senderWalletId,
          recipientWalletId,
          currencyId: input.currencyId,
        },
      });
      return receipt;
    });
  }
}
