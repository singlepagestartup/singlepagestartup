"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";
import {
  ReadOnlyTable,
  type IReadOnlyTableColumn,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import { useAdminRecords } from "@sps/rbac/relations/executions-to-billing-module-transactions/sdk/client";
import type { IModel } from "@sps/rbac/relations/executions-to-billing-module-transactions/sdk/model";
import type { IComponentProps } from "./interface";

export function Component({ apiProps, language }: IComponentProps) {
  const columns = useMemo<IReadOnlyTableColumn<IModel>[]>(
    () => [
      {
        label: "Transaction ID",
        cell: (row) => (
          <Link
            className="font-mono text-xs text-primary underline underline-offset-2"
            href={`/${language}${ADMIN_BASE_PATH}/billing/transaction/${row.billingModuleTransactionId}`}
          >
            {row.billingModuleTransactionId}
          </Link>
        ),
      },
      {
        label: "Purpose",
        cell: (row) => <span className="capitalize">{row.variant}</span>,
      },
    ],
    [language],
  );

  return (
    <ReadOnlyTable
      key={apiProps.params.filters.and[0].value}
      module="rbac"
      name="executions-to-billing-module-transactions"
      type="relation"
      language={language}
      isServer={false}
      useRecords={useAdminRecords}
      apiProps={{
        params: {
          ...apiProps.params,
          orderBy: { and: [{ column: "id", method: "asc" }] },
        },
      }}
      searchableFields={[
        { column: "id", match: "uuid" },
        { column: "billingModuleTransactionId", match: "uuid" },
        { column: "variant", match: "text" },
      ]}
      title="Billing transactions"
      columns={columns}
    />
  );
}
