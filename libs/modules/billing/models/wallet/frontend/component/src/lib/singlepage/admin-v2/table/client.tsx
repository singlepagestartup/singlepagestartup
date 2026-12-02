"use client";

import { api as currencyApi } from "@sps/billing/models/currency/sdk/client";
import { useAdminRecords } from "@sps/billing/models/wallet/sdk/client";
import type { IModel as Wallet } from "@sps/billing/models/wallet/sdk/model";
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

interface IWalletRow extends Wallet {
  currencyLabels?: string[];
}

function useWalletRows(props: IReadOnlyTableQueryProps) {
  const records = useAdminRecords(props);
  const currencyIds = useMemo(
    () =>
      records.isSuccess
        ? [
            ...new Set(
              records.data?.flatMap(
                (wallet) => wallet.allowedCurrencyIds ?? [],
              ),
            ),
          ]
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
  const data = useMemo<IWalletRow[] | undefined>(() => {
    if (!records.isSuccess) {
      return undefined;
    }
    const codes = new Map(
      currencies.isSuccess
        ? currencies.data?.map(({ id, slug }) => [id, slug.toUpperCase()])
        : [],
    );
    return records.data?.map((wallet) => ({
      ...wallet,
      currencyLabels: wallet.allowedCurrencyIds?.map(
        (id) => codes.get(id) ?? id,
      ),
    }));
  }, [currencies.data, currencies.isSuccess, records.data, records.isSuccess]);
  return { status: records.status, data };
}

const currencyModes = {
  single: "Single currency",
  multi: "Multiple currencies",
};

export function Component({ language, url, variant }: IComponentProps) {
  const columns = useMemo<IReadOnlyTableColumn<IWalletRow>[]>(
    () => [
      {
        label: "Wallet ID",
        cell: (wallet) => (
          <Link
            className="break-all font-mono hover:underline"
            href={`/${language}${ADMIN_BASE_PATH}/billing/wallet/${wallet.id}`}
          >
            {wallet.id}
          </Link>
        ),
      },
      {
        label: "Currency policy",
        cell: (wallet) =>
          wallet.currencyMode
            ? currencyModes[wallet.currencyMode]
            : "Unconfigured",
      },
      {
        label: "Allowed currencies",
        cell: (wallet) =>
          wallet.currencyLabels?.length ? (
            <span className="break-words">
              {wallet.currencyLabels.join(", ")}
            </span>
          ) : (
            "—"
          ),
      },
      {
        label: "Created",
        cell: (wallet) =>
          new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(
            new Date(wallet.createdAt),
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
          name="wallet"
          type="model"
          language={language}
          isServer={false}
          columns={columns}
          useRecords={useWalletRows}
          searchableFields={[
            { column: "id", match: "uuid" },
            { column: "currencyMode", match: "text" },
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
