"use client";

import { useAdminRecords } from "@sps/crm/models/stage/sdk/client";
import { ReadOnlyTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import { columns, searchableFields } from "../fields";
import type { IComponentProps } from "./interface";

export function Component({ detailsForm, language }: IComponentProps) {
  return (
    <ReadOnlyTable
      language={language}
      module="crm"
      name="stage"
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
