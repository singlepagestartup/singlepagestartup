"use client";

import { Component as Transaction } from "@sps/billing/models/transaction/frontend/component";

import { api as currencyApi } from "@sps/billing/models/currency/sdk/client";
import { api as transactionsToCurrenciesApi } from "@sps/billing/relations/transactions-to-currencies/sdk/client";
import { api, Provider } from "@sps/billing/models/transaction/sdk/client";
import { route, type IModel } from "@sps/billing/models/transaction/sdk/model";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { ScopedRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";
import { PaginatedTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/paginated";
import { type IReadOnlyTableColumn } from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import { EditableTableView } from "@sps/shared-frontend-components/singlepage/admin-v2/table/editable";
import Link from "next/link";
import { useMemo, useCallback } from "react";
import { Component as View } from "./Component";
import type { IComponentProps } from "./interface";

interface ITransactionRowsProps extends Pick<
  IComponentProps,
  "language" | "transactionHref"
> {
  rows: readonly IModel[];
}

function TransactionRows({
  language,
  transactionHref,
  rows,
}: ITransactionRowsProps) {
  const adminForm = useCallback(
    ({ data }: { data?: { id: string } }) => (
      <Transaction
        variant="admin-v2-form"
        isServer={false}
        language={language}
        data={data}
      />
    ),
    [language],
  );
  const transactionIds = rows.map(({ id }) => id);
  const links = transactionsToCurrenciesApi.find({
    params: {
      filters: {
        and: [
          { column: "transactionId", method: "inArray", value: transactionIds },
          { column: "variant", method: "eq", value: "denomination" },
        ],
      },
    },
    reactQueryOptions: { enabled: transactionIds.length > 0 },
  });
  const currencyIds = [
    ...new Set(
      links.isSuccess ? links.data?.map(({ currencyId }) => currencyId) : [],
    ),
  ];
  const currencies = currencyApi.find({
    params: {
      filters: {
        and: [{ column: "id", method: "inArray", value: currencyIds }],
      },
    },
    reactQueryOptions: { enabled: currencyIds.length > 0 },
  });
  const columns = useMemo<IReadOnlyTableColumn<IModel>[]>(() => {
    const currencyCodes = new Map(
      currencies.isSuccess
        ? currencies.data?.map(({ id, slug }) => [id, slug.toUpperCase()])
        : [],
    );
    return [
      {
        label: "Transaction ID",
        cell: ({ id }) =>
          transactionHref ? (
            <Link
              className="break-all font-mono hover:underline"
              href={transactionHref(id)}
            >
              {id}
            </Link>
          ) : (
            id
          ),
      },
      {
        label: "Date",
        cell: ({ createdAt }) => new Date(createdAt).toLocaleString(language),
      },
      { label: "Purpose", cell: (row) => row.purpose },
      { label: "Operation", cell: (row) => row.operationType ?? row.kind },
      { label: "State", cell: (row) => row.state },
      {
        label: "Amount",
        cell: (row) => {
          const currencyIds = links.isSuccess
            ? (links.data
                ?.filter(({ transactionId }) => transactionId === row.id)
                .map(({ currencyId }) => currencyId) ?? [])
            : [];
          return (
            <span className="tabular-nums">
              {formatCurrencyAmount(row.amount, language)}{" "}
              {currencyIds.map((id) => currencyCodes.get(id) ?? id).join(", ")}
            </span>
          );
        },
      },
    ];
  }, [
    currencies.data,
    currencies.isSuccess,
    links.data,
    links.isSuccess,
    language,
    transactionHref,
  ]);

  return (
    <EditableTableView
      module="billing"
      name="transaction"
      type="model"
      language={language}
      isServer={false}
      columns={columns}
      adminForm={adminForm}
      useDelete={api.delete}
      route={route}
      rows={rows}
    />
  );
}

export function Component({
  language,
  transactionHref,
  variant,
  relationTable,
}: IComponentProps) {
  if (relationTable) {
    return (
      <Provider>
        <ScopedRelationTable
          {...relationTable}
          useRecords={api.find}
          useDelete={api.delete}
        />
      </Provider>
    );
  }

  return (
    <Provider>
      <View
        variant={variant}
        language={language}
        isServer={false}
        recordsTable={
          <PaginatedTable
            module="billing"
            name="transaction"
            type="model"
            language={language}
            isServer={false}
            readOnly={false}
            adminForm={() => (
              <Transaction
                variant="admin-v2-form"
                isServer={false}
                language={language}
              />
            )}
            useRecords={api.find}
            searchableFields={[
              { column: "id", match: "uuid" },
              { column: "purpose", match: "text" },
              { column: "state", match: "exact" },
              { column: "operationType", match: "exact" },
            ]}
            apiProps={{
              params: {
                orderBy: {
                  and: [
                    { column: "createdAt", method: "desc" },
                    { column: "id", method: "desc" },
                  ],
                },
              },
            }}
            renderRows={(rows) => (
              <TransactionRows
                language={language}
                transactionHref={transactionHref}
                rows={rows}
              />
            )}
          />
        }
      />
    </Provider>
  );
}
