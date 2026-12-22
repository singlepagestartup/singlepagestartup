import { Service as PaymentIntent } from "@sps/billing/models/payment-intent/backend/app/api/src/lib/service";
/** Buy now uses the same exact-offer cart operation as Add to cart. */
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "test-secret",
}));
jest.mock("@sps/backend-utils", () => ({
  ...jest.requireActual("@sps/backend-utils"),
  getHttpErrorType: (error: Error) => ({
    status: 400,
    message: error.message,
    details: null,
  }),
}));
import { Handler } from "./checkout";
import { Service as ProductCheckout } from "../../../../../service/singlepage/ecommerce/product/checkout";
function fixture() {
  const offer = { id: "offer-a", productId: "product", storeId: "store-a" };
  const service: any = {
    isAuthorizedService: {
      canReadRecords: jest.fn(
        async (_id: string, paths: string[]) => new Set(paths),
      ),
    },
    findById: jest.fn().mockResolvedValue({ id: "subject" }),
    ecommerceModuleOrderCreate: jest
      .fn()
      .mockResolvedValue({ orderId: "created-order", lineId: "created-line" }),
    ecommerceOrderCheckout: jest
      .fn()
      .mockResolvedValue({ billingModule: { invoices: [] } }),
    module: {
      subjectsToIdentities: {
        find: jest.fn().mockResolvedValue([{ identityId: "identity" }]),
      },
    },
    modules: {
      ecommerce: {
        product: {
          findById: jest
            .fn()
            .mockResolvedValue({ id: "product", slug: "course" }),
        },
        storesToProducts: {
          offersForProduct: jest.fn().mockResolvedValue([offer]),
          find: jest.fn(async ({ params }: any) =>
            params.filters.and[0].value.map((id: string) => ({ ...offer, id })),
          ),
          quote: jest.fn(async (input: any) => ({
            ...input,
            amount: "5000",
            productId: "product",
            serviceOptions: [],
            charges: [],
            currencyIds: ["rub"],
            issues: [],
            version: "terms-1",
          })),
        },
        order: {
          paymentIntent: {
            paymentProviderPrecision:
              PaymentIntent.prototype.paymentProviderPrecision,
            isWalletDepositPaymentProvider:
              PaymentIntent.prototype.isWalletDepositPaymentProvider,
            isCardPaymentProvider:
              PaymentIntent.prototype.isCardPaymentProvider,
            isProviderAllowed: jest.fn().mockReturnValue(true),
          },
        },
      },
      billing: {
        currency: {
          find: jest.fn().mockResolvedValue([{ id: "rub" }]),
          findById: jest
            .fn()
            .mockResolvedValue({ id: "rub", slug: "rub", minorUnitDigits: 2 }),
        },
      },
    },
  };
  service.ecommerceProductCheckout = (props: any) =>
    new ProductCheckout(service).execute(props);
  const context = (data: any = {}) =>
    ({
      req: {
        param: (name: string) => (name === "id" ? "subject" : "product"),
        parseBody: async () => ({
          data: JSON.stringify({ provider: "dummy", ...data }),
        }),
      },
      json: (payload: any) => payload,
    }) as any;
  return { offer, service, context };
}
it("resolves one eligible Product-only offer and delegates an atomic graph with its currency", async () => {
  const f = fixture();
  await new Handler(f.service).execute(f.context(), undefined);
  expect(f.service.ecommerceModuleOrderCreate).toHaveBeenCalledWith(
    expect.objectContaining({
      subjectId: "subject",
      productId: "product",
      offerId: "offer-a",
      storeId: "store-a",
      billingModuleCurrencyId: "rub",
      quantity: 1,
    }),
  );
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledWith(
    expect.objectContaining({
      ecommerceModule: { orders: [{ id: "created-order" }] },
    }),
  );
});
it("checks out the open offer when the product also has a retired offer", async () => {
  const f = fixture();
  f.service.modules.ecommerce.storesToProducts.offersForProduct.mockResolvedValue(
    [
      { ...f.offer, id: "retired", settings: { closedForNewOrders: true } },
      f.offer,
    ],
  );
  await expect(
    new Handler(f.service).execute(
      f.context({ offerId: "retired" }),
      undefined,
    ),
  ).rejects.toThrow("Choose one available store offer");
  expect(f.service.ecommerceModuleOrderCreate).not.toHaveBeenCalled();
  await new Handler(f.service).execute(f.context(), undefined);
  expect(f.service.ecommerceModuleOrderCreate).toHaveBeenCalledWith(
    expect.objectContaining({ offerId: f.offer.id }),
  );
});
it("rejects ambiguous Product-only checkout before creating an Order", async () => {
  const f = fixture();
  f.service.modules.ecommerce.storesToProducts.offersForProduct.mockResolvedValue(
    [f.offer, { ...f.offer, id: "offer-b" }],
  );
  await expect(
    new Handler(f.service).execute(f.context(), undefined),
  ).rejects.toThrow("Choose one available store offer");
  expect(f.service.ecommerceModuleOrderCreate).not.toHaveBeenCalled();
});
it("honors an explicitly selected offer when several stores sell one Product", async () => {
  const f = fixture();
  f.service.modules.ecommerce.storesToProducts.offersForProduct.mockResolvedValue(
    [f.offer, { ...f.offer, id: "offer-b", storeId: "store-b" }],
  );
  await new Handler(f.service).execute(
    f.context({ offerId: "offer-b", quantity: 2 }),
    undefined,
  );
  expect(f.service.ecommerceModuleOrderCreate).toHaveBeenCalledWith(
    expect.objectContaining({
      offerId: "offer-b",
      storeId: "store-b",
      quantity: 2,
    }),
  );
});
it("sends incomplete delivery selection to the cart without creating an unusable checkout Order", async () => {
  const f = fixture();
  f.service.modules.ecommerce.storesToProducts.quote.mockResolvedValue({
    offerId: f.offer.id,
    productId: f.offer.productId,
    serviceOptions: [],
    charges: [],
    amount: null,
    currencyIds: ["rub"],
    issues: [
      {
        code: "delivery_required",
        offerId: f.offer.id,
        message: "Choose delivery",
      },
    ],
  });
  await expect(
    new Handler(f.service).execute(f.context(), undefined),
  ).rejects.toThrow("Complete the offer selection");
  expect(f.service.ecommerceModuleOrderCreate).not.toHaveBeenCalled();
});
it("requires an anonymous receipt email before creating the Order", async () => {
  const f = fixture();
  f.service.module.subjectsToIdentities.find.mockResolvedValue([]);
  await expect(
    new Handler(f.service).execute(f.context(), undefined),
  ).rejects.toThrow("Email is required");
  expect(f.service.ecommerceModuleOrderCreate).not.toHaveBeenCalled();
});
it("passes receipt email and provider to the owning checkout after offer creation", async () => {
  const f = fixture();
  await new Handler(f.service).execute(
    f.context({ provider: "stripe", email: "buyer@example.test" }),
    undefined,
  );
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledWith(
    expect.objectContaining({
      provider: "stripe",
      email: "buyer@example.test",
    }),
  );
});
it("permits Telegram Star checkout without a receipt Identity", async () => {
  const f = fixture();
  f.service.module.subjectsToIdentities.find.mockResolvedValue([]);
  await new Handler(f.service).execute(
    f.context({ provider: "telegram-star" }),
    undefined,
  );
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledTimes(1);
});

