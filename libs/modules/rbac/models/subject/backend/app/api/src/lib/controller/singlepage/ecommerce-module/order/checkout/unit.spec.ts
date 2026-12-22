/**
 * BDD Suite: submitting an order selection
 * Given a customer with two carts
 * When a checkout form is submitted
 * Then invalid input creates no checkout and the complete selection shares one payment session.
 * The API integration suite exercises ownership, stale selections, invoices and stock on PostgreSQL.
 */
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { Handler } from "./index";
import type { Service } from "../../../../../service";
import type { ICheckoutOrderSelection } from "@sps/rbac/models/subject/sdk/model";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "test-key",
}));

function buyerCheckout() {
  const subjectId = randomUUID();
  const carts = [{ id: randomUUID() }, { id: randomUUID() }];
  const identities = new Map<string, string>();
  const approved: {
    id: string;
    email: string;
    comment?: string;
    orders: ICheckoutOrderSelection[];
  }[] = [];
  const service = {
    findById: async ({id}:{id:string}) => id === subjectId ? {id} : null,
    module: {
      subjectsToEcommerceModuleOrders: {
        find: async () =>
          carts.map(({ id }) => ({ subjectId, ecommerceModuleOrderId: id })),
      },
    },
    modules: { ecommerce: { order: { find: async () => carts } } },
    async deanonymize({ id, email }: { id: string; email: string }) {
      identities.set(id, email);
    },
    async ecommerceOrderCheckout({
      id,
      email,
      comment,
      provider,
      ecommerceModule,
    }: {
      id: string;
      email: string;
      comment?: string;
      provider: string;
      ecommerceModule: { orders: ICheckoutOrderSelection[] };
    }) {
      approved.push({ id, email, comment, orders: ecommerceModule.orders });
      return { provider, checkoutUrl: "https://example.test/pay" };
    },
  };
  const handler = new Handler(service as unknown as Service);
  const app = new Hono();
  app.post("/:id/checkout", (c, next) => handler.execute(c, next));
  async function submit(data: string | File) {
    const form = new FormData();
    form.set("data", data);
    return app.request("/" + subjectId + "/checkout", {
      method: "POST",
      body: form,
    });
  }
  return { subjectId, carts, identities, approved, submit };
}

it("rejects a file in place of the checkout form data", async () => {
  const { submit, identities, approved } = buyerCheckout();
  const response = await submit(
    new File(["{}"], "checkout.json", { type: "application/json" }),
  );
  expect(response.status).toBe(400);
  expect(await response.text()).toContain("Invalid body");
  expect(identities.size).toBe(0);
  expect(approved).toEqual([]);
});

it("rejects a malformed order ID without registering the buyer", async () => {
  const { submit, identities, approved } = buyerCheckout();
  const response = await submit(
    JSON.stringify({
      provider: "dummy",
      email: "owner@example.test",
      ecommerceModule: { orders: [{ id: "invalid-id" }] },
    }),
  );
  expect(response.status).toBe(400);
  expect(await response.text()).toContain("UUID");
  expect(identities.size).toBe(0);
  expect(approved).toEqual([]);
});

it("opens a single checkout for both orders with the buyer's note and account", async () => {
  const { submit, subjectId, carts, identities, approved } = buyerCheckout();
  const email = "user@example.test";
  const response = await submit(
    JSON.stringify({
      provider: "stripe",
      email,
      comment: "checkout note",
      ecommerceModule: { orders: carts },
    }),
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    data: { provider: "stripe", checkoutUrl: "https://example.test/pay" },
  });
  expect(identities.get(subjectId)).toBe(email);
  expect(approved).toEqual([
    { id: subjectId, email, comment: "checkout note", orders: carts },
  ]);
});
