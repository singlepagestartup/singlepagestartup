"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  api,
  Provider,
} from "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/client";
import { route } from "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/model";
import type { IModel } from "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/model";
import {
  ReadOnlyTable,
  type IReadOnlyTableColumn,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";

import type { IComponentProps, IStandaloneTableProps } from "./interface";
import { editableRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";

function columnsFor(
  billingModuleWalletHref: IStandaloneTableProps["billingModuleWalletHref"],
  show: NonNullable<IStandaloneTableProps["show"]>,
): IReadOnlyTableColumn<IModel>[] {
  const peer: IReadOnlyTableColumn<IModel> =
    show === "subject"
      ? { label: "Subject ID", cell: (row) => <code>{row.subjectId}</code> }
      : {
          label: "Wallet",
          cell: ({ billingModuleWalletId }) =>
            billingModuleWalletHref ? (
              <Link
                className="font-mono text-xs text-primary underline underline-offset-2"
                href={billingModuleWalletHref(billingModuleWalletId)}
              >
                {billingModuleWalletId}
              </Link>
            ) : (
              billingModuleWalletId
            ),
        };
  return [
    peer,
    { label: "Title", cell: (row) => row.title ?? "—" },
    { label: "Variant", cell: (row) => row.variant },
    {
      label: "Work payout",
      cell: (row) => (row.workPayout ? "Selected" : "—"),
    },
  ];
}

function StandaloneTable({
  apiProps,
  language,
  isServer,
  variant: _variant,
  show = "wallet",
  billingModuleWalletHref,
  ...navigation
}: IStandaloneTableProps) {
  const columns = useMemo(
    () => columnsFor(billingModuleWalletHref, show),
    [billingModuleWalletHref, show],
  );
  return (
    <ReadOnlyTable
      key={apiProps.params.filters.and[0].value + ":" + show}
      module="rbac"
      name="subjects-to-billing-module-wallets"
      type="relation"
      language={language}
      isServer={isServer}
      useRecords={api.find}
      {...navigation}
      apiProps={{
        params: {
          ...apiProps.params,
          orderBy: {
            and: [
              { column: "createdAt", method: "desc" },
              { column: "id", method: "desc" },
            ],
          },
        },
      }}
      searchableFields={[
        { column: "id", match: "uuid" },
        { column: "subjectId", match: "uuid" },
        { column: "billingModuleWalletId", match: "uuid" },
        { column: "title", match: "text" },
        { column: "variant", match: "text" },
      ]}
      title={show === "subject" ? "Subjects" : "Wallets"}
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
