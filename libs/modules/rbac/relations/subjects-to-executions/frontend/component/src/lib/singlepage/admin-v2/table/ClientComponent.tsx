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
} from "@sps/rbac/relations/subjects-to-executions/sdk/client";
import { route } from "@sps/rbac/relations/subjects-to-executions/sdk/model";
import type { IModel } from "@sps/rbac/relations/subjects-to-executions/sdk/model";
import type { IComponentProps, IStandaloneTableProps } from "./interface";
import { editableRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";

const roleColumns: IReadOnlyTableColumn<IModel>[] = [
  {
    label: "Role",
    cell: (row) => <span className="capitalize">{row.variant}</span>,
  },
  { label: "Origin", cell: (row) => (row.origin ? "Yes" : "—") },
];
const subjectColumns: IReadOnlyTableColumn<IModel>[] = [
  { label: "Subject ID", cell: (row) => <code>{row.subjectId}</code> },
  ...roleColumns,
];

function StandaloneTable({
  apiProps,
  language,
  isServer,
  variant: _variant,
  show,
  executionHref,
  ...navigation
}: IStandaloneTableProps) {
  const columns = useMemo<IReadOnlyTableColumn<IModel>[]>(
    () =>
      show === "subject"
        ? subjectColumns
        : [
            {
              label: "Execution ID",
              cell: ({ executionId }) =>
                executionHref ? (
                  <Link
                    className="font-mono text-xs text-primary underline underline-offset-2"
                    href={executionHref(executionId)}
                  >
                    {executionId}
                  </Link>
                ) : (
                  executionId
                ),
            },
            ...roleColumns,
          ],
    [executionHref, show],
  );

  return (
    <ReadOnlyTable
      key={apiProps.params.filters.and[0].value + ":" + show}
      module="rbac"
      name="subjects-to-executions"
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
        { column: "executionId", match: "uuid" },
        { column: "variant", match: "text" },
      ]}
      title={show === "subject" ? "Subjects" : "Executions"}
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
