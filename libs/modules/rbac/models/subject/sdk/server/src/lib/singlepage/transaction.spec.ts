/**
 * BDD Suite: independent permissions on the server.
 * Given a customer with a plan and an existing payment
 * When the customer confirms the payment
 * Then the SDK uses both resource IDs in the route and propagates denials.
 */
import { randomUUID } from "node:crypto";
import { api } from "@sps/rbac/models/subject/sdk/server";
jest.mock("server-only", () => ({}), { virtual: true });
afterEach(() => jest.restoreAllMocks());
it("keeps both IDs out of the body and never caches another user's statement", async () => {
  const id = randomUUID(),
    planId = randomUUID(),
    transactionId = randomUUID();
  const props = { id, options: { headers: { Authorization: "Bearer owner" } } };
  const path = "/api/rbac/subjects/" + id + "/billing-module/transactions";
  const part = { key: "confirm", amount: "40", complete: true };
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    expect(init?.cache).toBe("no-store");
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer owner",
    );
    if (init?.method === "POST") {
      expect(url.pathname).toBe(
        path + "/plans/" + planId + "/fulfilments/" + transactionId,
      );
      expect(JSON.parse(String(init.body))).toEqual(part);
      return new Response(JSON.stringify({ data: { transactionId } }));
    }
    expect(url.pathname).toBe(path);
    return new Response(JSON.stringify({ message: "Forbidden" }), {
      status: 403,
    });
  });
  expect(
    await api.billingModuleTransactionFindByIdPlanFulfil({
      ...props,
      billingModuleTransactionId: planId,
      billingModuleSourceTransactionId: transactionId,
      data: part,
    }),
  ).toEqual({ transactionId });
  await expect(api.billingModuleTransactionFind(props)).rejects.toMatchObject({
    status: 403,
  });
});
