/**
 * BDD Suite: wallet subscription updates.
 * Given a browser listening for revalidation
 * When it requests payment options twice and prepares a payment
 * Then only the payment preparation sends an update.
 */
import { Hono } from "hono";
import { randomUUID } from "node:crypto";
import { websocketManager } from "@sps/backend-utils";
import { Middleware as RevalidationMiddleware } from "@sps/revalidation";
import type { Service } from "@sps/rbac/models/subject/backend/app/api/src/lib/service";
import {
  CheckoutWalletOptions,
  PrepareWalletPayment,
} from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/billing-module/accounts";
import * as Payments from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/billing/accounts/orders";

it("publishes the accepted preparation path without broadcasting private reads", async () => {
  const notifications: unknown[] = [];
  const service = {} as Service;
  const options = new CheckoutWalletOptions(service);
  const prepare = new PrepareWalletPayment(service);
  const currencyId = randomUUID(),
    orderId = randomUUID(),
    walletId = randomUUID(),
    id = randomUUID();
  const intent = randomUUID();
  // Only the settlement provider is controlled in this transport test.
  jest
    .spyOn(Payments.CheckoutWalletOptions.prototype, "execute")
    .mockResolvedValue(null);
  jest
    .spyOn(Payments.PrepareWalletPayment.prototype, "execute")
    .mockResolvedValue({
      paymentIntentId: intent,
      walletId,
      orderId,
      currencyId,
      netCredit: "10",
      totalDebit: "10",
      fees: [],
      amount: "10",
      storeId: randomUUID(),
      storeTitle: "Shop",
      expiresAt: new Date().toISOString(),
    });
  const app = new Hono();
  app.use(new RevalidationMiddleware().init());
  app.get(
    "/api/rbac/subjects/:id/ecommerce-module/orders/:orderId/wallet-options",
    (c) => options.execute(c),
  );
  app.post(
    "/api/rbac/subjects/:id/billing-module/wallets/:walletId/orders/:orderId/payments/prepare",
    (c) => prepare.execute(c),
  );
  const subject = `/api/rbac/subjects/${id}`;
  const path = `${subject}/billing-module/wallets/${walletId}/orders/${orderId}/payments/prepare`;
  websocketManager.addClient("wallet-accounts-test", {
    readyState: 1,
    send: (message: string) => notifications.push(JSON.parse(message)),
  });
  try {
    for (let i = 0; i < 2; i++) {
      const read = await app.request(
        `${subject}/ecommerce-module/orders/${orderId}/wallet-options?currencyId=${currencyId}`,
      );
      expect(read.status).toBe(200);
      expect(read.headers.get("Cache-Control")).toContain("no-store");
      expect(notifications).toEqual([]);
    }
    const response = await app.request(path, {
      method: "POST",
      body: JSON.stringify({ currencyId }),
      headers: { "Content-Type": "application/json" },
    });
    expect(await response.json()).toMatchObject({
      data: { paymentIntentId: intent },
    });
    expect(notifications).toEqual([
      expect.objectContaining({ slug: "revalidation", payload: path }),
    ]);
  } finally {
    websocketManager.removeClient("wallet-accounts-test");
    jest.restoreAllMocks();
  }
});
