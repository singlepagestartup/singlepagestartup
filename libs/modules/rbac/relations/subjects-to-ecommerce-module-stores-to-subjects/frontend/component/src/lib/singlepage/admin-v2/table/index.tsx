"use client";

import {
  api,
  useAdminRecords,
  Provider,
} from "@sps/rbac/relations/subjects-to-ecommerce-module-stores-to-subjects/sdk/client";
import { route } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores-to-subjects/sdk/model";
import { editableRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";
import type { IComponentProps } from "./interface";

const { Table } = editableRelationTable(
  useAdminRecords,
  api.delete,
  route,
  Provider,
);

export function Component({ relationTable }: IComponentProps) {
  return <Table {...relationTable} />;
}
