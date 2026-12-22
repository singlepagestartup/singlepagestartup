import {
  configureRecordAccess,
  registerRecordRoute,
} from "@sps/shared-backend-api";
import { route } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { Hono } from "hono";
import { READ_ONLY_OPERATION_CONTEXT_KEY } from "@sps/shared-utils";
import { Handler } from "./index";

const quote = jest.fn();
const uuid = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";
let readOnly: unknown;
registerRecordRoute(route);
configureRecordAccess({
  visibility: async () => () => undefined,
  create: jest.fn(),
  remove: jest.fn(),
});
const app = new Hono<{
  Variables: Record<typeof READ_ONLY_OPERATION_CONTEXT_KEY, boolean>;
}>();
app.use(async (c, next) => {
  await next();
  readOnly = c.get(READ_ONLY_OPERATION_CONTEXT_KEY);
});
app.post("/:uuid/quote", (c) =>
  new Handler({ quote, repository: {} } as any).execute(c),
);
beforeEach(() => {
  quote.mockReset().mockResolvedValue({ amount: "10.00" });
  readOnly = undefined;
});

it("accepts and strips legacy pickup-point data before invoking the quote service", async () => {
  const response = await app.request(`/${uuid}/quote`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      quantity: 1,
      currencyId: uuid,
      destination: {
        address: "Shipping address",
        pickupPointId: "retired-point",
      },
    }),
  });
  expect(response.status).toBe(200);
  expect(readOnly).toBe(true);
  expect(await response.json()).toEqual({ data: { amount: "10.00" } });
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(quote.mock.calls[0][0].destination.address).toBe("Shipping address");
  expect(quote.mock.calls[0][0].destination).not.toHaveProperty(
    "pickupPointId",
  );
});

it("keeps destination validation strict for unsupported fields", async () => {
  const response = await app.request(`/${uuid}/quote`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      quantity: 1,
      currencyId: uuid,
      destination: { collectionStoreId: "buyer-supplied-store" },
    }),
  });
  expect(response.status).toBe(400);
  expect(quote).not.toHaveBeenCalled();
});

it.each([
  { lineId: "private-line" },
  { services: [{ offerId: uuid, quantity: 1, lineId: "private-line" }] },
])(
  "rejects private cart IDs supplied to the public SDK at the HTTP boundary",
  async (extra) => {
    const { action } =
      await import("@sps/ecommerce/relations/stores-to-products/sdk/server/src/lib/singlepage/quote");
    const transport = jest
      .spyOn(global, "fetch")
      .mockImplementation((url, options) => {
        const path = new URL(String(url)).pathname;
        return Promise.resolve(
          app.request(path.slice(path.lastIndexOf("/" + uuid)), options),
        );
      });
    try {
      await expect(
        action({
          host: "http://api.test",
          data: { offerId: uuid, currencyId: uuid, quantity: 1, ...extra },
        }),
      ).rejects.toThrow();
      expect(transport).toHaveBeenCalledTimes(1);
      expect(quote).not.toHaveBeenCalled();
    } finally {
      transport.mockRestore();
    }
  },
);
