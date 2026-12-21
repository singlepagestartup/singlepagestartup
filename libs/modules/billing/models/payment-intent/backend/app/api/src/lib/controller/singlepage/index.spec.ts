import { Hono } from "hono";
import { RBAC_PRIVILEGED_CONTEXT_KEY } from "@sps/shared-utils";
import { Configuration } from "../../configuration";
import type { Service } from "../../service";
import { Service as CheckoutDispatch } from "../../service/singlepage/checkout-dispatch";
import { Controller } from ".";

const publicRow = {
  id: "4858dd96-7a78-4282-8135-fc3be88442f0",
  createdAt: new Date("2026-05-10T00:46:04.443Z"),
  updatedAt: new Date("2026-05-10T00:46:04.443Z"),
  variant: "default",
  amount: 10,
  status: "requires_payment_method",
  interval: null,
  type: "one_off",
};

const checkout = {
  checkoutProvider: "stripe",
  checkoutCurrencyId: "4858dd96-7a78-4282-8135-fc3be88442f1",
  checkoutMetadata: { customer: "private" },
  checkoutDispatchState: "dispatching",
  checkoutDispatchStartedAt: publicRow.createdAt,
};

const legacyCheckout = {
  checkoutProvider: null,
  checkoutCurrencyId: null,
  checkoutMetadata: null,
  checkoutDispatchState: "legacy",
  checkoutDispatchStartedAt: null,
};

describe("Given a payment intent with private checkout fields", () => {
  it.each([false, true])(
    "returns only the public row regardless of operator credential (%s)",
    async (privileged) => {
      for (const fields of [checkout, legacyCheckout]) {
        const service = {
          findById: jest.fn().mockResolvedValue({ ...publicRow, ...fields }),
          repository: { configuration: new Configuration().getConfiguration() },
        } as unknown as Service;
        const controller = new Controller(service);
        const app = new Hono<{ Variables: Record<string, unknown> }>();
        app.use("*", async (context, next) => {
          context.set(RBAC_PRIVILEGED_CONTEXT_KEY, privileged);
          await next();
        });
        app.get("/:uuid", controller.findById.bind(controller));
        const response = await app.request(`/${publicRow.id}`);
        expect(response.status).toEqual(200);
        expect(await response.json()).toEqual({
          data: JSON.parse(
            JSON.stringify({
              ...publicRow,
              checkoutCurrencyId: fields.checkoutCurrencyId,
            }),
          ),
        });
      }
    },
  );

  it("keeps the selected currency server managed when the visible row is edited", () => {
    const dispatch = new CheckoutDispatch({ consumeFirstByField: jest.fn() });
    const row = { ...publicRow, ...checkout };
    expect(
      dispatch.writableData(
        { checkoutCurrencyId: row.checkoutCurrencyId, status: "succeeded" },
        row,
      ),
    ).toEqual({ status: "succeeded" });
    expect(() =>
      dispatch.writableData(
        { checkoutCurrencyId: legacyCheckout.checkoutCurrencyId },
        row,
      ),
    ).toThrow("Checkout dispatch fields are server managed");
  });
});
