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
  currencyId = randomUUID();
const subject = "/api/rbac/subjects/" + id;
const store = subject + "/ecommerce-module/stores/" + storeId;
const accounts = store + "/billing-module";
const order = subject + "/ecommerce-module/orders/" + orderId;
const sale = store + "/orders/" + orderId;
const policy = { currencyIds: [currencyId] };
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
  [
    "billingModuleWalletFindByIdNegativeBalancePolicyUpdate",
    "PATCH",
    subject +
      "/billing-module/wallets/" +
      walletId +
      "/negative-balance-policy",
    { billingModuleWalletId: walletId },
    { allowNegativeBalance: true },
  ],
  [
    "billingModuleWalletFindByIdAccountingTransferCreate",
    "POST",
    subject + "/billing-module/wallets/" + walletId + "/accounting-transfers",
    { billingModuleWalletId: walletId },
    {
      recipientWalletId: randomUUID(),
      currencyId,
      amount: "130",
      purpose: "Adjustment",
      operationKey: randomUUID(),
      fee: { recipientWalletId: randomUUID(), amount: "0.01" },
    },
  ],
  ["billingModuleWalletFind", "GET", subject + "/billing-module/wallets"],
  [
    "billingModuleWalletCreate",
    "POST",
    subject + "/billing-module/wallets",
    {},
    { ...policy, title: "Everyday" },
  ],
  [
    "ecommerceModuleStoreFindByIdBillingModuleWalletFind",
    "GET",
    accounts + "/wallets",
    { ecommerceModuleStoreId: storeId },
  ],
  [
    "ecommerceModuleStoreFindByIdBillingModuleWalletOptions",
    "GET",
    accounts + "/wallet-options",
    { ecommerceModuleStoreId: storeId },
  ],
  [
    "ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFind",
    "GET",
    accounts + "/wallets/" + walletId + "/transfer-offers",
    { ecommerceModuleStoreId: storeId, billingModuleWalletId: walletId },
  ],
  [
    "ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFind",
    "GET",
    accounts + "/wallet-assignments",
    { ecommerceModuleStoreId: storeId },
  ],
  [
    "ecommerceModuleStoreFindByIdBillingModuleRevenueAccountCreate",
    "POST",
    accounts + "/revenue-accounts",
    { ecommerceModuleStoreId: storeId },
    { currencyId },
  ],
  [
    "ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentCreate",
    "POST",
    accounts + "/wallet-assignments",
    { ecommerceModuleStoreId: storeId },
    { walletId, role: "revenue", currencyId },
  ],
  [
    "ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindByIdEnd",
    "PATCH",
    accounts + "/wallet-assignments/" + assignmentId + "/end",
    {
      ecommerceModuleStoreId: storeId,
      billingModuleWalletAssignmentId: assignmentId,
    },
    { walletId },
  ],
  [
    "ecommerceModuleStoreFindByIdOfferFindByIdPriceCreate",
    "POST",
    store + "/offers/" + offerId + "/prices",
    { ecommerceModuleStoreId: storeId, ecommerceModuleOfferId: offerId },
    { currencyId, fees: [], quoteSeconds: 60 },
  ],
  [
    "ecommerceModuleStoreFindByIdOfferFindByIdPriceHistory",
    "GET",
    store + "/offers/" + offerId + "/price-history",
    { ecommerceModuleStoreId: storeId, ecommerceModuleOfferId: offerId },
    { limit: 4 },
  ],
  [
    "ecommerceModuleOrderFindByIdWalletOptions",
    "GET",
    order + "/wallet-options",
    { ecommerceModuleOrderId: orderId },
    { currencyId },
  ],
  [
    "ecommerceModuleOrderFindByIdSubscriptionRenewalCancel",
    "POST",
    order + "/subscription-renewal/cancel",
    { ecommerceModuleOrderId: orderId },
  ],
  [
    "ecommerceModuleOrderFindByIdPaymentFind",
    "GET",
    order + "/payments",
    { ecommerceModuleOrderId: orderId },
  ],
  [
    "ecommerceModuleStoreFindByIdOrderFindByIdPaymentFind",
    "GET",
    sale + "/payments",
    { ecommerceModuleStoreId: storeId, ecommerceModuleOrderId: orderId },
  ],
  [
    "ecommerceModuleStoreFindByIdOrderFindByIdPayoutAllocationCreate",
    "POST",
    sale + "/payout-allocations",
    { ecommerceModuleStoreId: storeId, ecommerceModuleOrderId: orderId },
    allocation,
  ],
  [
    "ecommerceModuleStoreFindByIdOrderFindByIdWorkExpenseCreate",
    "POST",
    sale + "/work-expenses",
    { ecommerceModuleStoreId: storeId, ecommerceModuleOrderId: orderId },
    allocation,
  ],
];
for (const personal of [true, false]) {
  const path =
    (personal ? subject : store) + "/billing-module/wallets/" + walletId;
  const scope = personal
    ? { billingModuleWalletId: walletId }
    : { billingModuleWalletId: walletId, ecommerceModuleStoreId: storeId };
  const read = personal
    ? "billingModuleWalletFindById"
    : "ecommerceModuleStoreFindByIdBillingModuleWalletFindById";
  examples.push(
    [read, "GET", path, scope],
    [
      read + "History",
      "GET",
      path + "/history",
      scope,
      { limit: 8, before: randomUUID(), kind: "exchange" },
    ],
    [
      read + "History",
      "GET",
      path + "/history",
      scope,
      { limit: 1, transactionId: randomUUID() },
    ],
    [
      read + "TitleUpdate",
      "PATCH",
      path + "/title",
      scope,
      { title: "Travel" },
    ],
    [
      read + "CurrencyPolicyUpdate",
      "PATCH",
      path + "/currency-policy",
      scope,
      policy,
    ],
    [
      read + "ServicingStart",
      "POST",
      path + "/servicing",
      scope,
      { bankId: randomUUID() },
    ],
    [
      read + "ServicingFindByIdEnd",
      "PATCH",
      path + "/servicing/" + assignmentId + "/end",
      { ...scope, billingModuleWalletAssignmentId: assignmentId },
    ],
    [
      read + "OrderFindByIdPaymentPrepare",
      "POST",
      path + "/orders/" + orderId + "/payments/prepare",
      { ...scope, ecommerceModuleOrderId: orderId },
      { currencyId },
    ],
    [
      read + "OrderFindByIdPaymentConfirm",
      "POST",
      path + "/orders/" + orderId + "/payments/confirm",
      { ...scope, ecommerceModuleOrderId: orderId },
      payment,
    ],
  );
  for (const [action, route] of [
    ["Transfer", "transfers"],
    ...(personal ? [["Exchange", "exchanges"]] : []),
  ]) {
    examples.push(
      [
        read + action + "Quote",
        "POST",
        path + "/" + route + "/quote",
        scope,
        quote,
      ],
      [
        read + action + "Confirm",
        "POST",
        path + "/" + route + "/confirm",
        scope,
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
  const props = { id, options, ...keys };
  const input = method === "GET" ? "params" : "data";
  if (Object.keys(fields).length) {
    await expect(async () =>
      action({ ...props, [input]: { ...fields, operation: "transfer" } }),
    ).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  }
  expect(
    await action(
      Object.keys(fields).length ? { ...props, [input]: fields } : props,
    ),
  ).toEqual({ accepted: true });
  expect(send).toHaveBeenCalledTimes(1);
  const [url, init] = send.mock.calls[0];
  const request =
    url instanceof Request
      ? new Request(url, init)
      : new Request(String(url), init);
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
