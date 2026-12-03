import type { ReactElement } from "react";
import type { IReadOnlyTableProps } from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import type { IAdminRecord } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { useAdminRecords } from "@sps/rbac/relations/subjects-to-identities/sdk/client";
import { ProviderIdentityRelations } from "./ProviderIdentityRelations";

jest.mock(
  "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only",
  () => ({
    ReadOnlyTable: () => null,
  }),
);
jest.mock("@sps/rbac/relations/subjects-to-identities/sdk/client", () => ({
  useAdminRecords: jest.fn(),
}));

it.each([
  ["subjectId", "Identity"],
  ["identityId", "Subject"],
] as const)(
  "shows provider associations for the current %s only",
  (endpoint, label) => {
    const id = "00000000-0000-4000-8000-000000000448";
    const table: ReactElement<IReadOnlyTableProps<IAdminRecord>> =
      ProviderIdentityRelations({ endpoint, id, language: "en" });

    expect(table.props.useRecords).toBe(useAdminRecords);
    expect(table.props.apiProps?.params?.filters.and).toEqual([
      { column: endpoint, method: "eq", value: id },
      {
        column: "variant",
        method: "inArray",
        value: [
          "provider-connection",
          "provider-default",
          "provider-assignment",
        ],
      },
    ]);
    expect(table.props.columns.map((column) => column.label)).toEqual([
      "Relation ID",
      "Variant",
      "Owner",
      "Store",
      label,
    ]);
  },
);
