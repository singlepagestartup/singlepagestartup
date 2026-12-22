import { Hono } from "hono";
import { websocketManager } from "@sps/backend-utils";
import { Middleware as RevalidationMiddleware } from "@sps/revalidation";
import type { Service } from "../../../../service";
import { Handler } from "./index";

const id = "b61d691e-78ff-491c-8a17-80da98a22dfa";
const currencyId = "5c37701c-e5e2-4395-a9f0-56a2692e0c29";

it("marks repeated account reads as read-only and leaves explicit payment preparation visible to mutation middleware", async () => {
  const notifications: unknown[] = [];
  let execution = 0;
  const accounts = {
    execute: async (
      _actor: string,
      _token: string,
      command: { operation: string },
    ) => {
      return { operation: command.operation, execution: ++execution };
    },
  };
  const handler = new Handler({
    walletAccounts: accounts,
  } as unknown as Service);
  const app = new Hono();
  app.use(new RevalidationMiddleware().init());
  app.post("/api/rbac/subjects/:id/billing-module/accounts", (ctx) =>
    handler.execute(ctx),
  );
  const path = `/api/rbac/subjects/${id}/billing-module/accounts`;
  const read = { operation: "checkoutOptions", orderId: id, currencyId };
  const prepare = { ...read, operation: "preparePayment", walletId: id };
  websocketManager.addClient("wallet-accounts-test", {
    readyState: 1,
    send: (message: string) => notifications.push(JSON.parse(message)),
  });
  try {
    for (const [index, { data, notificationCount }] of [
      { data: read, notificationCount: 0 },
      { data: read, notificationCount: 0 },
      { data: { operation: "orderPayments", orderId: id }, notificationCount: 0 },
      { data: { operation: "storeWallets", storeId: id }, notificationCount: 0 },
      { data: prepare, notificationCount: 1 },
    ].entries()) {
      const response = await app.request(path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer session",
        },
        body: JSON.stringify({ data }),
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        data: { operation: data.operation, execution: index + 1 },
      });
      expect(notifications).toHaveLength(notificationCount);
    }
    expect(notifications).toEqual([
      expect.objectContaining({ slug: "revalidation", payload: path }),
    ]);
  } finally {
    websocketManager.removeClient("wallet-accounts-test");
  }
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
