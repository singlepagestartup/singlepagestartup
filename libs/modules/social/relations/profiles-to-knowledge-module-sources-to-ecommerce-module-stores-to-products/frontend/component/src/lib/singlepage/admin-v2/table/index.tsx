"use client";

import {
  api,
  useAdminRecords,
  Provider,
} from "@sps/social/relations/profiles-to-knowledge-module-sources-to-ecommerce-module-stores-to-products/sdk/client";
import { route } from "@sps/social/relations/profiles-to-knowledge-module-sources-to-ecommerce-module-stores-to-products/sdk/model";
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
