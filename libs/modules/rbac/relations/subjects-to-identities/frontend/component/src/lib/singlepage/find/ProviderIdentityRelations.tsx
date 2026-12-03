"use client";

import {
  ReadOnlyTable,
  type IReadOnlyTableColumn,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import { useAdminRecords } from "@sps/rbac/relations/subjects-to-identities/sdk/client";
import {
  providerIdentityRelationVariants,
  type IAdminRecord,
} from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import type { IProviderIdentityRelationsProps } from "./interface";

const columns: IReadOnlyTableColumn<IAdminRecord>[] = [
  { label: "Relation ID", cell: (row) => row.id },
  { label: "Variant", cell: (row) => row.variant },
  { label: "Owner", cell: (row) => row.ownerId ?? "—" },
  { label: "Store", cell: (row) => row.storeId ?? "—" },
];

const columnsByEndpoint = {
  subjectId: [
    ...columns,
    { label: "Identity", cell: (row: IAdminRecord) => row.identityId },
  ],
  identityId: [
    ...columns,
    { label: "Subject", cell: (row: IAdminRecord) => row.subjectId },
  ],
};

export function ProviderIdentityRelations({
  language,
  endpoint,
  id,
}: IProviderIdentityRelationsProps) {
  return (
    <ReadOnlyTable
      module="rbac"
      name="subjects-to-identities"
      type="relation"
      language={language}
      isServer={false}
      columns={columnsByEndpoint[endpoint]}
      emptyMessage="No provider associations"
      useRecords={useAdminRecords}
      apiProps={{
        params: {
          filters: {
            and: [
              { column: endpoint, method: "eq", value: id },
              {
                column: "variant",
                method: "inArray",
                value: [...providerIdentityRelationVariants],
              },
            ],
          },
        },
      }}
    />
  );
}
