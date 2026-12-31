// Each offer belongs to a bank. Only personal accounts served by that bank
// can receive a deposit, and the provider must be allowed for that currency.
export const demoBank = {
  id: "a",
  ru: "Демо-банк #448",
  en: "Demo bank #448",
  currencies: ["RUB"],
  providers: ["cloudpayments"],
  outlets: [{ id: "demo", ru: "Демо-банк #448", en: "Demo bank #448" }],
};
export const offers = [
  {
    id: "a",
    ru: "Банк А",
    en: "Bank A",
    currencies: ["RUB", "USD"],
    providers: ["cloudpayments", "stripe", "0xprocessing"],
    outlets: [
      {
        id: "a-main",
        ru: "Север · основной магазин",
        en: "North · main store",
      },
      { id: "a-studio", ru: "Студия керамики", en: "Ceramics studio" },
    ],
  },
  {
    id: "b",
    ru: "Банк Б",
    en: "Bank B",
    currencies: ["RUB"],
    providers: ["cloudpayments"],
    outlets: [
      { id: "b-main", ru: "Гончарная мастерская", en: "Pottery studio" },
    ],
  },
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
  { currency: "USD", name: "0xprocessing" },
];
