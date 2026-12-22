import { inflateSync } from "node:zlib";
import { createAppAssembly } from "@sps/shared-backend-api";
import { createService as createFiles } from "@sps/file-storage/models/file/backend/app/api/src/lib/bootstrap";
import { OrderReceipts } from "./receipts";
import type { Service } from "./index";
import type { IOrderWorkPayment } from "@sps/ecommerce/models/order/sdk/model";

jest.mock("@sps/backend-utils", () => ({
  ...jest.requireActual("@sps/backend-utils"),
  fetchOutboundUrl: (url: string) => mockRender(url),
}));

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB1kAAAAASUVORK5CYII=",
  "base64",
);
const requests: URL[] = [];
function mockRender(url: string) {
  requests.push(new URL(url));
  return new Response(new Uint8Array(png), {
    headers: { "content-type": "image/png" },
  });
}

/**
 * Given a project template and two accepted currencies
 * When a settlement in RUB generates a receipt
 * Then the renderer receives only the settled price and public line details.
 */
it("sends the project template and settled currency to the receipt renderer and returns its PNG", async () => {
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
  const file = createFiles(createAppAssembly());
  jest
    .spyOn(file, "find")
    .mockResolvedValue([template] as unknown as Awaited<
      ReturnType<typeof file.find>
    >);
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
  expect(requests).toHaveLength(1);
  const [{ pathname, searchParams }] = requests;
  expect(pathname).toBe("/api/image-generator/image.png");
  expect(searchParams.get("variant")).toBe(template.variant);
  expect(searchParams.get("width")).toBe("1080");
  expect(searchParams.get("height")).toBe("1440");
  const encoded = searchParams.get("data")!;
  const payload = JSON.parse(
    inflateSync(Buffer.from(encoded, "base64")).toString(),
  );
  expect(payload).toEqual({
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
  expect(image).toEqual({
    bytes: new Uint8Array(png),
    name: "receipt-order.png",
    mimeType: "image/png",
  });
});
