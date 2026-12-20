"use client";

import { useAdminRecords } from "@sps/crm/models/task/sdk/client";
import { ReadOnlyForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/read-only";
import { columns } from "../fields";
import type { IComponentProps } from "./interface";

export function Component({ data, language }: IComponentProps) {
  return (
    <ReadOnlyForm
      id={data.id}
      language={language}
      module="crm"
      name="task"
      type="model"
      title="View Task"
      columns={columns}
      useRecords={useAdminRecords}
    />
  );
}
