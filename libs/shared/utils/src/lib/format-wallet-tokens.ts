import Decimal from "decimal.js";

/** Whole wallet tokens for display. Billing keeps the original decimal amount. */
export function formatWalletTokens(
  value: Decimal.Value,
  language: string,
  options?: { approximate: boolean },
): string {
  const exact = new Decimal(value);
  const whole = exact.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  const format = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
  const label = format.format(BigInt(whole.toFixed(0)));
  if (!options?.approximate || whole.eq(exact)) {
    return label;
  }
  if (whole.isZero()) {
    return exact.isPositive() ? "< 1" : "> −1";
  }
  return `≈ ${label}`;
}
