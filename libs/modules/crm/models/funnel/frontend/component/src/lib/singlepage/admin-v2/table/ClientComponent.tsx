"use client";

import { useAdminRecords } from "@sps/crm/models/funnel/sdk/client";
import { ReadOnlyTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import { readOnlyRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";
import { columns, searchableFields } from "../fields";
import type { IComponentProps } from "./interface";

const { Table: ScopedFunnelTable } = readOnlyRelationTable(useAdminRecords);

export function Component({
  detailsForm,
  language,
  relationTable,
}: IComponentProps) {
  if (relationTable) return <ScopedFunnelTable {...relationTable} />;

  return (
    <ReadOnlyTable
      language={language}
      module="crm"
      name="funnel"
      type="model"
      isServer={false}
      columns={columns}
      searchableFields={searchableFields}
      useRecords={useAdminRecords}
      detailsForm={detailsForm}
      apiProps={{
        params: { orderBy: { and: [{ column: "id", method: "asc" }] } },
      }}
    />
  );
}
