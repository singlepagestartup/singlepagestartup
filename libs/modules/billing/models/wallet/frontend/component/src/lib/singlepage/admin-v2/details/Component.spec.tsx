/** @jest-environment jsdom */
import { api } from "@sps/billing/models/wallet/sdk/client";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Component } from "./Component";
import { Component as ClientComponent } from "./client";
import type { IComponentPropsExtended } from "./interface";

jest.mock("@sps/billing/models/wallet/sdk/client", () => ({
  api: { findByIdStatement: jest.fn() },
}));

const props: IComponentPropsExtended = {
  walletId: "own-wallet",
  language: "ru",
  walletListHref: "/finance/wallets",
  transactionHref: (id) => `/finance/record/${id}/transaction`,
  walletHref: (id) => `/finance/wallets/record/${id}`,
  variant: "admin-v2-details",
  isServer: false,
  busy: false,
  error: false,
  record: {
    wallet: {
      id: "own-wallet",
      title: null,
      allowNegativeBalance: false,
      variant: "default",
      createdAt: new Date("2026-01-01"),
      updatedAt: new Date("2026-01-01"),
    },
    currencies: [
      {
        id: "usd",
        variant: "default",
        isDefault: false,
        createdAt: new Date("2026-01-01"),
        updatedAt: new Date("2026-01-01"),
        adminTitle: "US Dollar",
        slug: "usd",
        title: "US Dollar",
        symbol: "$",
        minorUnitDigits: 2,
      },
    ],
    balances: [
      {
        currencyId: "usd",
        total: "1.23456789",
        held: "2",
        available: "-0.76543211",
      },
    ],
    operations: [
      {
        id: "posted-transfer",
        currencyId: "usd",
        kind: "transfer",
        state: "posted",
        purpose: "Work payout",
        amount: "1.23456789",
        operationType: null,
        createdAt: "2026-01-01T12:00:00Z",
        movements: [
          {
            transactionId: "posted-transfer",
            amount: "1.23456789",
            currencyId: "usd",
            direction: "credit",
            counterpartyWalletId: "store-wallet",
          },
        ],
      },
    ],
    nextCursor: null,
  },
};

it("links to the transaction and its counterparty, and suppresses cached movements on a failed read", () => {
  const { rerender } = render(<Component {...props} />);
  expect(
    screen.getByRole("link", { name: "posted-transfer" }).getAttribute("href"),
  ).toBe("/finance/record/posted-transfer/transaction");
  expect(
    screen.getByRole("link", { name: "store-wallet" }).getAttribute("href"),
  ).toBe("/finance/wallets/record/store-wallet");
  const balances = within(
    screen.getByRole("region", { name: "Currency balances" }),
  );
  expect(
    balances
      .getByText("USD")
      .closest('[data-module="billing"][data-model="currency"]')
      ?.getAttribute("data-id"),
  ).toBe("usd");
  expect(balances.getByText("1,23456789")).toBeTruthy();
  expect(balances.getByText("2")).toBeTruthy();
  expect(balances.getByText("-0,76543211")).toBeTruthy();
  expect(screen.getByText("+1,23456789 USD")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "View Wallet" })).toBeTruthy();
  expect(screen.getByLabelText("Variant")).toBeTruthy();
  rerender(<Component {...props} error />);
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.queryByText("Work payout")).toBeNull();
  expect(screen.queryByText("Currency balances")).toBeNull();
  expect(screen.queryByLabelText("Variant")).toBeNull();
});

it("displays the wallet history for the selected page in both directions", () => {
  const firstPage = { ...props.record!, nextCursor: "older-history" };
  const secondPage = {
    ...firstPage,
    operations: firstPage.operations.map((operation) => ({
      ...operation,
      id: "older-transfer",
    })),
    nextCursor: null,
  };
  jest.mocked(api.findByIdStatement).mockImplementation(({ params }) => {
    const data =
      params?.before === firstPage.nextCursor
        ? secondPage
        : params?.before === undefined
          ? firstPage
          : undefined;
    return {
      data,
      isSuccess: Boolean(data),
      isError: !data,
      isFetching: false,
    } as ReturnType<typeof api.findByIdStatement>;
  });

  render(<ClientComponent {...props} />);
  expect(screen.getByText("Page 1")).toBeTruthy();
  expect(screen.getByRole("link", { name: "posted-transfer" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  expect(screen.getByText("Page 2")).toBeTruthy();
  expect(screen.getByRole("link", { name: "older-transfer" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "posted-transfer" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Previous page" }));
  expect(screen.getByText("Page 1")).toBeTruthy();
  expect(screen.getByRole("link", { name: "posted-transfer" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "older-transfer" })).toBeNull();
});

it("displays a fee movement when the operation principal is unavailable to the wallet", () => {
  const source = props.record!;
  const operation = { ...source.operations[0], amount: null, currencyId: null };
  render(
    <Component {...props} record={{ ...source, operations: [operation] }} />,
  );
  expect(screen.getByText("+1,23456789 USD")).toBeTruthy();
  expect(screen.getByRole("link", { name: "store-wallet" })).toBeTruthy();
});
