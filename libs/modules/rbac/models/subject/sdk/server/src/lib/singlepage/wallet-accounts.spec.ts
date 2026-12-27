/**
 * BDD Suite: Subject wallet requests on the wire.
 * Given an authenticated buyer who also manages a store
 * When they select an account, read history or submit a financial action
 * Then each operation has its own HTTP permission and the body cannot select another action.
 */
import { randomUUID } from "node:crypto";
import { api } from "@sps/rbac/models/subject/sdk/server";

jest.mock("server-only", () => ({}), { virtual: true });

const id = randomUUID(),
  storeId = randomUUID(),
  walletId = randomUUID(),
  orderId = randomUUID(),
  offerId = randomUUID(),
  assignmentId = randomUUID(),
  currencyId = randomUUID(),
  fundingStoreId = randomUUID();
const subject = "/api/rbac/subjects/" + id;
const store = subject + "/ecommerce-module/stores/" + storeId;
const accounts = store + "/billing-module";
const order = subject + "/ecommerce-module/orders/" + orderId;
const sale = store + "/orders/" + orderId;
const policy = { mode: "single", currencyIds: [currencyId] };
const payment = {
  currencyId,
  operationKey: "checkout",
  paymentIntentId: randomUUID(),
};
const quote = {
  currencyId,
  recipientWalletId: randomUUID(),
  targetCurrencyId: randomUUID(),
  purpose: "Services",
  mode: "debit",
  quantity: "4.01",
};
const confirmation = { quoteId: randomUUID(), operationKey: "send" };
const allocation = { transactionId: randomUUID(), currencyId, amount: "2" };
const options = { headers: { Authorization: "Bearer buyer" } };

type Fields = Record<string, unknown>;
type Example = [string, string, string, Fields?, Fields?];
const examples: Example[] = [
  ["wallets", "GET", subject + "/billing-module/wallets"],
  [
    "createWallet",
    "POST",
    subject + "/billing-module/wallets",
    {},
    { ...policy, title: "Everyday" },
  ],
  ["storeWallets", "GET", accounts + "/wallets", { storeId }],
  [
    "storeWalletAssignments",
    "GET",
    accounts + "/wallet-assignments",
    { storeId },
  ],
  [
    "createStoreRevenueAccount",
    "POST",
    accounts + "/revenue-accounts",
    { storeId },
    { currencyId },
  ],
  [
    "assignStoreWallet",
    "POST",
    accounts + "/wallet-assignments",
    { storeId },
    { walletId, role: "revenue", currencyId },
  ],
  [
    "endStoreWalletAssignment",
    "PATCH",
    accounts + "/wallet-assignments/" + assignmentId + "/end",
    { storeId, assignmentId },
    { walletId },
  ],
  [
    "publishOfferPrice",
    "POST",
    store + "/offers/" + offerId + "/prices",
    { storeId, offerId },
    { currencyId, fees: [], quoteSeconds: 60 },
  ],
  [
    "offerPriceHistory",
    "GET",
    store + "/offers/" + offerId + "/price-history",
    { storeId, offerId },
    { limit: 4 },
  ],
  [
    "checkoutWalletOptions",
    "GET",
    order + "/wallet-options",
    { orderId },
    { currencyId },
  ],
  [
    "cancelSubscriptionRenewal",
    "POST",
    order + "/subscription-renewal/cancel",
    { orderId },
  ],
  ["orderPayments", "GET", order + "/payments", { orderId }],
  ["storeOrderPayments", "GET", sale + "/payments", { storeId, orderId }],
  [
    "allocateOrderPayout",
    "POST",
    sale + "/payout-allocations",
    { storeId, orderId },
    allocation,
  ],
  [
    "recordOrderWorkExpense",
    "POST",
    sale + "/work-expenses",
    { storeId, orderId },
    allocation,
  ],
];
for (const personal of [true, false]) {
  const path =
    (personal ? subject : store) + "/billing-module/wallets/" + walletId;
  const scope = personal ? { walletId } : { walletId, storeId };
  const name = personal ? "Wallet" : "StoreWallet";
  const read = personal ? "wallet" : "storeWallet";
  examples.push(
    [read, "GET", path, scope],
    [
      read + "History",
      "GET",
      path + "/history",
      scope,
      { limit: 8, before: randomUUID() },
    ],
    [
      "update" + name + "CurrencyPolicy",
      "PATCH",
      path + "/currency-policy",
      scope,
      policy,
    ],
    [
      "start" + name + "Servicing",
      "POST",
      path + "/servicing",
      scope,
      { bankId: randomUUID() },
    ],
    [
      "end" + name + "Servicing",
      "PATCH",
      path + "/servicing/" + assignmentId + "/end",
      { ...scope, assignmentId },
    ],
    [
      "prepare" + name + "Payment",
      "POST",
      path + "/orders/" + orderId + "/payments/prepare",
      { ...scope, orderId },
      { currencyId },
    ],
    [
      "confirm" + name + "Payment",
      "POST",
      path + "/orders/" + orderId + "/payments/confirm",
      { ...scope, orderId },
      payment,
    ],
  );
  for (const [action, route] of [
    ["Transfer", "transfers"],
    ["Exchange", "exchanges"],
    ["Funding", "store-funding/" + fundingStoreId],
    ...(personal ? [] : [["Payout", "payouts"]]),
  ]) {
    const parts = action === "Funding" ? { ...scope, fundingStoreId } : scope;
    examples.push(
      [
        "quote" + name + action,
        "POST",
        path + "/" + route + "/quote",
        parts,
        action === "Payout" ? { ...quote, purpose: "payout" } : quote,
      ],
      [
        "confirm" + name + action,
        "POST",
        path + "/" + route + "/confirm",
        parts,
        confirmation,
      ],
    );
  }
}
afterEach(() => jest.restoreAllMocks());
it.each(examples)("%s sends %s %s", async (...args: Example) => {
  const [name, method, path, keys, fields = {}] = args;
  const send = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ data: { accepted: true } }));
  const action = api[name as keyof typeof api] as (input: {
    id: string;
    options: typeof options;
    data?: Fields;
  }) => Promise<unknown>;
  const props = { id, options };
  if (keys) {
    await expect(async () =>
      action({ ...props, data: { ...keys, ...fields, operation: "transfer" } }),
    ).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  }
  expect(
    await action(keys ? { ...props, data: { ...keys, ...fields } } : props),
  ).toEqual({ accepted: true });
  expect(send).toHaveBeenCalledTimes(1);
  const [url, init] = send.mock.calls[0];
  const request = new Request(url, init);
  expect(request.method).toBe(method);
  expect(request.headers.get("authorization")).toBe("Bearer buyer");
  const address = new URL(request.url);
  expect(address.pathname).toBe(path);
  if (method === "GET") {
    expect(Object.fromEntries(address.searchParams)).toEqual(
      Object.fromEntries(
        Object.entries(fields).map(([key, value]) => [key, String(value)]),
      ),
    );
    expect(await request.text()).toBe("");
  } else {
    expect(address.search).toBe("");
    expect(await request.json()).toEqual(fields);
  }
});
