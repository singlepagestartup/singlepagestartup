"use client";

import { useAdminRecords } from "@sps/crm/models/stage/sdk/client";
import { ReadOnlyForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/read-only";
import { columns } from "../fields";
import type { IComponentProps } from "./interface";

export function Component({ data, language }: IComponentProps) {
  return (
    <ReadOnlyForm
      id={data.id}
      language={language}
      module="crm"
      name="stage"
      type="model"
      title="View Stage"
      columns={columns}
      useRecords={useAdminRecords}
    />
  );
}
