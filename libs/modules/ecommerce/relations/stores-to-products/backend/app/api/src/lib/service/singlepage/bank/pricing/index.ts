import Decimal from "decimal.js";
import { compileTariffFormula } from "@sps/backend-utils";
import type { IBankFee } from "@sps/ecommerce/relations/stores-to-products/sdk/model/src/lib/bank";

const Money = Decimal.clone({
  precision: 128,
  rounding: Decimal.ROUND_HALF_UP,
});
const limit = new Money("1e26");
const operand = /^(0|[1-9]\d{0,25})(\.\d+)?$/;
export interface IBankPricing {
  fees: IBankFee[];
  rate: string;
  side: "bid" | "ask" | "transfer";
  sourcePrecision: number;
  targetPrecision: number;
  currencyId: string;
  targetCurrencyId: string;
}
export class BankPricing {
  static chargeLabel(index: number) {
    return `fee:${index}`;
  }

  static amount(text: string, precision: number, zeroAllowed = false) {
    if (typeof text !== "string" || text.length > 128 || !operand.test(text)) {
      throw new Error(
        "Validation error. Enter a decimal amount in the currency's units",
      );
    }
    const value = new Money(text);
    if (
      value.dp() > precision ||
      value.gte(limit) ||
      (!zeroAllowed && value.isZero())
    ) {
      throw new Error(
        "Validation error. Amount exceeds the currency precision or range",
      );
    }
    return value;
  }
  constructor(private readonly terms: IBankPricing) {}
  calculate(quantity: string, mode: "debit" | "credit" | "principal") {
    const terms = this.terms;
    const pricing = this.constructor as typeof BankPricing;
    const sourceUnit = new Money(10).pow(-terms.sourcePrecision);
    const targetUnit = new Money(10).pow(-terms.targetPrecision);
    const wanted = pricing.amount(
      quantity,
      mode === "credit" ? terms.targetPrecision : terms.sourcePrecision,
    );
    const rate = new Money(terms.rate);
    const fees = terms.fees
      .filter((fee) => !fee.side || fee.side === terms.side)
      .map((fee) => {
        if (fee.kind === "fixed") {
          pricing.amount(
            fee.value,
            fee.basis === "source"
              ? terms.sourcePrecision
              : terms.targetPrecision,
            true,
          );
        }
        const formula =
          fee.kind === "fixed" ? "fixed_price" : "quantity * rate / 100";
        const expression = compileTariffFormula(formula, "1e96");
        return { fee, formula, expression };
      });
    const calculate = (units: bigint) => {
      const source = new Money(units.toString()).times(sourceUnit);
      // Deliver only whole target units covered by the published bank price.
      const converted =
        terms.side === "ask" ? source.div(rate) : source.times(rate);
      const target = converted.toDecimalPlaces(
        terms.targetPrecision,
        Decimal.ROUND_DOWN,
      );
      let debit = source;
      let credit = target;
      const charges = fees.map(({ fee, formula, expression }) => {
        const sourceBasis = fee.basis === "source";
        const base = sourceBasis ? source : target;
        const currencyId = sourceBasis
          ? terms.currencyId
          : terms.targetCurrencyId;
        const precision = sourceBasis
          ? terms.sourcePrecision
          : terms.targetPrecision;
        const amount = expression
          .evaluate({
            quantity: base.toFixed(),
            rate: fee.value,
            fixed_price: fee.value,
          })
          .toDecimalPlaces(precision);
        if (fee.payer === "sender" && currencyId === terms.currencyId) {
          debit = debit.plus(amount);
        }
        if (
          fee.payer === "recipient" &&
          currencyId === terms.targetCurrencyId
        ) {
          credit = credit.minus(amount);
        }
        return {
          ...fee,
          formula,
          quantity: base.toFixed(),
          currencyId,
          amount: amount.toFixed(),
        };
      });
      return { source, target, debit, credit, charges };
    };
    const maxUnits = BigInt(limit.div(sourceUnit).toFixed(0)) - 1n;
    let low = 1n;
    let high = maxUnits;
    const targetFees = fees.filter(
      ({ fee }) =>
        fee.payer === "recipient" &&
        (fee.basis === "target" || terms.currencyId === terms.targetCurrencyId),
    );
    const percentages = targetFees.filter(
      ({ fee }) => fee.kind === "percentage",
    );
    const rateTotal = percentages
      .reduce((sum, { fee }) => sum.plus(fee.value), new Money(0))
      .div(100);
    if (rateTotal.gte(1)) {
      throw new Error(
        "Validation error. Recipient fees must leave a positive share of the principal",
      );
    }
    if (mode === "credit") {
      // Rounding one percentage costs at most half a target minor unit.
      // Bound the search by the gross amount before evaluating exact integer candidates.
      const fixed = targetFees
        .filter(({ fee }) => fee.kind === "fixed")
        .reduce(
          (sum, { fee }) =>
            sum.plus(
              new Money(fee.value).toDecimalPlaces(terms.targetPrecision),
            ),
          new Money(0),
        );
      const uncertainty = targetUnit.times(percentages.length).div(2);
      const factor = new Money(1).minus(rateTotal);
      const rawUnits = (target: Decimal) =>
        (terms.side === "ask" ? target.times(rate) : target.div(rate)).div(
          sourceUnit,
        );
      const min = rawUnits(
        wanted.plus(fixed).minus(uncertainty).div(factor),
      ).ceil();
      const max = rawUnits(
        wanted.plus(fixed).plus(uncertainty).div(factor).plus(targetUnit),
      )
        .ceil()
        .minus(1);
      low = BigInt(Money.max(1, min).toFixed(0));
      high = BigInt(Money.min(high.toString(), max).toFixed(0));
    }
    let accepted: ReturnType<typeof calculate> | undefined;
    if (mode === "principal") {
      accepted = calculate(BigInt(wanted.div(sourceUnit).toFixed(0)));
    } else if (mode === "credit" && percentages.length > 1) {
      // Independent rounding can lower the net at a shared fee threshold.
      // Visit the cheaper interval first and discard it only if its attainable interval excludes the request.
      const intervals: [bigint, bigint][] = [[low, high]];
      while (intervals.length) {
        const [start, end] = intervals.pop()!;
        if (start > end) {
          continue;
        }
        const first = calculate(start);
        if (first.credit.eq(wanted)) {
          accepted = first;
          break;
        }
        const last = calculate(end);
        const feeMin = first.target.minus(first.credit);
        const feeMax = last.target.minus(last.credit);
        if (
          first.target.minus(feeMax).gt(wanted) ||
          last.target.minus(feeMin).lt(wanted) ||
          first.target.eq(last.target)
        ) {
          continue;
        }
        const middle = (start + end) / 2n;
        intervals.push([middle + 1n, end], [start, middle]);
      }
    } else {
      while (low <= high) {
        const mid = (low + high) / 2n;
        const result = calculate(mid);
        const actual = mode === "debit" ? result.debit : result.credit;
        if (actual.gte(wanted)) {
          if (actual.eq(wanted)) {
            accepted = result;
          }
          high = mid - 1n;
        } else {
          low = mid + 1n;
        }
      }
    }
    if (
      !accepted ||
      !accepted.credit.isPositive() ||
      accepted.credit.isZero() ||
      accepted.debit.gte(limit) ||
      accepted.target.gte(limit) ||
      accepted.charges.some((c) => new Money(c.amount).gte(limit))
    ) {
      throw new Error(
        "Validation error. The requested exact amount cannot be settled at this rate and precision",
      );
    }
    return {
      quantity: wanted.toFixed(),
      sourceAmount: accepted.source.toFixed(),
      targetAmount: accepted.target.toFixed(),
      debit: accepted.debit.toFixed(),
      credit: accepted.credit.toFixed(),
      charges: accepted.charges,
    };
  }
}
