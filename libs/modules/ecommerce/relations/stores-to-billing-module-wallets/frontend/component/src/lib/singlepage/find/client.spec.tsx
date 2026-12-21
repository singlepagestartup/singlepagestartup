/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StoreWallets } from "./StoreWallets";
import { api } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/sdk/client";
import { api as storesToBillingModuleWalletsToBillingModuleCurrenciesApi } from "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-currencies/sdk/client";
import { api as billingModuleCurrencyApi } from "@sps/billing/models/currency/sdk/client";

jest.mock("server-only", () => ({}));
jest.mock(
  "@sps/ecommerce/relations/stores-to-billing-module-wallets/sdk/client",
  () => ({ api: { find: jest.fn() } }),
);
jest.mock(
  "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-currencies/sdk/client",
  () => ({ api: { find: jest.fn() } }),
);
jest.mock("@sps/billing/models/currency/sdk/client", () => ({
  api: { find: jest.fn() },
}));

it("shows active and historical wallet purposes with their currencies and endpoints", async () => {
  const user = userEvent.setup();
  (api.find as jest.Mock).mockReturnValue({
    status: "success",
    data: [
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
  });
  (
    storesToBillingModuleWalletsToBillingModuleCurrenciesApi.find as jest.Mock
  ).mockReturnValue({
    status: "success",
    data: [
      {
        storesToBillingModuleWalletsId: "first",
        billingModuleCurrencyId: "usd",
      },
    ],
  });
  (billingModuleCurrencyApi.find as jest.Mock).mockReturnValue({
    isSuccess: true,
    data: [{ id: "usd", title: "USD" }],
  });
  const { container } = render(
    <StoreWallets
      language="en"
      storeId="shop"
      manageWalletAssignmentsHref="/shops/configure/my%20shop/wallets"
      billingModuleWalletHref={(id) => `/finance/accounts/${id}`}
      leftModelAdminFormLabel="Store"
      leftModelAdminForm={({ data }) => <p>Store endpoint {data?.storeId}</p>}
      rightModelAdminFormLabel="Wallet"
      rightModelAdminForm={({ data }) => (
        <p>Wallet endpoint {data?.walletId}</p>
      )}
    />,
  );
  expect(api.find).toHaveBeenCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({
        filters: { and: [{ column: "storeId", method: "eq", value: "shop" }] },
      }),
    }),
  );
  expect(screen.getByRole("link", { name: "work" }).getAttribute("href")).toBe(
    "/finance/accounts/work",
  );
  expect(
    screen
      .getByRole("link", { name: "Manage wallet assignments" })
      .getAttribute("href"),
  ).toBe("/shops/configure/my%20shop/wallets");
  expect(screen.getByText("Work funding")).toBeTruthy();
  for (const variant of ["admin-v2-table", "admin-v2-table-row"]) {
    expect(
      container.querySelector(
        `[data-module="ecommerce"][data-relation="stores-to-billing-module-wallets"][data-variant="${variant}"]`,
      ),
    ).toBeTruthy();
  }
  expect(screen.queryByRole("button", { name: /^delete$/i })).toBeNull();
  expect(screen.getByText("Servicing bank")).toBeTruthy();
  expect(screen.getByText("USD")).toBeTruthy();
  expect(screen.getAllByText("Active")).toHaveLength(1);
  expect(screen.getByText("All accepted currencies")).toBeTruthy();
  await user.click(screen.getAllByRole("button", { name: "Store" })[0]);
  expect(screen.getByText("Store endpoint shop")).toBeTruthy();
  await user.keyboard("{Escape}");
  await user.click(screen.getAllByRole("button", { name: "Wallet" })[1]);
  expect(screen.getByText("Wallet endpoint old")).toBeTruthy();
});
