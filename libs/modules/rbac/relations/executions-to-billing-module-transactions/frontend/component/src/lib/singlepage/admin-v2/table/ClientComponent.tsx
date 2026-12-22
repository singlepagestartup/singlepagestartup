"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  ReadOnlyTable,
  type IReadOnlyTableColumn,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import {
  api,
  Provider,
} from "@sps/rbac/relations/executions-to-billing-module-transactions/sdk/client";
import { route } from "@sps/rbac/relations/executions-to-billing-module-transactions/sdk/model";
import type { IModel } from "@sps/rbac/relations/executions-to-billing-module-transactions/sdk/model";
import type { IComponentProps, IStandaloneTableProps } from "./interface";
import { editableRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";

function StandaloneTable({
  apiProps,
  language,
  billingModuleTransactionHref,
}: IStandaloneTableProps) {
  const columns = useMemo<IReadOnlyTableColumn<IModel>[]>(
    () => [
      {
        label: "Transaction ID",
        cell: ({ billingModuleTransactionId }) =>
          billingModuleTransactionHref ? (
            <Link
              className="font-mono text-xs text-primary underline underline-offset-2"
              href={billingModuleTransactionHref(billingModuleTransactionId)}
            >
              {billingModuleTransactionId}
            </Link>
          ) : (
            billingModuleTransactionId
          ),
      },
      {
        label: "Purpose",
        cell: (row) => <span className="capitalize">{row.variant}</span>,
      },
    ],
    [billingModuleTransactionHref],
  );

  return (
    <ReadOnlyTable
      key={apiProps.params.filters.and[0].value}
      module="rbac"
      name="executions-to-billing-module-transactions"
      type="relation"
      language={language}
      isServer={false}
      useRecords={api.find}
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
