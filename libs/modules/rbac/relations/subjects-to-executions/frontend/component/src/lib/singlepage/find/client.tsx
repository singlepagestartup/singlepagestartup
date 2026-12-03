"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  ReadOnlyTable,
  type IReadOnlyTableColumn,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import { useAdminRecords } from "@sps/rbac/relations/subjects-to-executions/sdk/client";
import type { IModel } from "@sps/rbac/relations/subjects-to-executions/sdk/model";
import type { IComponentProps } from "./interface";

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

export function Component({
  apiProps,
  language,
  isServer,
  variant: _variant,
  show,
  executionHref,
  ...navigation
}: IComponentProps) {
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
        { column: "executionId", match: "uuid" },
        { column: "variant", match: "text" },
      ]}
      title={show === "subject" ? "Subjects" : "Executions"}
      columns={columns}
    />
  );
}
