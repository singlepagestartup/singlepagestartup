/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react";
import type { ContextType } from "react";
import { AdminRelationsContext } from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";
import { Component } from "./Component";
import type { IComponentPropsExtended } from "./interface";

const props: IComponentPropsExtended = {
  transactionId: "transaction-id",
  language: "ru",
  variant: "admin-v2-details",
  isServer: false,
  status: "success",
  currencyCode: "USD",
  transaction: {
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
  walletsStatus: "success",
  transactionsToWallets: {
    id: "wallet-links",
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
    transactionId: "transaction-id",
    currencyId: "usd",
    senderWalletId: "sender-wallet",
    recipientWalletId: "recipient-wallet",
    providerWalletId: null,
    advanceRecipientWalletId: null,
  },
};

it("shows links to transaction wallets and scopes relations to the loaded transaction", () => {
  const resolve = jest.fn() as jest.MockedFunction<
    ContextType<typeof AdminRelationsContext>
  >;
  resolve.mockImplementation((_scope, sections) => sections);
  const { rerender } = render(
    <AdminRelationsContext.Provider value={resolve}>
      <Component {...props} />
    </AdminRelationsContext.Provider>,
  );
  expect(
    screen.getByRole("link", { name: "sender-wallet" }).getAttribute("href"),
  ).toBe("/ru/admin/billing/wallet/sender-wallet");
  expect(resolve).toHaveBeenCalledWith(
    {
      module: "billing",
      name: "transaction",
      id: "transaction-id",
      language: "ru",
    },
    [expect.objectContaining({ id: "transactions-to-wallets" })],
  );

  rerender(<Component {...props} status="error" />);
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.queryByRole("link", { name: "sender-wallet" })).toBeNull();
  expect(screen.queryByRole("region", { name: "Relations" })).toBeNull();
});
