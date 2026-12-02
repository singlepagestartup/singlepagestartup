/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { StoreWallets } from "./StoreWallets";
import { useAdminRecords } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/sdk/client";
import { api as currencies } from "@sps/billing/models/currency/sdk/client";

jest.mock(
  "@sps/ecommerce/relations/stores-to-billing-module-wallets/sdk/client",
  () => ({ useAdminRecords: jest.fn() }),
);
jest.mock("@sps/billing/models/currency/sdk/client", () => ({
  api: { find: jest.fn() },
}));
jest.mock("@sps/shared-utils", () => ({ ADMIN_BASE_PATH: "/admin" }));

it("shows active and historical wallet purposes with the assigned currency", () => {
  (useAdminRecords as jest.Mock).mockReturnValue({
    status: "success",
    data: [
      {
        id: "first",
        walletId: "work",
        role: "work-funding",
        currencyId: "usd",
        startsAt: "2026-01-01",
        endsAt: null,
      },
      {
        id: "prior",
        walletId: "old",
        role: "servicing",
        currencyId: null,
        startsAt: "2025-01-01",
        endsAt: "2025-12-31",
      },
    ],
  });
  (currencies.find as jest.Mock).mockReturnValue({
    isSuccess: true,
    data: [{ id: "usd", title: "USD" }],
  });
  const { container } = render(
    <StoreWallets language="en" storeId="shop" storeSlug="my shop" />,
  );
  expect(useAdminRecords).toHaveBeenCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({
        filters: { and: [{ column: "storeId", method: "eq", value: "shop" }] },
      }),
    }),
  );
  expect(screen.getByRole("link", { name: "work" }).getAttribute("href")).toBe(
    "/en/admin/billing/wallet/work",
  );
  expect(
    screen
      .getByRole("link", { name: "Manage wallet assignments" })
      .getAttribute("href"),
  ).toBe("/en/ecommerce/stores/my%20shop/settings");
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
});
