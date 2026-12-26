"use client";

import { useMemo } from "react";
import Link from "next/link";
import { api as billingModuleCurrencyApi } from "@sps/billing/models/currency/sdk/client";
import {
  api,
  Provider,
} from "@sps/ecommerce/relations/stores-to-billing-module-wallets/sdk/client";
import { api as storesToBillingModuleWalletsToBillingModuleCurrenciesApi } from "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-currencies/sdk/client";
import { route } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/sdk/model";
import type { IModel } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/sdk/model";
import {
  ReadOnlyTable,
  type IReadOnlyTableColumn,
  type IReadOnlyTableQueryProps,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";

import type { IComponentProps, IStandaloneTableProps } from "./interface";
import { editableRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";

const roles: Record<string, string> = {
  servicing: "Servicing bank",
  revenue: "Revenue",
  "work-funding": "Work funding",
  commission: "Commission",
  exchange: "Exchange",
  "bank-settlement": "Bank settlement",
};

interface IAssignment extends IModel {
  currencyId?: string;
  currencyTitle?: string;
}

function columnsFor(
  language: string,
  billingModuleWalletHref?: IStandaloneTableProps["billingModuleWalletHref"],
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
          : row.variant === "servicing"
            ? "All accepted currencies"
            : "—",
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
  const query = api.find(props);
  const assignments = query.status === "success" ? query.data : undefined;
  const visible = assignments?.slice(0, Number(props.params?.limit) - 1) ?? [];
  const ids =
    props.params.deleted === "only" ? [] : visible.map(({ id }) => id);
  const links = storesToBillingModuleWalletsToBillingModuleCurrenciesApi.find({
    params: {
      filters: {
        and: [
          {
            column: "storesToBillingModuleWalletsId",
            method: "inArray",
            value: ids,
          },
          { column: "variant", method: "eq", value: "settlement" },
        ],
      },
    },
    reactQueryOptions: {
      enabled: props.reactQueryOptions?.enabled !== false && ids.length > 0,
    },
  });
  const currencyIds = [
    ...new Set(links.data?.map((row) => row.billingModuleCurrencyId)),
  ];
  const currencies = billingModuleCurrencyApi.find({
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
    const assignmentCurrencies = new Map(
      links.data?.map((row) => [
        row.storesToBillingModuleWalletsId,
        row.billingModuleCurrencyId,
      ]),
    );
    return assignments?.map((row) => {
      const currencyId = assignmentCurrencies.get(row.id);
      return {
        ...row,
        currencyId,
        currencyTitle: currencyId ? byId.get(currencyId) : undefined,
      };
    });
  }, [assignments, links.data, visibleCurrencies]);
  return { data, status: query.status };
}

function StandaloneTable({
  apiProps,
  language,
  billingModuleWalletHref,
  detailsForm,
  leftModelAdminForm,
  leftModelAdminFormLabel,
  rightModelAdminForm,
  rightModelAdminFormLabel,
}: IStandaloneTableProps) {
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
      records={api.find.adminRecords}
      detailsForm={detailsForm}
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
        { column: "variant", match: "text" },
      ]}
      title="Wallet assignments"
      columns={columns}
    />
  );
}

const { Table: ScopedTable } = editableRelationTable(
  api.find,
  api.delete,
  route,
  Provider,
);

export function Component(props: IComponentProps) {
  if (props.relationTable) {
    return <ScopedTable {...props.relationTable} />;
  }
  return <StandaloneTable {...props} />;
}
