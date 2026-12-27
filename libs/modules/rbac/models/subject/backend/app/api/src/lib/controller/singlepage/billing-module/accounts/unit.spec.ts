/**
 * BDD Suite: independent Startup wallet extensions.
 * Given a project which disables confirmation
 * When a customer opens history after a framework update and tries to transfer
 * Then the customer receives the new history response and the project's refusal.
 */
import { Hono } from "hono";
import { randomUUID } from "node:crypto";
import type { Service } from "../../../../service";
import * as Actions from "../../../startup/billing-module/accounts";
import { StoreWalletHistory } from "../../../../service/singlepage/billing/accounts";
import { ConfirmStoreWalletTransfer } from "../../../../service/startup/billing/accounts/orders/bank";
import { Wallets } from "../../../../service/startup/billing/accounts";

const subjectId = randomUUID(),
  storeId = randomUUID(),
  walletId = randomUUID();
const path =
  "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId";
const url = `/${subjectId}/ecommerce-module/stores/${storeId}/billing-module/wallets/${walletId}`;
afterEach(() => jest.restoreAllMocks());

it("preserves the project restriction when Singlepage updates the statement", async () => {
  const service = {} as Service;
  const history = new Actions.StoreWalletHistory(service);
  const confirm = new Actions.ConfirmStoreWalletTransfer(service);
  const app = new Hono()
    .get(path + "/history", (c) => history.execute(c))
    .post(path + "/transfers/confirm", (c) => confirm.execute(c));
  // Simulate one project extension and two revisions of the inherited service.
  jest
    .spyOn(ConfirmStoreWalletTransfer.prototype, "execute")
    .mockRejectedValue(
      new Error("Permission error. Treasury approval required"),
    );
  const framework = jest.spyOn(StoreWalletHistory.prototype, "execute");
  for (const nextCursor of [null, randomUUID()]) {
    framework.mockResolvedValue({ items: [], nextCursor });
    const result = await app.request(url + "/history");
    expect(await result.json()).toEqual({ data: { items: [], nextCursor } });
    const refusal = await app.request(url + "/transfers/confirm", {
      method: "POST",
      body: JSON.stringify({ quoteId: randomUUID(), operationKey: "retry" }),
    });
    expect(refusal.status).toBe(403);
    expect(await refusal.text()).toContain("Treasury approval required");
  }
});

it("retains a service failure for diagnostics and returns only a public error", async () => {
  const internal = new Error("Unreachable wallet service");
  jest.spyOn(Wallets.prototype, "execute").mockRejectedValue(internal);
  const handler = new Actions.Wallets({} as Service);
  const app = new Hono();
  let original: unknown;
  app.onError((error, context) => {
    original = error.cause;
    return context.text(error.message, 500);
  });
  app.get("/:id/billing-module/wallets", (context) => handler.execute(context));
  const result = await app.request("/" + subjectId + "/billing-module/wallets");
  expect(original).toBe(internal);
  expect(await result.text()).toBe("Wallet operation unavailable");
});
