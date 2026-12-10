import { Hono } from "hono";
import { READ_ONLY_OPERATION_CONTEXT_KEY } from "@sps/shared-utils";
import type { Service } from "../../../service";
import { Handler } from "./accounts";

const id = "b61d691e-78ff-491c-8a17-80da98a22dfa";
const currencyId = "5c37701c-e5e2-4395-a9f0-56a2692e0c29";

it("marks repeated account reads as read-only and leaves explicit payment preparation visible to mutation middleware", async () => {
  const marked: boolean[] = [];
  const executed: string[] = [];
  const accounts = {
    execute: async (
      _actor: string,
      _token: string,
      command: { operation: string },
    ) => {
      executed.push(command.operation);
      return {};
    },
  };
  const handler = new Handler({
    walletAccounts: accounts,
  } as unknown as Service);
  const app = new Hono<{
    Variables: Record<typeof READ_ONLY_OPERATION_CONTEXT_KEY, boolean>;
  }>();
  app.use(async (ctx, next) => {
    await next();
    marked.push(ctx.get(READ_ONLY_OPERATION_CONTEXT_KEY) === true);
  });
  app.post("/:id/billing-module/accounts", (ctx) => handler.execute(ctx));
  const read = { operation: "checkoutOptions", orderId: id, currencyId };
  const prepare = { ...read, operation: "preparePayment", walletId: id };
  for (const data of [
    read,
    read,
    { operation: "orderPayments", orderId: id },
    { operation: "storeWallets", storeId: id },
    prepare,
  ]) {
    const response = await app.request("/" + id + "/billing-module/accounts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer session",
      },
      body: JSON.stringify({ data }),
    });
    expect(response.status).toBe(200);
  }
  expect(executed).toEqual([
    "checkoutOptions",
    "checkoutOptions",
    "orderPayments",
    "storeWallets",
    "preparePayment",
  ]);
  expect(marked).toEqual([true, true, true, true, false]);
});

it("retains the internal failure for diagnostics while returning the public error message", async () => {
  const internal = new Error("Unreachable wallet service");
  const handler = new Handler({
    walletAccounts: {
      read: async () => {
        throw internal;
      },
    },
  } as unknown as Service);
  const app = new Hono();
  let original: unknown;
  app.onError((error, context) => {
    original = error.cause;
    return context.text(error.message, 500);
  });
  app.get("/:id/billing-module/accounts", (context) =>
    handler.execute(context),
  );
  const result = await app.request("/" + id + "/billing-module/accounts");
  expect(original).toBe(internal);
  expect(await result.text()).toBe("Wallet operation unavailable");
});
