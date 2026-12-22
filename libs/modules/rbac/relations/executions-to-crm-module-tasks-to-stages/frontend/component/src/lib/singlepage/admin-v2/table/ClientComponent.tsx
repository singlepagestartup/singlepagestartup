"use client";

import {
  ReadOnlyTable,
  type IReadOnlyTableColumn,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import {
  api,
  Provider,
} from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/sdk/client";
import { route } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/sdk/model";
import type { IModel } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/sdk/model";
import type { IComponentProps, IStandaloneTableProps } from "./interface";
import { editableRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";

const columns: IReadOnlyTableColumn<IModel>[] = [
  {
    label: "Task stage ID",
    cell: (row) => <code>{row.crmModuleTaskStageId}</code>,
  },
  {
    label: "Variant",
    cell: (row) => row.variant,
  },
];

function StandaloneTable({ apiProps, language }: IStandaloneTableProps) {
  return (
    <ReadOnlyTable
      key={apiProps.params.filters.and[0].value}
      module="rbac"
      name="executions-to-crm-module-tasks-to-stages"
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
        { column: "crmModuleTaskStageId", match: "uuid" },
      ]}
      title="CRM task stages"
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
