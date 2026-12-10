"use client";

import { Component as WalletComponent } from "@sps/billing/models/wallet/frontend/component";

import { api as currencyApi } from "@sps/billing/models/currency/sdk/client";
import {
  Provider,
  useAdminRecords,
} from "@sps/billing/models/wallet/sdk/client";
import type { IModel as Wallet } from "@sps/billing/models/wallet/sdk/model";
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

const currencyModes = {
  single: "Single currency",
  multi: "Multiple currencies",
};

interface IWalletRowsProps extends Pick<
  IComponentProps,
  "language" | "walletHref" | "transactionHref"
> {
  rows: readonly Wallet[];
}

function WalletRows({
  language,
  walletHref,
  transactionHref,
  rows,
}: IWalletRowsProps) {
  const detailsForm = useCallback(
    ({ data }: { data?: { id: string } }) =>
      data && (
        <WalletComponent
          variant="admin-v2-details"
          isServer={false}
          language={language}
          walletHref={walletHref}
          transactionHref={transactionHref}
          walletId={data.id}
        />
      ),
    [language, walletHref, transactionHref],
  );
  const currencyIds = [
    ...new Set(
      rows.flatMap(({ allowedCurrencyIds }) => allowedCurrencyIds ?? []),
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
  const columns = useMemo<IReadOnlyTableColumn<Wallet>[]>(() => {
    const codes = new Map(
      currencies.isSuccess
        ? currencies.data?.map(({ id, slug }) => [id, slug.toUpperCase()])
        : [],
    );
    return [
      {
        label: "Wallet ID",
        cell: ({ id }) =>
          walletHref ? (
            <Link
              className="break-all font-mono hover:underline"
              href={walletHref(id)}
            >
              {id}
            </Link>
          ) : (
            id
          ),
      },
      {
        label: "Currency policy",
        cell: ({ currencyMode }) =>
          currencyMode ? currencyModes[currencyMode] : "Unconfigured",
      },
      {
        label: "Allowed currencies",
        cell: ({ allowedCurrencyIds }) =>
          allowedCurrencyIds?.length ? (
            <span className="break-words">
              {allowedCurrencyIds.map((id) => codes.get(id) ?? id).join(", ")}
            </span>
          ) : (
            "—"
          ),
      },
      {
        label: "Created",
        cell: ({ createdAt }) =>
          new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(
            new Date(createdAt),
          ),
      },
    ];
  }, [currencies.data, currencies.isSuccess, language, walletHref]);

  return (
    <ReadOnlyTableView
      module="billing"
      name="wallet"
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
  walletHref,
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
            name="wallet"
            type="model"
            language={language}
            isServer={false}
            readOnly
            useRecords={useAdminRecords}
            searchableFields={[
              { column: "id", match: "uuid" },
              { column: "currencyMode", match: "exact" },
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
              <WalletRows
                language={language}
                walletHref={walletHref}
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
