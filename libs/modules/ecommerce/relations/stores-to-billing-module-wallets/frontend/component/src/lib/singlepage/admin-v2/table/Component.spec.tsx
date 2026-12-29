/** @jest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StoreWallets } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/frontend/component";
import QueryString from "qs";

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("client-only", () => ({}), { virtual: true });

it("shows active and historical wallet purposes with their currencies and endpoints", async () => {
  const user = userEvent.setup();
  const assignmentsRoute = "/api/ecommerce/stores-to-billing-module-wallets";
  const responses: Record<string, unknown> = {
    [assignmentsRoute]: [
      {
        id: "first",
        storeId: "shop",
        walletId: "work",
        variant: "work-funding",
        startsAt: "2026-01-01",
        endsAt: null,
      },
      {
        id: "prior",
        storeId: "shop",
        walletId: "old",
        variant: "servicing",
        startsAt: "2025-01-01",
        endsAt: "2025-12-31",
      },
    ],
    "/api/ecommerce/stores-to-billing-module-wallets-to-billing-module-currencies":
      [
        {
          id: "currency-link",
          variant: "settlement",
          storesToBillingModuleWalletsId: "first",
          billingModuleCurrencyId: "usd",
        },
      ],
    "/api/billing/currencies": [{ id: "usd", title: "USD" }],
  };
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const requests: URL[] = [];
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url, options) => {
      const request = new URL(String(url));
      requests.push(request);
      if (
        (options?.method ?? "GET") !== "GET" ||
        !(request.pathname in responses)
      ) {
        throw new Error(`Unexpected request: ${url}`);
      }
      return new Response(
        JSON.stringify({ data: responses[request.pathname] }),
      );
    });

  try {
    render(
      <QueryClientProvider client={client}>
        <StoreWallets
          language="en"
          storeId="shop"
          manageWalletAssignmentsHref="/shops/configure/my%20shop/wallets"
          billingModuleWalletHref={(id) => `/finance/accounts/${id}`}
          leftModelAdminFormLabel="Store"
          leftModelAdminForm={({ data }) => (
            <p>Store endpoint {data?.storeId}</p>
          )}
          rightModelAdminFormLabel="Wallet"
          rightModelAdminForm={({ data }) => (
            <p>Wallet endpoint {data?.walletId}</p>
          )}
        />
        ,
      </QueryClientProvider>,
    );
    await screen.findByText("USD");
    // The browser must never download another store's private wallet history.
    const historyReads = requests.filter(
      ({ pathname }) => pathname === assignmentsRoute,
    );
    expect(historyReads.length).toBeGreaterThan(0);
    for (const { search } of historyReads) {
      expect(
        QueryString.parse(search, { ignoreQueryPrefix: true }).filters,
      ).toMatchObject({
        and: expect.arrayContaining([
          { column: "storeId", method: "eq", value: "shop" },
        ]),
      });
    }
    const work = screen.getByRole("link", { name: "work" });
    const old = screen.getByRole("link", { name: "old" });
    expect(work.getAttribute("href")).toBe("/finance/accounts/work");
    expect(
      work
        .closest('[data-relation="stores-to-billing-module-wallets"]')
        ?.getAttribute("data-id"),
    ).toBe("first");
    expect(
      old
        .closest('[data-relation="stores-to-billing-module-wallets"]')
        ?.getAttribute("data-id"),
    ).toBe("prior");
    expect(
      screen
        .getByRole("link", { name: "Manage wallet assignments" })
        .getAttribute("href"),
    ).toBe("/shops/configure/my%20shop/wallets");
    const active = within(work.closest("article")!);
    const historical = within(old.closest("article")!);
    expect(active.getByText("Work funding")).toBeTruthy();
    expect(active.getByText("USD")).toBeTruthy();
    expect(active.getByText("Active")).toBeTruthy();
    expect(historical.getByText("Servicing bank")).toBeTruthy();
    expect(historical.getByText("All accepted currencies")).toBeTruthy();
    expect(
      historical.getByText(new Date("2025-12-31").toLocaleString("en")),
    ).toBeTruthy();
    expect(screen.getAllByText("Active")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /^delete$/i })).toBeNull();
    await user.click(active.getByRole("button", { name: "Store" }));
    expect(screen.getByText("Store endpoint shop")).toBeTruthy();
    await user.keyboard("{Escape}");
    await user.click(historical.getByRole("button", { name: "Wallet" }));
    expect(screen.getByText("Wallet endpoint old")).toBeTruthy();
  } finally {
    cleanup();
    client.clear();
    fetch.mockRestore();
  }
});

it.each([
  "/api/ecommerce/stores-to-billing-module-wallets-to-billing-module-currencies",
  "/api/billing/currencies",
])("keeps the assignment visible while recovering %s", async (unavailable) => {
  const route = "/api/ecommerce/stores-to-billing-module-wallets";
  const relations = route + "-to-billing-module-currencies";
  const data: Record<string, unknown[]> = {
    [route]: [
      {
        id: "work-link",
        storeId: "shop",
        walletId: "work",
        variant: "work-funding",
        startsAt: "2026-01-01",
        endsAt: null,
      },
    ],
    [relations]: [
      {
        id: "settlement",
        variant: "settlement",
        storesToBillingModuleWalletsId: "work-link",
        billingModuleCurrencyId: "usd",
      },
    ],
    "/api/billing/currencies": [{ id: "usd", title: "USD" }],
  };
  const user = userEvent.setup();
  const requests: string[] = [];
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  let failed = true;
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (request) => {
      const path = new URL(String(request)).pathname;
      requests.push(path);
      const denied = failed && path === unavailable;
      return new Response(
        JSON.stringify(
          denied ? { error: "Unavailable" } : { data: data[path] ?? [] },
        ),
        {
          status: denied ? 403 : 200,
          headers: { "Content-Type": "application/json" },
        },
      );
    });
  try {
    render(
      <QueryClientProvider client={client}>
        <StoreWallets
          language="en"
          storeId="shop"
          billingModuleWalletHref={(id) => "/finance/" + id}
        />
      </QueryClientProvider>,
    );
    const retry = await screen.findByRole("button", {
      name: /retry|try again/i,
    });
    expect(screen.getByText("Work funding")).toBeTruthy();
    expect(screen.getByText(/Could not load the currency/)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "work" }).getAttribute("href"),
    ).toBe("/finance/work");
    expect(screen.queryByText("USD")).toBeNull();
    const before = requests.length;
    failed = false;
    await user.click(retry);
    await screen.findByText("USD");
    const retried = requests.slice(before);
    expect(retried).toContain(unavailable);
    expect(retried).not.toContain(route);
    if (unavailable !== relations) expect(retried).not.toContain(relations);
  } finally {
    cleanup();
    client.clear();
    fetch.mockRestore();
  }
});
