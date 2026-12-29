/** @jest-environment jsdom */
/**
 * BDD Suite: Renewal checkout.
 * Given: a renewal with changed terms that need confirmation.
 * When: the buyer opens the order details.
 * Then: wallet checkout points to the exact renewal cart.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { Component } from "./client";
import { variant } from "./interface";

const mockOrderList = jest.fn();
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    ecommerceModuleOrderList: (...args: unknown[]) => mockOrderList(...args),
    ecommerceModuleStoreFindByIdBillingModuleWalletFind: () => ({ data: [] }),
    ecommerceModuleOrderFindByIdWalletOptions: (request: unknown) => ({
      data: expect
        .objectContaining({
          id: "buyer",
          ecommerceModuleOrderId: "next-period",
          params: expect.objectContaining({
            currencyId: "USD",
          }),
        })
        .asymmetricMatch(request)
        ? {
            storeId: "store",
            storeTitle: "Merchant",
            currencyId: "USD",
            amount: "125",
            wallets: [
              {
                walletId: "wallet",
                totalDebit: "125",
                netCredit: "125",
                fees: [],
              },
            ],
          }
        : undefined,
    }),
    billingModuleWalletFind: () => ({
      data: {
        wallets: [
          {
            id: "wallet",
            title: "Everyday",
            balances: [{ currencyId: "USD", available: "200" }],
          },
        ],
        currencies: [{ id: "USD", code: "USD" }],
      },
    }),
  },
}));
jest.mock("client-only", () => ({}));
jest.mock("../../CustomerOrderSession", () => ({
  CustomerOrderSession: ({
    children,
  }: {
    children: (id: string, authenticated: boolean) => ReactNode;
  }) => children("buyer", true),
  OrderQueryResult: ({
    query,
    children,
  }: {
    query: { data: unknown[] };
    children: (orders: unknown[]) => ReactNode;
  }) => children(query.data),
}));
jest.mock("./Component", () => ({
  Component: ({
    walletRenewalCheckout,
  }: {
    walletRenewalCheckout: ReactNode;
  }) => walletRenewalCheckout,
}));
jest.mock("@sps/ui-adapter", () => ({ Select: () => null }));

it("offers wallet checkout for the exact renewal cart when new terms require confirmation", () => {
  const renewalCartRequest = expect.objectContaining({
    id: "buyer",
    params: expect.objectContaining({
      includeCartDetails: true,
      limit: 1,
      filters: {
        and: expect.arrayContaining([
          { column: "type", method: "eq", value: "cart" },
          { column: "id", method: "eq", value: "next-period" },
        ]),
      },
    }),
  });
  mockOrderList.mockImplementation((request) => ({
    data: renewalCartRequest.asymmetricMatch(request)
      ? [
          {
            id: "next-period",
            cartDetails: { billingModuleCurrencyId: "USD" },
          },
        ]
      : [
          {
            id: "paid-period",
            purchaseDetails: {
              canCancelWalletRenewal: true,
              nextPeriod: {
                orderId: "next-period",
                requiresConfirmation: true,
              },
            },
          },
        ],
  }));
  render(
    <Component
      variant={variant}
      isServer={false}
      ecommerceModuleOrderId="paid-period"
      language="en"
      renderDiscussion={() => null}
    />,
  );
  expect(
    screen.getByText("Confirm payment for the next period."),
  ).toBeVisible();
  fireEvent.click(screen.getByText("Pay from wallet · Merchant"));
  expect(screen.getByText("Order № next-period")).toBeVisible();
  expect(screen.getByText("Available · 200 USD")).toBeVisible();
  expect(screen.getByText("Order total · 125 USD")).toBeVisible();
  expect(screen.getByText("Total debit · 125 USD")).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Review payment terms" }),
  ).toBeEnabled();
});
