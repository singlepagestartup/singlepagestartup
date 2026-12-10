"use client";

import { Component as TransactionComponent } from "@sps/billing/models/transaction/frontend/component";

import { api as currencyApi } from "@sps/billing/models/currency/sdk/client";
import {
  Provider,
  useAdminRecords,
} from "@sps/billing/models/transaction/sdk/client";
import type { ITransactionDetails as Transaction } from "@sps/billing/models/transaction/sdk/model";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { ScopedRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";
import { PaginatedTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/paginated";
import {
  ReadOnlyTableView,
  type IReadOnlyTableColumn,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import Link from "next/link";
import { useMemo, useCallback } from "react";
import { Component as View } from "./Component";
import type { IComponentProps } from "./interface";

interface ITransactionRowsProps extends Pick<
  IComponentProps,
  "language" | "transactionHref"
> {
  rows: readonly Transaction[];
}

function TransactionRows({
  language,
  transactionHref,
  rows,
}: ITransactionRowsProps) {
  const detailsForm = useCallback(
    ({ data }: { data?: { id: string } }) =>
      data && (
        <TransactionComponent
          variant="admin-v2-details"
          isServer={false}
          language={language}
          transactionId={data.id}
        />
      ),
    [language],
  );
  const currencyIds = [...new Set(rows.map(({ currencyId }) => currencyId))];
  const currencies = currencyApi.find({
    params: {
      filters: {
        and: [{ column: "id", method: "inArray", value: currencyIds }],
      },
    },
    reactQueryOptions: { enabled: currencyIds.length > 0 },
  });
  const columns = useMemo<IReadOnlyTableColumn<Transaction>[]>(() => {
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
        cell: (row) => (
          <span className="tabular-nums">
            {formatCurrencyAmount(row.amount, language)}{" "}
            {currencyCodes.get(row.currencyId) ?? row.currencyId}
          </span>
        ),
      },
    ];
  }, [currencies.data, currencies.isSuccess, language, transactionHref]);

  return (
    <ReadOnlyTableView
      module="billing"
      name="transaction"
      type="model"
      language={language}
      isServer={false}
      columns={columns}
      detailsForm={detailsForm}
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
        <ScopedRelationTable {...relationTable} useRecords={useAdminRecords} />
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
            readOnly
            useRecords={useAdminRecords}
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
