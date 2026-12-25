/**
 * Given a client watching wallet accounts,
 * when it repeats a checkout query and then prepares payment,
 * only the payment request should notify the client.
 */
import { Hono } from "hono";
import { websocketManager } from "@sps/backend-utils";
import { Middleware as RevalidationMiddleware } from "@sps/revalidation";
import type { Service } from "@sps/rbac/models/subject/backend/app/api/src/lib/service";
import { Handler } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/billing-module/accounts";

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
      {
        data: { operation: "orderPayments", orderId: id },
        notificationCount: 0,
      },
      {
        data: { operation: "storeWallets", storeId: id },
        notificationCount: 0,
      },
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
