"use client";

import { useMemo } from "react";
import Link from "next/link";
import { api as currencyApi } from "@sps/billing/models/currency/sdk/client";
import { useAdminRecords } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/sdk/client";
import type { IModel } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/sdk/model";
import {
  ReadOnlyTable,
  type IReadOnlyTableColumn,
  type IReadOnlyTableQueryProps,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";

import type { IComponentProps } from "./interface";

const roles: Record<string, string> = {
  servicing: "Servicing bank",
  revenue: "Revenue",
  "work-funding": "Work funding",
  commission: "Commission",
  exchange: "Exchange",
  "bank-settlement": "Bank settlement",
};

interface IAssignment extends IModel {
  currencyTitle?: string;
}

function columnsFor(
  language: string,
  billingModuleWalletHref?: IComponentProps["billingModuleWalletHref"],
): IReadOnlyTableColumn<IAssignment>[] {
  return [
    {
      label: "Wallet",
      cell: ({ walletId }) =>
        billingModuleWalletHref ? (
          <Link className="underline" href={billingModuleWalletHref(walletId)}>
            {walletId}
          </Link>
        ) : (
          walletId
        ),
    },
    { label: "Purpose", cell: (row) => roles[row.variant] ?? row.variant },
    {
      label: "Currency",
      cell: (row) =>
        row.currencyId
          ? (row.currencyTitle ?? row.currencyId)
          : "All accepted currencies",
    },
    {
      label: "Starts",
      cell: (row) => new Date(row.startsAt).toLocaleString(language),
    },
    {
      label: "Ends",
      cell: (row) =>
        row.endsAt ? new Date(row.endsAt).toLocaleString(language) : "Active",
    },
  ];
}

function useStoreWallets(props: IReadOnlyTableQueryProps) {
  const query = useAdminRecords(props);
  const assignments = query.status === "success" ? query.data : undefined;
  const visible = assignments?.slice(0, Number(props.params?.limit) - 1) ?? [];
  const currencyIds = [
    ...new Set(
      visible.flatMap((row) => (row.currencyId ? [row.currencyId] : [])),
    ),
  ];
  const currencies = currencyApi.find({
    params: {
      filters: {
        and: [{ column: "id", method: "inArray", value: currencyIds }],
      },
      limit: currencyIds.length,
    },
    reactQueryOptions: {
      enabled:
        props.reactQueryOptions?.enabled !== false && currencyIds.length > 0,
    },
  });
  const visibleCurrencies = currencies.isSuccess ? currencies.data : undefined;
  const data = useMemo(() => {
    const byId = new Map(visibleCurrencies?.map((row) => [row.id, row.title]));
    return assignments?.map((row) => ({
      ...row,
      currencyTitle: row.currencyId ? byId.get(row.currencyId) : undefined,
    }));
  }, [assignments, visibleCurrencies]);
  return { data, status: query.status };
}

export function Component({
  apiProps,
  language,
  billingModuleWalletHref,
  leftModelAdminForm,
  leftModelAdminFormLabel,
  rightModelAdminForm,
  rightModelAdminFormLabel,
}: IComponentProps) {
  const columns = useMemo(
    () => columnsFor(language, billingModuleWalletHref),
    [language, billingModuleWalletHref],
  );
  return (
    <ReadOnlyTable
      module="ecommerce"
      name="stores-to-billing-module-wallets"
      type="relation"
      language={language}
      isServer={false}
      useRecords={useStoreWallets}
      leftModelAdminForm={leftModelAdminForm}
      leftModelAdminFormLabel={leftModelAdminFormLabel}
      rightModelAdminForm={rightModelAdminForm}
      rightModelAdminFormLabel={rightModelAdminFormLabel}
      apiProps={{
        params: {
          ...apiProps.params,
          orderBy: {
            and: [
              { column: "startsAt", method: "desc" },
              { column: "id", method: "desc" },
            ],
          },
        },
      }}
      searchableFields={[
        { column: "id", match: "uuid" },
        { column: "walletId", match: "uuid" },
        { column: "currencyId", match: "uuid" },
        { column: "variant", match: "text" },
      ]}
      title="Wallet assignments"
      columns={columns}
    />
  );
}
