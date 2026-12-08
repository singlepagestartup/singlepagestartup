"use client";

import { useAdminRecords } from "@sps/crm/relations/tasks-to-stages-to-billing-module-transactions/sdk/client";
import { readOnlyRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";
import type { IComponentProps } from "./interface";

const { Table } = readOnlyRelationTable(useAdminRecords);

export function Component({ relationTable }: IComponentProps) {
  return <Table {...relationTable} />;
}
