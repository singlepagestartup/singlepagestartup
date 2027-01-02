import Decimal from "decimal.js";
import type { Offer } from "./catalog";
const TariffDecimal = Decimal.clone({ precision: 128 });

// Local estimate for Studio. Only arithmetic and named parameters are accepted.
type Issue = "division" | "negative" | "range" | "expression";
function calculate(
  source: string,
  values: Record<string, string>,
): { amount?: string; issue?: Issue } {
  const invalid = { issue: "expression" as const };
  if (!source.trim() || source.length > 1024) return invalid;
  const tokens =
    source.match(/[a-z][a-z0-9_]*|\d+(?:\.\d+)?|\.\d+|[^\s]/g) ?? [];
  let i = 0;
  function atom(): Decimal {
    const token = tokens[i++];
    if (token === "-") return atom().neg();
    if (token === "(") {
      const n = sum();
      if (tokens[i++] !== ")") throw new Error();
      return n;
    }
    if (!token) throw new Error();
    const value = /^[.0-9]/.test(token)
      ? token
      : Object.hasOwn(values, token)
        ? values[token]
        : "";
    if (value.length > 100 || !/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value))
      throw new Error();
    return new TariffDecimal(value);
  }
  function term() {
    let n = atom();
    while (["*", "/"].includes(tokens[i])) {
      const op = tokens[i++];
      const rhs = atom();
      if (op === "/" && rhs.isZero()) throw new RangeError();
      n = op === "*" ? n.mul(rhs) : n.div(rhs);
    }
    return n;
  }
  function sum() {
    let n = term();
    while (["+", "-"].includes(tokens[i])) {
      const op = tokens[i++];
      const rhs = term();
      n = op === "+" ? n.add(rhs) : n.sub(rhs);
    }
    return n;
  }
  try {
    const result = sum();
    if (i !== tokens.length) return invalid;
    if (!result.isFinite() || result.gt(Number.MAX_SAFE_INTEGER))
      return { issue: "range" };
    if (result.lt(0)) return { issue: "negative" };
    return { amount: result.toDecimalPlaces(6).toString() };
  } catch (error) {
    return error instanceof RangeError ? { issue: "division" } : invalid;
  }
}
export function estimate(source: string, values: Record<string, string>) {
  return calculate(source, values).amount;
}

export function previewPrice(
  source: string,
  values: Record<string, string>,
  en: boolean,
) {
  if (!source.trim())
    return { error: en ? "Enter a price formula." : "Введите формулу цены." };
  for (const name of source.match(/[a-z][a-z0-9_]*/g) ?? []) {
    if (!Object.hasOwn(values, name))
      return {
        error: en
          ? `Unknown parameter “${name}”.`
          : `Неизвестный параметр «${name}».`,
      };
    if (!values[name].trim())
      return {
        error: en ? `Enter a value for ${name}.` : `Укажите значение ${name}.`,
      };
  }
  const { amount, issue } = calculate(source, values);
  if (!issue) return { amount };
  return {
    error: {
      division: en ? "Cannot divide by zero." : "Делить на ноль нельзя.",
      negative: en
        ? "The price cannot be negative."
        : "Цена не может быть отрицательной.",
      range: en ? "The price is too large." : "Слишком большая сумма.",
      expression: en
        ? "Check the operators and parentheses."
        : "Проверьте знаки действий и скобки.",
    }[issue],
  };
}
export const examples: Record<string, string> = {
  quantity: "1",
  serviced_qty: "1",
  serviced_subtotal: "100",
  distance_km: "5",
  length_cm: "30",
  width_cm: "20",
  height_cm: "10",
  weight_kg: "1",
  total_weight_kg: "1",
  total_volume_cm3: "6000",
  provider_usd: "1",
};
export const isBank = (p: Offer) =>
  ["transfer", "exchange"].includes(p.service);
export function pricingError(
  item: Offer,
  en: boolean,
  custom: Record<string, string> = {},
) {
  const b = item.bankPrice;
  if (isBank(item)) {
    if (item.service === "exchange") {
      if (b.base === b.quote)
        return en
          ? "Select two different currencies."
          : "Выберите две разные валюты.";
      if (
        (!b.ask && !b.bid) ||
        [b.ask, b.bid].some(
          (v) => v && (!Number.isFinite(+v) || !(Number(v) > 0)),
        ) ||
        (b.bid && b.ask && Number(b.bid) > Number(b.ask))
      )
        return en
          ? "Check the buy and sell rates."
          : "Проверьте курсы покупки и продажи.";
    }
    if (
      !Number.isInteger(+b.quoteSeconds) ||
      +b.quoteSeconds < 1 ||
      +b.quoteSeconds > 86400 ||
      b.fees.length > 64 ||
      b.fees.some(
        (f) =>
          (f.side && !b[f.side]) ||
          !f.value ||
          !Number.isFinite(+f.value) ||
          +f.value < 0 ||
          (f.kind === "percentage" && +f.value > 100),
      )
    )
      return en
        ? "Check the quote duration and fees."
        : "Проверьте срок котировки и комиссии.";
    if (b.validUntil && !(Date.parse(b.validUntil) > Date.now()))
      return en
        ? "Choose a future expiration date."
        : "Укажите дату окончания в будущем.";
  } else {
    if (
      !item.prices.length ||
      item.prices.some(
        (p) => !p.amount || !Number.isFinite(+p.amount) || +p.amount < 0,
      )
    )
      return en
        ? "Enter a price for each currency."
        : "Укажите цену для каждой валюты.";
    if (new Set(item.prices.map((p) => p.currency)).size !== item.prices.length)
      return en
        ? "Each currency can only have one price."
        : "Для каждой валюты укажите одну цену.";
    if (
      item.formula &&
      estimate(item.formula, {
        ...examples,
        ...custom,
        unit_price: item.prices[0].amount,
      }) === undefined
    )
      return en
        ? "Check the formula and its parameters."
        : "Проверьте формулу и её параметры.";
  }
  return "";
}
