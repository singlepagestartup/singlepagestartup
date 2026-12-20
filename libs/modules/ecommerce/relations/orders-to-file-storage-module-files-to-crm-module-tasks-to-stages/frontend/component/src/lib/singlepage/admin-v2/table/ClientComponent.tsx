"use client";

import { useAdminRecords } from "@sps/ecommerce/relations/orders-to-file-storage-module-files-to-crm-module-tasks-to-stages/sdk/client";
import { readOnlyRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";
import type { IComponentProps } from "./interface";

const { Table } = readOnlyRelationTable(useAdminRecords);

export function Component({ relationTable }: IComponentProps) {
  return <Table {...relationTable} />;
}
