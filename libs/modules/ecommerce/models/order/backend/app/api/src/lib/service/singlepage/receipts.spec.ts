import { OrderReceipts } from "./receipts";
import type { Service } from "./index";
import type { IOrderWorkPayment } from "@sps/ecommerce/models/order/sdk/model";

it("renders a paid order with the project's receipt template and the settled price and currency", async () => {
  const template = {
    id: "background",
    variant: "generate-template-ecommerce-order-receipt-branded",
    width: 1080,
    height: 1440,
  };
  const currency = { id: "rub", symbol: "₽" };
  const product = {
    id: "strategy",
    type: "one_off",
    title: { ru: "Стратегия" },
  };
  const line = { productId: product.id, quantity: 2 };
  const rub = { billingModuleCurrencyId: currency.id };
  const file = {
    find: jest.fn().mockResolvedValue([template]),
    renderOrderReceipt: jest.fn().mockResolvedValue(new Uint8Array([1])),
  };
  const order = {
    findById: jest.fn().mockResolvedValue({
      id: "order",
      fulfillmentWork: { expertArchive: [] },
    }),
    module: {
      ordersToProducts: { findSelection: jest.fn().mockResolvedValue([line]) },
      ordersToBillingModuleCurrencies: {
        find: jest
          .fn()
          .mockResolvedValue([{ billingModuleCurrencyId: "eur" }, rub]),
      },
      product: { find: jest.fn().mockResolvedValue([product]) },
    },
    modules: {
      fileStorage: { file },
      billing: { currency: { find: jest.fn().mockResolvedValue([currency]) } },
    },
  };
  const receipts = new OrderReceipts(order as unknown as Service);
  const image = await receipts.forPayment({
    orderId: "order",
    price: "50.25000000",
    currencyId: currency.id,
  } as IOrderWorkPayment);
  expect(file.renderOrderReceipt).toHaveBeenCalledWith({
    variant: template.variant,
    width: 1080,
    height: 1440,
    fileStorage: { file: template },
    ecommerce: {
      order: {
        id: "order",
        checkoutAttributesByCurrency: { amount: 50.25, type: "one_off" },
        ordersToProducts: [{ ...line, product }],
        ordersToBillingModuleCurrencies: [
          { ...rub, billingModuleCurrency: currency },
        ],
      },
    },
  });
  expect(image).toMatchObject({
    name: "receipt-order.png",
    mimeType: "image/png",
  });
});
