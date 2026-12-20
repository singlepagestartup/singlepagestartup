"use client";

import {
  api,
  useAdminRecords,
  Provider,
} from "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-transactions/sdk/client";
import { route } from "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-transactions/sdk/model";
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
