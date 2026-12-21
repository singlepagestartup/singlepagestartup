/** @jest-environment jsdom */

import { api as currencyApi } from "@sps/billing/models/currency/sdk/client";
import { api } from "@sps/billing/models/wallet/sdk/client";
import { render, screen } from "@testing-library/react";
import { Component } from "@sps/billing/models/wallet/frontend/component";

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("client-only", () => ({}), { virtual: true });

jest.mock("@sps/billing/models/currency/sdk/client", () => ({
  api: { find: jest.fn() },
}));

jest.mock("@sps/billing/models/wallet/sdk/client", () => ({
  api: { find: jest.fn(), delete: () => ({ mutateAsync: jest.fn() }) },
  Provider: ({ children }: { children: React.ReactNode }) => children,
}));

it("reads allowed currency labels on the current page and hides cached wallet records after an error", () => {
  const wallet = {
    id: "wallet-a",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    variant: "default",
    currencyMode: "multi" as const,
    allowedCurrencyIds: ["rub-id", "usd-id"],
  };
  jest.mocked(api.find).mockReturnValue({
    status: "success",
    isSuccess: true,
    data: [wallet],
  } as ReturnType<typeof api.find>);
  const currencies = [
    { id: "usd-id", slug: "usd" },
    { id: "rub-id", slug: "rub" },
  ];
  jest.mocked(currencyApi.find).mockReturnValue({
    isSuccess: true,
    data: currencies,
  } as ReturnType<typeof currencyApi.find>);
  const table = () => (
    <Component
      variant="admin-v2-table"
      language="ru"
      isServer={false}
      walletHref={(id) => `/finance/record/${id}/wallet`}
    />
  );
  const { rerender } = render(table());

  expect(currencyApi.find).toHaveBeenLastCalledWith({
    params: {
      filters: {
        and: [{ column: "id", method: "inArray", value: ["rub-id", "usd-id"] }],
      },
    },
    reactQueryOptions: { enabled: true },
  });
  expect(screen.getByText("RUB, USD")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "wallet-a" }).getAttribute("href"),
  ).toBe("/finance/record/wallet-a/wallet");

  jest.mocked(currencyApi.find).mockReturnValue({
    isSuccess: false,
    data: currencies,
  } as ReturnType<typeof currencyApi.find>);
  rerender(table());
  expect(screen.queryByText("RUB, USD")).toBeNull();
  expect(screen.getByText("rub-id, usd-id")).toBeTruthy();

  jest.mocked(api.find).mockReturnValue({
    status: "error",
    isSuccess: false,
    data: [wallet],
  } as ReturnType<typeof api.find>);
  rerender(table());
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.queryByText("rub-id, usd-id")).toBeNull();
  expect(screen.queryByRole("link", { name: "wallet-a" })).toBeNull();
});
