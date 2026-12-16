/** @jest-environment jsdom */
/**
 * BDD Suite: Renewal checkout.
 * Given: a renewal with changed terms that need confirmation.
 * When: the buyer opens the order details.
 * Then: wallet checkout points to the exact renewal cart.
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { Component } from "./client";
import { variant } from "./interface";

const mockOrderList = jest.fn();
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    ecommerceModuleOrderList: (...args: unknown[]) => mockOrderList(...args),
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
jest.mock(
  "../../../../../ecommerce-module/order/checkout-default/WalletCheckout",
  () => ({
    WalletCheckout: ({
      orderId,
      currencyId,
    }: {
      orderId: string;
      currencyId: string;
    }) => (
      <p>
        {orderId} {currencyId}
      </p>
    ),
  }),
);

it("offers wallet checkout for the exact renewal cart when new terms require confirmation", () => {
  mockOrderList
    .mockReturnValueOnce({
      data: [
        {
          id: "paid-period",
          purchaseDetails: {
            canCancelWalletRenewal: true,
            nextPeriod: { orderId: "next-period", requiresConfirmation: true },
          },
        },
      ],
    })
    .mockReturnValueOnce({
      data: [
        {
          id: "next-period",
          cartDetails: { billingModuleCurrencyId: "USD" },
        },
      ],
    });
  render(
    <Component
      variant={variant}
      isServer={false}
      ecommerceModuleOrderId="paid-period"
      language="en"
      renderDiscussion={() => null}
    />,
  );
  expect(mockOrderList).toHaveBeenLastCalledWith({
    id: "buyer",
    params: {
      includeCartDetails: true,
      limit: 1,
      filters: {
        and: [
          { column: "type", method: "eq", value: "cart" },
          { column: "id", method: "eq", value: "next-period" },
        ],
      },
    },
  });
  expect(screen.getByText("next-period USD")).toBeVisible();
});
