/**
 * @jest-environment jsdom
 *
 * BDD Suite: wallet readers during a session change.
 * Given two customers viewing the same store and a customer with a pending transfer
 * When a transfer posts or access is revoked before a notification arrives
 * Then the active reader refreshes and a forbidden balance never survives a remount.
 */
import { createElement, type PropsWithChildren } from "react";
import { renderHook, waitFor, cleanup, act } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { api, queryClient } from "@sps/rbac/models/subject/sdk/client";
import { clientHost, route } from "@sps/rbac/models/subject/sdk/model";

jest.mock("server-only", () => ({}), { virtual: true });

const id = crypto.randomUUID(),
  other = crypto.randomUUID(),
  storeId = crypto.randomUUID(),
  walletId = crypto.randomUUID();
const path = (actor: string) =>
  route +
  "/" +
  actor +
  "/ecommerce-module/stores/" +
  storeId +
  "/billing-module/wallets";
const options = { headers: { Authorization: "Bearer current" } };
const wrapper = ({ children }: PropsWithChildren) =>
  createElement(QueryClientProvider, { client: queryClient }, children);
const view = (actor: string) =>
  api.ecommerceModuleStoreFindByIdBillingModuleWalletFind({
    id: actor,
    ecommerceModuleStoreId: storeId,
    options,
  });
const json = (data: unknown) => new Response(JSON.stringify({ data }));
const confirm = () =>
  api.ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferConfirm({
    id,
    options,
    ecommerceModuleStoreId: storeId,
    billingModuleWalletId: walletId,
    data: {
      quoteId: crypto.randomUUID(),
      operationKey: "retry",
    },
  });

afterEach(() => {
  cleanup();
  queryClient.clear();
  jest.restoreAllMocks();
});

it("refreshes the debit after confirmation and clears a stale amount on a forbidden retry", async () => {
  let balance = "100",
    allowed = true;
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const target = new URL(String(input));
    if (
      target.origin !== new URL(clientHost).origin ||
      new Headers(init?.headers).get("Authorization") !== "Bearer current"
    )
      throw new Error("Missing session or public origin");
    if (!allowed)
      return new Response(JSON.stringify({ message: "Access revoked" }), {
        status: 403,
      });
    if (target.pathname === path(id) && init?.method === "GET")
      return json([{ id: walletId, balances: [{ available: balance }] }]);
    if (
      target.pathname === path(id) + "/" + walletId + "/transfers/confirm" &&
      init?.method === "POST"
    ) {
      balance = "80";
      return json({ receiptId: "paid" });
    }
    throw new Error("Unexpected URL " + target.pathname);
  });
  const { result, rerender } = renderHook((actor: string) => view(actor), {
    wrapper,
    initialProps: id,
  });
  const visible = () => result.current.data?.[0]?.balances[0]?.available;
  await waitFor(() => expect(visible()).toBe("100"));
  await act(async () => {
    expect(await confirm()).toEqual({ receiptId: "paid" });
  });
  await waitFor(() => expect(visible()).toBe("80"));
  allowed = false;
  await act(async () => {
    await expect(confirm()).rejects.toMatchObject({ status: 403 });
  });
  await waitFor(() => expect(visible()).toBeUndefined());
  rerender(other);
  expect(visible()).toBeUndefined();
  await waitFor(() => expect(result.current.isError).toBe(true));
  rerender(id);
  expect(visible()).toBeUndefined();
});

it("re-reads a purchase after renewal is stopped without changing another buyer's order", async () => {
  const orderId = crypto.randomUUID();
  const own = route + "/" + id + "/ecommerce-module/orders/" + orderId;
  const otherPath = route + "/" + other + "/ecommerce-module/orders/" + orderId;
  let active = true;
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const { pathname } = new URL(String(input));
    if (
      pathname === own + "/subscription-renewal/cancel" &&
      init?.method === "POST"
    ) {
      active = false;
      return json({ orderId });
    }
    if (
      (pathname === own + "/payments" ||
        pathname === otherPath + "/payments") &&
      init?.method === "GET"
    ) {
      return json([{ amount: "1", purpose: active ? "purchase" : "canceled" }]);
    }
    throw new Error("Unexpected order request " + pathname);
  });
  const { result } = renderHook(
    () =>
      [id, other].map((actor) =>
        api.ecommerceModuleOrderFindByIdPaymentFind({
          id: actor,
          ecommerceModuleOrderId: orderId,
          options,
        }),
      ),
    { wrapper },
  );
  const states = () => result.current.map((row) => row.data?.[0]?.purpose);
  await waitFor(() => expect(states()).toEqual(["purchase", "purchase"]));
  await act(async () => {
    await api.ecommerceModuleOrderFindByIdSubscriptionRenewalCancel({
      id,
      options,
      ecommerceModuleOrderId: orderId,
    });
  });
  await waitFor(() => expect(states()).toEqual(["canceled", "purchase"]));
});
