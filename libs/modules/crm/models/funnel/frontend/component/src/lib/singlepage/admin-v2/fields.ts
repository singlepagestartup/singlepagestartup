import type { IModel } from "@sps/crm/models/funnel/sdk/model";
import type {
  IReadOnlyTableColumn,
  IReadOnlyTableSearchField,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";

export const columns: readonly IReadOnlyTableColumn<IModel>[] = [
  { label: "ID", cell: (record) => record.id },
  { label: "Name", cell: (record) => record.name },
  { label: "Kind", cell: (record) => record.kind },
  { label: "Store ID", cell: (record) => record.storeId },
];

export const searchableFields: readonly IReadOnlyTableSearchField[] = [
  { column: "id", match: "uuid" },
  { column: "name", match: "text" },
  { column: "kind", match: "exact" },
  { column: "storeId", match: "uuid" },
];
