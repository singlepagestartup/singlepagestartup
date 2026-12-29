/** @jest-environment jsdom */

import { queryClient } from "@sps/shared-frontend-client-api";
import { act, cleanup, render, screen } from "@testing-library/react";
import { Component } from "@sps/billing/models/wallet/frontend/component";
import QueryString from "qs";

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("client-only", () => ({}), { virtual: true });

it("reads connected currency labels on the current page and hides cached wallet records after an error", async () => {
  const wallet = {
    id: "wallet-a",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    variant: "default",
  };
  const currencies = [
    { id: "usd-id", slug: "usd" },
    { id: "rub-id", slug: "rub" },
  ];
  const walletRoute = "/api/billing/wallets";
  const currencyRoute = "/api/billing/currencies";
  const denied = new Set<string>();
  const requests: URL[] = [];
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url) => {
      const request = new URL(String(url));
      requests.push(request);
      if (denied.has(request.pathname)) {
        return new Response(JSON.stringify({ message: "Permission denied" }), {
          status: 403,
        });
      }
      if (request.pathname === walletRoute) {
        return new Response(JSON.stringify({ data: [wallet] }));
      }
      if (request.pathname === "/api/billing/wallets-to-currencies") {
        return new Response(
          JSON.stringify({
            data: ["rub-id", "usd-id"].map((currencyId) => ({
              id: currencyId,
              walletId: wallet.id,
              currencyId,
              amount: "0",
            })),
          }),
        );
      }
      if (request.pathname === currencyRoute) {
        return new Response(JSON.stringify({ data: currencies }));
      }
      throw new Error(`Unexpected request: ${url}`);
    });
  const defaults = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({
    ...defaults,
    queries: { ...defaults.queries, retry: false },
  });

  try {
    render(
      <Component
        variant="admin-v2-table"
        language="ru"
        isServer={false}
        walletHref={(id) => `/finance/record/${id}/wallet`}
      />,
    );

    expect(await screen.findByText("RUB, USD")).toBeTruthy();
    const currencyRequest = requests.find(
      ({ pathname }) => pathname === currencyRoute,
    );
    expect(
      QueryString.parse(currencyRequest?.search ?? "", {
        ignoreQueryPrefix: true,
      }).filters,
    ).toEqual({
      and: [{ column: "id", method: "inArray", value: ["rub-id", "usd-id"] }],
    });
    expect(
      screen.getByRole("link", { name: "wallet-a" }).getAttribute("href"),
    ).toBe("/finance/record/wallet-a/wallet");

    denied.add(currencyRoute);
    await act(() => queryClient.refetchQueries({ queryKey: [currencyRoute] }));
    expect(await screen.findByText("rub-id, usd-id")).toBeTruthy();
    expect(screen.queryByText("RUB, USD")).toBeNull();

    denied.add(walletRoute);
    await act(() => queryClient.refetchQueries({ queryKey: [walletRoute] }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByText("rub-id, usd-id")).toBeNull();
    expect(screen.queryByRole("link", { name: "wallet-a" })).toBeNull();
  } finally {
    cleanup();
    queryClient.clear();
    queryClient.setDefaultOptions(defaults);
    fetch.mockRestore();
  }
});
