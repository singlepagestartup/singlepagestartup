/** @jest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import type { ContextType } from "react";
import { AdminRelationsContext } from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";
import { ReadOnlyTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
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
  const receiptProps = { ...props, transactionId: "requested-transaction-id" };
  const resolve: ContextType<typeof AdminRelationsContext> = (scope) =>
    scope.module === "billing" &&
    scope.name === "transaction" &&
    scope.language === "ru"
      ? [
          {
            id: "billing/transactions-to-wallets",
            title: "Wallets",
            content: (
              <ReadOnlyTable<{ id: string; walletId: string }>
                module="billing"
                name="transactions-to-wallets"
                type="relation"
                language={scope.language}
                isServer={false}
                title="Wallets"
                columns={[{ label: "Wallet", cell: (row) => row.walletId }]}
                apiProps={{
                  params: {
                    filters: {
                      and: [{ column: "transactionId", method: "eq", value: scope.id }],
                    },
                  },
                }}
                useRecords={({ params }) => ({
                  status: "success",
                  data: params.filters?.and?.some(
                    (filter: { column: string; method: string; value: string }) =>
                      filter.column === "transactionId" &&
                      filter.method === "eq" &&
                      filter.value === "transaction-id",
                  )
                    ? [{ id: "wallet-relation-id", walletId: "wallet-id" }]
                    : [],
                })}
              />
            ),
          },
        ]
      : [];
  const { rerender } = render(
    <AdminRelationsContext.Provider value={resolve}>
      <Component {...receiptProps} />
    </AdminRelationsContext.Provider>,
  );
  expect(
    screen.getByRole("heading", { name: "View Transaction" }),
  ).toBeTruthy();
  expect(screen.getByLabelText<HTMLInputElement>("Amount").value).toBe("1,23456789 USD");
  expect(screen.getByLabelText<HTMLInputElement>("Purpose").value).toBe("Work payout");
  fireEvent.mouseDown(screen.getByRole("tab", { name: /^Relations/ }), {
    button: 0,
  });
  expect(screen.getByRole("tab", { name: "Wallets" })).toBeTruthy();
  expect(screen.getByText("wallet-id")).toBeTruthy();

  rerender(
    <AdminRelationsContext.Provider value={resolve}>
      <Component {...receiptProps} status="error" />
    </AdminRelationsContext.Provider>,
  );
  expect(screen.getByRole("alert").textContent).toBe("Could not load the transaction.");
  expect(screen.queryByText("wallet-id")).toBeNull();
  expect(screen.queryByRole("tab", { name: /^Relations/ })).toBeNull();
});
