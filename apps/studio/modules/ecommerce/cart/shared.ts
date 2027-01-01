export interface CartItem {
  productId?: string;
  offerId?: string;
  currency?: string;
  href?: string;
  canIncrease?: boolean;
  id: string;
  slug: string;
  title: string;
  priceLabel: string;
  price: number;
  image: string;
  quantity: number;
}

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  discount: number;
  total: number;
}

export const technicalConsultingCartItem: CartItem = {
  id: "srv-consulting",
  slug: "consulting",
  title: "Technical Consulting",
  priceLabel: "$250/hr",
  price: 250,
  image:
    "/module-assets/images/singlepage/generated/living-focus/singlepagestartup-photography-business-conversation-square.png",
  quantity: 1,
};

export const websiteDevelopmentCartItem: CartItem = {
  id: "srv-web",
  slug: "website-development",
  title: "Website Development",
  priceLabel: "from $4,999",
  price: 4999,
  image:
    "/module-assets/images/singlepage/generated/living-focus/singlepagestartup-photography-work-in-motion-square.png",
  quantity: 1,
};

export const defaultCartItems = [
  technicalConsultingCartItem,
] satisfies CartItem[];

export function formatCartMoney(value: number, currency = "USD") {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

export function getCartTotals(items: CartItem[]): CartTotals {
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  const discount = Math.round(
    items.reduce(
      (sum, item) =>
        item.id === technicalConsultingCartItem.id
          ? sum + item.price * item.quantity * 0.1
          : sum,
      0,
    ),
  );

  return {
    itemCount,
    subtotal,
    discount,
    total: subtotal - discount,
  };
}

export type CartPurchaseScenario =
  | "wardrobe-city"
  | "two-one-assembly"
  | "seller-comparison"
  | "tariff-changed"
  | "sold-out"
  | "stock-shortage"
  | "currency-unavailable"
  | "mixed-currencies"
  | "distance-tariff"
  | "electronic-delivery"
  | "subscription"
  | "incomplete-selection"
  | "required-delivery"
  | "quote-error";

export interface CartPurchaseQuote {
  product: number;
  delivery: number;
  assembly: number;
  total: number;
}

export interface CartPurchaseLine {
  id: string;
  title: string;
  kind: "wardrobe" | "distance" | "chair" | "electronic" | "coffee";
  seller: "a" | "b";
  currency: "RUB" | "USD";
  quantity: 1 | 2;
  assemblyQuantity: 0 | 1 | 2;
  destination: "city" | "region" | "missing";
  fulfillment: "delivery" | "pickup" | "electronic";
  maxQuantity?: number;
  error?: "stock" | "currency" | "quote";
  requiredDelivery?: boolean;
  recurringDelivery?: boolean;
  quote: CartPurchaseQuote;
}

// These are published example responses for Studio, not a production calculator.
// Key: seller / quantity / destination / units requiring assembly.
export const wardrobePurchaseQuotes: Record<string, CartPurchaseQuote> = {
  "a/1/city/0": { product: 5000, delivery: 1000, assembly: 0, total: 6000 },
  "a/1/city/1": { product: 5000, delivery: 1000, assembly: 2000, total: 8000 },
  "a/1/region/0": { product: 5000, delivery: 2000, assembly: 0, total: 7000 },
  "a/1/region/1": {
    product: 5000,
    delivery: 2000,
    assembly: 2000,
    total: 9000,
  },
  "a/2/city/0": { product: 10000, delivery: 1000, assembly: 0, total: 11000 },
  "a/2/city/1": {
    product: 10000,
    delivery: 1000,
    assembly: 2000,
    total: 13000,
  },
  "a/2/city/2": {
    product: 10000,
    delivery: 1000,
    assembly: 4000,
    total: 15000,
  },
  "a/2/region/0": { product: 10000, delivery: 2000, assembly: 0, total: 12000 },
  "a/2/region/1": {
    product: 10000,
    delivery: 2000,
    assembly: 2000,
    total: 14000,
  },
  "a/2/region/2": {
    product: 10000,
    delivery: 2000,
    assembly: 4000,
    total: 16000,
  },
  "b/1/city/0": { product: 5400, delivery: 500, assembly: 0, total: 5900 },
  "b/1/city/1": { product: 5400, delivery: 500, assembly: 1500, total: 7400 },
  "b/1/region/0": { product: 5400, delivery: 1000, assembly: 0, total: 6400 },
  "b/1/region/1": {
    product: 5400,
    delivery: 1000,
    assembly: 1500,
    total: 7900,
  },
  "b/2/city/0": { product: 10800, delivery: 500, assembly: 0, total: 11300 },
  "b/2/city/1": { product: 10800, delivery: 500, assembly: 1500, total: 12800 },
  "b/2/city/2": { product: 10800, delivery: 500, assembly: 3000, total: 14300 },
  "b/2/region/0": { product: 10800, delivery: 1000, assembly: 0, total: 11800 },
  "b/2/region/1": {
    product: 10800,
    delivery: 1000,
    assembly: 1500,
    total: 13300,
  },
  "b/2/region/2": {
    product: 10800,
    delivery: 1000,
    assembly: 3000,
    total: 14800,
  },
};

export const wardrobePurchaseLine: CartPurchaseLine = {
  id: "order-a",
  title: "Line wardrobe · oak · 120 cm",
  kind: "wardrobe",
  seller: "a",
  currency: "RUB",
  quantity: 1,
  assemblyQuantity: 1,
  destination: "city",
  fulfillment: "delivery",
  quote: wardrobePurchaseQuotes["a/1/city/1"],
};

const secondWardrobePurchaseLine: CartPurchaseLine = {
  ...wardrobePurchaseLine,
  id: "order-b",
  destination: "region",
  assemblyQuantity: 0,
  quote: wardrobePurchaseQuotes["a/1/region/0"],
};

const digitalPurchaseLine: CartPurchaseLine = {
  ...wardrobePurchaseLine,
  id: "order-c",
  title: "Website templates",
  kind: "electronic",
  currency: "USD",
  assemblyQuantity: 0,
  fulfillment: "electronic",
  quote: { product: 20, delivery: 0, assembly: 0, total: 20 },
};

export const cartPurchaseScenarios: Record<
  CartPurchaseScenario,
  { lines: CartPurchaseLine[] }
> = {
  "wardrobe-city": {
    lines: [wardrobePurchaseLine],
  },
  "two-one-assembly": {
    lines: [
      {
        ...wardrobePurchaseLine,
        quantity: 2,
        quote: wardrobePurchaseQuotes["a/2/city/1"],
      },
    ],
  },
  "seller-comparison": {
    lines: [wardrobePurchaseLine, secondWardrobePurchaseLine],
  },
  "tariff-changed": {
    lines: [wardrobePurchaseLine, secondWardrobePurchaseLine],
  },
  "sold-out": {
    lines: [{ ...wardrobePurchaseLine, maxQuantity: 0, error: "stock" }],
  },
  "stock-shortage": {
    lines: [
      {
        ...wardrobePurchaseLine,
        quantity: 2,
        maxQuantity: 1,
        error: "stock",
        quote: wardrobePurchaseQuotes["a/2/city/1"],
      },
    ],
  },
  "currency-unavailable": {
    lines: [{ ...wardrobePurchaseLine, currency: "USD", error: "currency" }],
  },
  "mixed-currencies": {
    lines: [
      wardrobePurchaseLine,
      {
        ...secondWardrobePurchaseLine,
        title: "Line chair · oak",
        kind: "chair",
        fulfillment: "pickup",
        quote: { product: 3000, delivery: 0, assembly: 0, total: 3000 },
      },
      digitalPurchaseLine,
    ],
  },
  "distance-tariff": {
    lines: [
      {
        ...wardrobePurchaseLine,
        kind: "distance",
        quote: { product: 5000, delivery: 1000, assembly: 500, total: 6500 },
      },
    ],
  },
  "electronic-delivery": {
    lines: [
      {
        ...digitalPurchaseLine,
        title: "Digital design kit",
        kind: "electronic",
        fulfillment: "electronic",
        quote: { product: 20, delivery: 2, assembly: 0, total: 22 },
      },
    ],
  },
  subscription: {
    lines: [
      {
        ...wardrobePurchaseLine,
        title: "Coffee, 1 kg every four weeks",
        kind: "coffee",
        assemblyQuantity: 0,
        recurringDelivery: true,
        quote: { product: 2000, delivery: 300, assembly: 100, total: 2400 },
      },
    ],
  },
  "incomplete-selection": {
    lines: [{ ...wardrobePurchaseLine, destination: "missing" }],
  },
  "required-delivery": {
    lines: [{ ...wardrobePurchaseLine, requiredDelivery: true }],
  },
  "quote-error": {
    lines: [
      { ...wardrobePurchaseLine, error: "quote" },
      secondWardrobePurchaseLine,
    ],
  },
};

export function formatPurchaseMoney(value: number, currency: "RUB" | "USD") {
  return currency === "RUB"
    ? `${value.toLocaleString("ru-RU")} ₽`
    : `${value.toLocaleString("en-US")} USD`;
}
