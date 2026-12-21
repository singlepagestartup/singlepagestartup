"use client";

import {
  api,
  Provider,
} from "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/client";
import { route } from "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/model";
import { editableRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";
import type { IComponentProps } from "./interface";

const { Table } = editableRelationTable(api.find, api.delete, route, Provider);

export function Component({ relationTable }: IComponentProps) {
  return <Table {...relationTable} />;
}
