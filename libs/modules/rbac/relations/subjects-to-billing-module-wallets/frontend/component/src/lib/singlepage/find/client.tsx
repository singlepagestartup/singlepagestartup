"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";
import { useAdminRecords } from "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/client";
import type { IModel } from "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/model";
import {
  ReadOnlyTable,
  type IReadOnlyTableColumn,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";

import type { IComponentProps } from "./interface";

function columnsFor(
  language: string,
  show: NonNullable<IComponentProps["show"]>,
): IReadOnlyTableColumn<IModel>[] {
  const peer: IReadOnlyTableColumn<IModel> =
    show === "subject"
      ? { label: "Subject ID", cell: (row) => <code>{row.subjectId}</code> }
      : {
          label: "Wallet",
          cell: (row) => (
            <Link
              className="underline"
              href={`/${language}${ADMIN_BASE_PATH}/billing/wallet/${row.billingModuleWalletId}`}
            >
              {row.billingModuleWalletId}
            </Link>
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

export function Component({
  apiProps,
  language,
  isServer,
  variant: _variant,
  show = "wallet",
  ...navigation
}: IComponentProps) {
  const columns = useMemo(() => columnsFor(language, show), [language, show]);
  return (
    <ReadOnlyTable
      key={apiProps.params.filters.and[0].value + ":" + show}
      module="rbac"
      name="subjects-to-billing-module-wallets"
      type="relation"
      language={language}
      isServer={isServer}
      useRecords={useAdminRecords}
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
