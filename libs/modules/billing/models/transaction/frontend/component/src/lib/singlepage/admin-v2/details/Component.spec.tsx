/** @jest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import type { ContextType } from "react";
import { AdminRelationsContext } from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";
import { Component } from "./Component";
import type { IComponentPropsExtended } from "./interface";

const props: IComponentPropsExtended = {
  transactionId: "transaction-id",
  language: "ru",
  transactionListHref: "/finance/records/transactions",
  variant: "admin-v2-details",
  isServer: false,
  status: "success",
  currency: { slug: "usd" },
  data: {
    id: "transaction-id",
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
    operationType: "transfer",
    walletPosting: null,
    currencyId: "usd",
    operationKey: null,
    purpose: "Work payout",
    kind: "transfer",
    state: "posted",
    amount: "1.23456789",
    advanceAmount: "0",
    fundingPrecision: null,
    settlement: null,
  },
};

it("shows receipt fields and the loaded transaction’s relation tabs", () => {
  const resolve = jest.fn() as jest.MockedFunction<
    ContextType<typeof AdminRelationsContext>
  >;

  resolve.mockReturnValue([
    {
      id: "billing/transactions-to-wallets",
      title: "Wallets",
      content: <p>Wallet relation table</p>,
    },
  ]);
  const { rerender } = render(
    <AdminRelationsContext.Provider value={resolve}>
      <Component {...props} />
    </AdminRelationsContext.Provider>,
  );
  expect(
    screen.getByRole("heading", { name: "View Transaction" }),
  ).toBeTruthy();
  expect(screen.getByLabelText("Amount")).toBeTruthy();
  fireEvent.mouseDown(screen.getByRole("tab", { name: /^Relations/ }), {
    button: 0,
  });
  expect(screen.getByText("Wallet relation table")).toBeTruthy();
  expect(resolve).toHaveBeenCalledWith(
    {
      module: "billing",
      name: "transaction",
      id: "transaction-id",
      language: "ru",
    },
    [],
  );

  rerender(<Component {...props} status="error" />);
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.queryByText("Wallet relation table")).toBeNull();
  expect(screen.queryByRole("region", { name: "Relations" })).toBeNull();
});
