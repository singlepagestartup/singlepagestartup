"use client";

import {
  ReadOnlyTable,
  type IReadOnlyTableColumn,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import { useAdminRecords } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/sdk/client";
import type { IModel } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/sdk/model";
import type { IComponentProps } from "./interface";

const columns: IReadOnlyTableColumn<IModel>[] = [
  {
    label: "Task stage ID",
    cell: (row) => <code>{row.crmModuleTaskStageId}</code>,
  },
  {
    label: "Triggering event ID",
    cell: (row) => <code>{row.crmModuleTaskStageEventId ?? "—"}</code>,
  },
];

export function Component({ apiProps, language }: IComponentProps) {
  return (
    <ReadOnlyTable
      key={apiProps.params.filters.and[0].value}
      module="rbac"
      name="executions-to-crm-module-tasks-to-stages"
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
        { column: "crmModuleTaskStageId", match: "uuid" },
        { column: "crmModuleTaskStageEventId", match: "uuid" },
      ]}
      title="CRM task stages"
      columns={columns}
    />
  );
}
