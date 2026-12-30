/**
 * @jest-environment jsdom
 *
 * BDD Suite: a private statement in the browser.
 * Given an authenticated customer with a cached plan
 * When they record a fact and subsequently lose the session
 * Then the reader refreshes and never shows the prior statement to the next user.
 */
import { createElement, type PropsWithChildren } from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { api, queryClient } from "@sps/rbac/models/subject/sdk/client";
import { clientHost, route } from "@sps/rbac/models/subject/sdk/model";
jest.mock("server-only", () => ({}), { virtual: true });
afterEach(() => {
  cleanup();
  queryClient.clear();
  jest.restoreAllMocks();
});

it("refreshes the statement at the public origin and clears it on denial", async () => {
  const id = crypto.randomUUID(),
    transactionId = crypto.randomUUID(),
    currencyId = crypto.randomUUID();
  const props = { id, options: { headers: { Authorization: "Bearer owner" } } };
  const path = route + "/" + id + "/billing-module/transactions";
  let count = 0,
    allowed = true;
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const target = new URL(String(input));
    expect(target.origin).toBe(new URL(clientHost).origin);
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer owner",
    );
    if (!allowed)
      return new Response(JSON.stringify({ message: "Denied" }), {
        status: 403,
      });
    if (target.pathname === path && init?.method === "GET") {
      expect(target.searchParams.get("timeZone")).toBe(
        Intl.DateTimeFormat().resolvedOptions().timeZone,
      );
      return new Response(
        JSON.stringify({ data: { items: [], count, totals: [] } }),
      );
    }
    if (target.pathname === path && init?.method === "POST") {
      expect(JSON.parse(String(init.body))).toMatchObject({
        state: "recorded",
        amount: "60",
      });
      count++;
      return new Response(JSON.stringify({ data: { transactionId } }));
    }
    throw new Error("Unexpected route");
  });
  const { result } = renderHook(() => api.billingModuleTransactionFind(props), {
    wrapper: ({ children }: PropsWithChildren) =>
      createElement(QueryClientProvider, { client: queryClient }, children),
  });
  const submit = () =>
    api.billingModuleTransactionCreate({
      ...props,
      data: {
        currencyId,
        state: "recorded",
        key: "statement",
        eventAt: "2026-12-12T09:30:00.000Z",
        amount: "60",
        direction: "expense",
        purpose: "Travel",
      },
    });
  await waitFor(() => expect(result.current.data?.count).toBe(0));
  await act(async () => {
    expect(await submit()).toEqual({ transactionId });
  });
  await waitFor(() => expect(result.current.data?.count).toBe(1));
  allowed = false;
  await act(async () => {
    await expect(submit()).rejects.toMatchObject({ status: 403 });
  });
  await waitFor(() => expect(result.current.data).toBeUndefined());
});

it("keeps local delay calculations separate when the viewer changes time zones", async () => {
  const id = crypto.randomUUID();
  const planId = crypto.randomUUID();
  const received: string[] = [];
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const timeZone = new URL(String(input)).searchParams.get("timeZone")!;
    received.push(timeZone);
    const plan = {
      id: planId,
      state: "done",
      eventAt: "2026-12-09T20:55:00.000Z",
      delayDays: timeZone === "Europe/Moscow" ? 1 : 0,
    };
    return new Response(
      JSON.stringify({ data: { items: [plan], count: 1, totals: [] } }),
    );
  });
  const { result, rerender } = renderHook(
    (timeZone: string) =>
      api.billingModuleTransactionFind({ id, params: { timeZone } }),
    {
      initialProps: "UTC",
      wrapper: ({ children }: PropsWithChildren) =>
        createElement(QueryClientProvider, { client: queryClient }, children),
    },
  );
  await waitFor(() =>
    expect(result.current.data?.items[0]).toMatchObject({
      id: planId,
      delayDays: 0,
    }),
  );
  rerender("Europe/Moscow");
  await waitFor(() =>
    expect(result.current.data?.items[0]).toMatchObject({
      id: planId,
      delayDays: 1,
    }),
  );
  expect(received).toEqual(["UTC", "Europe/Moscow"]);
});
