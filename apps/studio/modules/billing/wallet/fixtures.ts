export const currencies = [
  { code: "RUB", symbol: "₽", ru: "Российский рубль", en: "Russian ruble" },
  { code: "USD", symbol: "$", ru: "Доллар США", en: "US dollar" },
  { code: "EUR", symbol: "€", ru: "Евро", en: "Euro" },
];
export const banks = [
  { id: "demo", ru: "Демо-банк #448", en: "Demo bank #448" },
  { id: "a", ru: "Банк А", en: "Bank A" },
  { id: "b", ru: "Банк Б", en: "Bank B" },
];

export interface Transaction {
  id: string;
  name: string;
  detail: string;
  icon: "paper-plane-tilt" | "currency-circle-dollar" | "arrow-down";
  debit: string;
  credit: string;
  fee: string;
  bank: string;
}

export interface Wallet {
  id: string;
  title: string;
  bank: string;
  assignments?: { role: "revenue" | "work-funding"; code: string }[];
  balances: { code: string; available: bigint; reserved: bigint }[];
  history: Transaction[];
}

export function formatted(value: bigint, en: boolean) {
  if (!value) return "0";
  return (
    (value / 100n).toLocaleString(en ? "en-US" : "ru-RU") +
    (en ? "." : ",") +
    String(value % 100n).padStart(2, "0")
  );
}

export function personalWallet(en: boolean, servicingBanks = banks): Wallet {
  return {
    id: "00000000-0000-4000-8000-000000008ca3",
    title: en ? "Primary account" : "Основной счёт",
    bank: servicingBanks.length === 1 ? servicingBanks[0].id : "",
    balances: currencies.map(({ code }) => ({
      code,
      available: 0n,
      reserved: 0n,
    })),
    history: [],
  };
}

export function initialWallets(
  en: boolean,
  store: boolean,
  longValues?: boolean,
): Wallet[] {
  const bank = en ? "Bank A" : "Банк А";
  const current: Wallet = {
    id: store ? "7402" : "4821",
    title: store
      ? en
        ? "North · Revenue"
        : "Выручка · Север"
      : longValues
        ? en
          ? "Personal account for long-term family savings and recurring purchases"
          : "Личный счёт для долгосрочных семейных накоплений и регулярных покупок"
        : en
          ? "Personal account"
          : "Личный счёт",
    bank: "a",
    balances: [
      {
        code: "RUB",
        available: longValues ? 123456789012345n : 12648050n,
        reserved: 350000n,
      },
      { code: "USD", available: 124000n, reserved: 0n },
      { code: "EUR", available: 37520n, reserved: 0n },
    ],
    history: [
      {
        id: "0418",
        name: en ? "Boris K." : "Борис К.",
        detail: en ? "Transfer · Today, 12:40" : "Перевод · сегодня, 12:40",
        icon: "paper-plane-tilt",
        debit: "−" + formatted(200200n, en) + " RUB",
        credit: formatted(200000n, en) + " RUB",
        fee: formatted(200n, en) + " RUB",
        bank,
      },
      {
        id: "0417",
        name: en ? "Exchange RUB → USD" : "Обмен RUB → USD",
        detail: en ? "Exchange · Yesterday, 16:15" : "Обмен · вчера, 16:15",
        icon: "currency-circle-dollar",
        debit: "−" + formatted(91000n, en) + " RUB",
        credit: "+" + formatted(1000n, en) + " USD",
        fee: formatted(0n, en) + " RUB",
        bank,
      },
      {
        id: "0416",
        name: en ? "Maria S." : "Мария С.",
        detail: en
          ? "Incoming transfer · Yesterday, 10:08"
          : "Входящий перевод · вчера, 10:08",
        icon: "arrow-down",
        debit: formatted(500000n, en) + " RUB",
        credit: "+" + formatted(500000n, en) + " RUB",
        fee: formatted(0n, en) + " RUB",
        bank,
      },
    ],
  };
  if (store)
    return [
      {
        ...current,
        assignments: [
          { role: "revenue", code: "RUB" },
          { role: "revenue", code: "USD" },
        ],
        balances: current.balances.slice(0, 2),
      },
    ];
  return [
    current,
    {
      id: "7819",
      title: en ? "Savings" : "Накопления",
      bank: "a",
      balances: [{ code: "RUB", available: 8400000n, reserved: 0n }],
      history: [],
    },
    {
      id: "9157",
      title: en ? "Everyday account" : "На каждый день",
      bank: "b",
      balances: [{ code: "RUB", available: 1589075n, reserved: 0n }],
      history: [],
    },
    {
      id: "2064",
      title: en ? "Reserve account" : "Резервный счёт",
      bank: "",
      balances: [{ code: "RUB", available: 40000n, reserved: 0n }],
      history: [],
    },
  ];
}