it("passes the confirmed purchase ID unchanged from HTTP to the Subject service", async () => {
  const f = fixture();
  const result = { billingModule: { invoices: [] } };
  f.service.ecommerceProductCheckout = jest.fn().mockResolvedValue(result);
  const data = { provider: "dummy", requestId: "buyer-confirmation:1" };

  const response = await new Handler(f.service).execute(
    f.context(data),
    undefined,
  );

  expect(f.service.ecommerceProductCheckout).toHaveBeenCalledWith({
    id: "subject",
    productId: "product",
    data,
  });
  expect(response).toEqual({ data: result });
});

it("re-quotes and creates exactly the configured item and services, then checks out only its new order", async () => {
  const f = fixture();
  const configured = {
    offerId: "offer-a",
    storeId: "store-a",
    quantity: 2,
    billingModule: { currency: { id: "rub" } },
    destination: {
      address: "City Street 10",
      region: "Area",
      coordinates: { latitude: 60, longitude: 30 },
    },
    services: [
      { offerId: "7341680e-08e1-4984-bc97-c8072d3d968a", quantity: 1 },
    ],
    expectedQuoteVersion: "terms-1",
    comment: "Call before delivery",
    email: "buyer@example.test",
  };
  await new Handler(f.service).execute(f.context(configured), undefined);
  expect(
    f.service.modules.ecommerce.storesToProducts.quote,
  ).toHaveBeenCalledWith({
    offerId: configured.offerId,
    quantity: configured.quantity,
    currencyId: "rub",
    destination: configured.destination,
    services: configured.services,
  });
  expect(f.service.ecommerceModuleOrderCreate).toHaveBeenCalledTimes(1);
  expect(f.service.ecommerceModuleOrderCreate).toHaveBeenCalledWith({
    subjectId: "subject",
    productId: "product",
    offerId: "offer-a",
    storeId: "store-a",
    quantity: 2,
    billingModuleCurrencyId: "rub",
    destination: configured.destination,
    services: configured.services,
    expectedQuoteVersion: "terms-1",
    comment: configured.comment,
  });
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledTimes(1);
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledWith(
    expect.objectContaining({
      ecommerceModule: { orders: [{ id: "created-order" }] },
      comment: configured.comment,
    }),
  );
});

