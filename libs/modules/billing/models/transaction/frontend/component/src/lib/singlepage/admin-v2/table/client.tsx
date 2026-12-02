"use client";

import { api as currencyApi } from "@sps/billing/models/currency/sdk/client";
import { useAdminRecords } from "@sps/billing/models/transaction/sdk/client";
import type { IModel as Transaction } from "@sps/billing/models/transaction/sdk/model";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import {
  ReadOnlyTable,
  type IReadOnlyTableColumn,
  type IReadOnlyTableQueryProps,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";
import Link from "next/link";
import { useMemo } from "react";
import { Component as ChildComponent } from "./Component";
import type { IComponentProps } from "./interface";

interface ITransactionRow extends Transaction {
  currencyCode?: string;
}

function useTransactionRows(props: IReadOnlyTableQueryProps) {
  const records = useAdminRecords(props);
  const currencyIds = useMemo(
    () =>
      records.isSuccess
        ? [...new Set(records.data?.map(({ currencyId }) => currencyId))]
        : [],
    [records.data, records.isSuccess],
  );
  const currencies = currencyApi.find({
    params: {
      filters: {
        and: [{ column: "id", method: "inArray", value: currencyIds }],
      },
    },
    reactQueryOptions: { enabled: currencyIds.length > 0 },
  });
  const data = useMemo<ITransactionRow[] | undefined>(() => {
    if (!records.isSuccess) {
      return undefined;
    }
    const codes = new Map(
      currencies.isSuccess
        ? currencies.data?.map(({ id, slug }) => [id, slug.toUpperCase()])
        : [],
    );
    return records.data?.map((record) => ({
      ...record,
      currencyCode: codes.get(record.currencyId),
    }));
  }, [currencies.data, currencies.isSuccess, records.data, records.isSuccess]);
  return { status: records.status, data };
}

export function Component({ language, url, variant }: IComponentProps) {
  const columns = useMemo<IReadOnlyTableColumn<ITransactionRow>[]>(
    () => [
      {
        label: "Transaction ID",
        cell: (row) => (
          <Link
            className="break-all font-mono hover:underline"
            href={`/${language}${ADMIN_BASE_PATH}/billing/transaction/${row.id}`}
          >
            {row.id}
          </Link>
        ),
      },
      {
        label: "Date",
        cell: (row) => new Date(row.createdAt).toLocaleString(language),
      },
      { label: "Purpose", cell: (row) => row.purpose },
      { label: "Operation", cell: (row) => row.operationType ?? row.kind },
      { label: "State", cell: (row) => row.state },
      {
        label: "Amount",
        cell: (row) => (
          <span className="tabular-nums">
            {formatCurrencyAmount(row.amount, language)}{" "}
            {row.currencyCode ?? row.currencyId}
          </span>
        ),
      },
    ],
    [language],
  );

  return (
    <ChildComponent
      variant={variant}
      language={language}
      isServer={false}
      url={url}
      recordsTable={
        <ReadOnlyTable
          module="billing"
          name="transaction"
          type="model"
          language={language}
          isServer={false}
          columns={columns}
          useRecords={useTransactionRows}
          searchableFields={[
            { column: "id", match: "uuid" },
            { column: "purpose", match: "text" },
            { column: "state", match: "text" },
            { column: "operationType", match: "text" },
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
        />
      }
    />
  );
}
