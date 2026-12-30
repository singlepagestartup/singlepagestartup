// Each offer belongs to a bank. Only personal accounts served by that bank
// can receive a deposit, and the provider must be allowed for that currency.
export const offers = [
  { id: "a", ru: "Банк А", en: "Bank A", currencies: ["RUB", "USD"] },
  { id: "b", ru: "Банк Б", en: "Bank B", currencies: ["RUB"] },
];
export const accounts = [
  {
    id: "4821",
    ru: "Личный счёт",
    en: "Personal account",
    bank: "a",
    currencies: ["RUB", "USD"],
  },
  {
    id: "7819",
    ru: "Накопления",
    en: "Savings",
    bank: "a",
    currencies: ["RUB"],
  },
  {
    id: "9157",
    ru: "На каждый день",
    en: "Everyday account",
    bank: "b",
    currencies: ["RUB"],
  },
];
export const providers = [
  { currency: "RUB", name: "cloudpayments" },
  { currency: "USD", name: "stripe" },
];
