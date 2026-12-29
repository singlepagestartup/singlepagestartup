"use client";

import { Component as Wallet } from "@sps/billing/models/wallet/frontend/component";

import { api as currencyApi } from "@sps/billing/models/currency/sdk/client";
import { api as walletsToCurrenciesApi } from "@sps/billing/relations/wallets-to-currencies/sdk/client";
import { api, Provider } from "@sps/billing/models/wallet/sdk/client";
import {
  route,
  type IModel as IWallet,
} from "@sps/billing/models/wallet/sdk/model";
import { ScopedRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";
import { PaginatedTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/paginated";
import { type IReadOnlyTableColumn } from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import { EditableTableView } from "@sps/shared-frontend-components/singlepage/admin-v2/table/editable";
import Link from "next/link";
import { useMemo, useCallback } from "react";
import { Component as View } from "./Component";
import type { IComponentProps } from "./interface";

interface IWalletRowsProps extends Pick<
  IComponentProps,
  "language" | "walletHref" | "transactionHref"
> {
  rows: readonly IWallet[];
}

function WalletRows({
  language,
  walletHref,
  transactionHref,
  rows,
}: IWalletRowsProps) {
  const adminForm = useCallback(
    ({ data }: { data?: { id: string } }) => (
      <Wallet
        variant="admin-v2-form"
        isServer={false}
        language={language}
        data={data}
        walletHref={walletHref}
        transactionHref={transactionHref}
      />
    ),
    [language, walletHref, transactionHref],
  );
  const walletIds = rows.map(({ id }) => id);
  const walletsToCurrencies = walletsToCurrenciesApi.find({
    params: {
      filters: {
        and: [{ column: "walletId", method: "inArray", value: walletIds }],
      },
    },
    reactQueryOptions: { enabled: walletIds.length > 0 },
  });
  const links = walletsToCurrencies.isSuccess
    ? walletsToCurrencies.data
    : undefined;
  const currencyIds = [...new Set(links?.map(({ currencyId }) => currencyId))];
  const currencies = currencyApi.find({
    params: {
      filters: {
        and: [{ column: "id", method: "inArray", value: currencyIds }],
      },
    },
    reactQueryOptions: { enabled: currencyIds.length > 0 },
  });
  const columns = useMemo<IReadOnlyTableColumn<IWallet>[]>(() => {
    const codes = new Map(
      currencies.isSuccess
        ? currencies.data?.map(({ id, slug }) => [id, slug.toUpperCase()])
        : [],
    );
    const currenciesByWallet = new Map<string, string[]>();
    for (const { walletId, currencyId } of links ?? []) {
      const labels = currenciesByWallet.get(walletId) ?? [];
      labels.push(codes.get(currencyId) ?? currencyId);
      currenciesByWallet.set(walletId, labels);
    }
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
        label: "Currencies",
        cell: ({ id }) => (
          <span className="break-words">
            {currenciesByWallet.get(id)?.join(", ") ?? "—"}
          </span>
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
  }, [currencies.data, currencies.isSuccess, language, links, walletHref]);

  return (
    <>
      {walletsToCurrencies.isError && (
        <p role="alert" className="text-sm text-destructive">
          {language === "ru"
            ? "Не удалось загрузить валюты счетов."
            : "Could not load wallet currencies."}
        </p>
      )}
      <EditableTableView
        module="billing"
        name="wallet"
        type="model"
        language={language}
        isServer={false}
        columns={columns}
        adminForm={adminForm}
        useDelete={api.delete}
        route={route}
        rows={rows}
      />
    </>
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
            name="wallet"
            type="model"
            language={language}
            isServer={false}
            readOnly={false}
            adminForm={() => (
              <Wallet
                variant="admin-v2-form"
                isServer={false}
                language={language}
                walletHref={walletHref}
                transactionHref={transactionHref}
              />
            )}
            useRecords={api.find}
            searchableFields={[{ column: "id", match: "uuid" }]}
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