it("rejects a stale product-page quote before creating or checking out any order", async () => {
  const f = fixture();
  await expect(
    new Handler(f.service).execute(
      f.context({ expectedQuoteVersion: "old-terms" }),
      undefined,
    ),
  ).rejects.toThrow("Offer terms changed");
  expect(f.service.ecommerceModuleOrderCreate).not.toHaveBeenCalled();
  expect(f.service.ecommerceOrderCheckout).not.toHaveBeenCalled();

  const result = { billingModule: { invoices: [{ id: "invoice" }] } };
  f.service.ecommerceOrderCheckout.mockResolvedValue(result);
  const response = await new Handler(f.service).execute(
    f.context({ expectedQuoteVersion: "terms-1" }),
    undefined,
  );

  expect(response).toEqual({ data: result });
  expect(f.service.ecommerceModuleOrderCreate).toHaveBeenCalledTimes(1);
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledTimes(1);
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledWith(
    expect.objectContaining({
      ecommerceModule: { orders: [{ id: "created-order" }] },
    }),
  );
});

it.each([
  { requestId: "" },
  { requestId: "x".repeat(129) },
  { requestId: 2 },
  { expectedQuoteVersion: 17 },
  {
    services: [
      { offerId: "7341680e-08e1-4984-bc97-c8072d3d968a", quantity: 0 },
    ],
  },
  {
    destination: {
      address: "Street",
      coordinates: { latitude: 200, longitude: 30 },
    },
  },
])(
  "rejects malformed configured purchases before quote or graph work",
  async (data) => {
    const f = fixture();
    await expect(
      new Handler(f.service).execute(f.context(data), undefined),
    ).rejects.toThrow("Invalid product purchase selection");
    expect(
      f.service.modules.ecommerce.storesToProducts.quote,
    ).not.toHaveBeenCalled();
    expect(f.service.ecommerceModuleOrderCreate).not.toHaveBeenCalled();
  },
);

it("preserves the same-offer cart duplicate guard and never checks out the existing cart as a fallback", async () => {
  const f = fixture();
  f.service.ecommerceModuleOrderCreate.mockRejectedValueOnce(
    new Error("Conflict error. Product is already in the cart"),
  );
  await expect(
    new Handler(f.service).execute(
      f.context({ expectedQuoteVersion: "terms-1" }),
      undefined,
    ),
  ).rejects.toThrow("Product is already in the cart");
  expect(f.service.ecommerceModuleOrderCreate).toHaveBeenCalledTimes(1);
  expect(f.service.ecommerceOrderCheckout).not.toHaveBeenCalled();

  const result = { billingModule: { invoices: [{ id: "invoice" }] } };
  f.service.ecommerceOrderCheckout.mockResolvedValue(result);
  const response = await new Handler(f.service).execute(
    f.context({ expectedQuoteVersion: "terms-1" }),
    undefined,
  );

  expect(response).toEqual({ data: result });
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledTimes(1);
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledWith(
    expect.objectContaining({
      ecommerceModule: { orders: [{ id: "created-order" }] },
    }),
  );
});

it("rejects a disabled provider before creating any cart graph and allows a corrected retry", async () => {
  const f = fixture();
  f.service.modules.ecommerce.order.paymentIntent.isProviderAllowed.mockReturnValueOnce(
    false,
  );
  await expect(
    new Handler(f.service).execute(
      f.context({ provider: "disabled" }),
      undefined,
    ),
  ).rejects.toThrow("payment provider is unavailable");
  expect(f.service.ecommerceModuleOrderCreate).not.toHaveBeenCalled();
  expect(f.service.ecommerceOrderCheckout).not.toHaveBeenCalled();

  const result = { billingModule: { invoices: [{ id: "invoice" }] } };
  f.service.ecommerceOrderCheckout.mockResolvedValue(result);
  const response = await new Handler(f.service).execute(
    f.context({ provider: "stripe" }),
    undefined,
  );

  expect(response).toEqual({ data: result });
  expect(f.service.ecommerceModuleOrderCreate).toHaveBeenCalledTimes(1);
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledTimes(1);
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledWith(
    expect.objectContaining({
      provider: "stripe",
      ecommerceModule: { orders: [{ id: "created-order" }] },
    }),
  );
});

it("rejects incompatible provider/currency precision before creating any order", async () => {
  const f = fixture();
  f.service.modules.billing.currency.findById.mockResolvedValueOnce({
    id: "rub",
    slug: "custom",
    minorUnitDigits: 8,
  });
  await expect(
    new Handler(f.service).execute(
      f.context({ provider: "stripe" }),
      undefined,
    ),
  ).rejects.toThrow("two decimal places");
  expect(f.service.ecommerceModuleOrderCreate).not.toHaveBeenCalled();
  expect(f.service.ecommerceOrderCheckout).not.toHaveBeenCalled();

  const result = { billingModule: { invoices: [{ id: "invoice" }] } };
  f.service.ecommerceOrderCheckout.mockResolvedValue(result);
  const response = await new Handler(f.service).execute(
    f.context({ provider: "stripe" }),
    undefined,
  );

  expect(response).toEqual({ data: result });
  expect(f.service.ecommerceModuleOrderCreate).toHaveBeenCalledTimes(1);
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledTimes(1);
  expect(f.service.ecommerceOrderCheckout).toHaveBeenCalledWith(
    expect.objectContaining({
      provider: "stripe",
      ecommerceModule: { orders: [{ id: "created-order" }] },
    }),
  );
});
