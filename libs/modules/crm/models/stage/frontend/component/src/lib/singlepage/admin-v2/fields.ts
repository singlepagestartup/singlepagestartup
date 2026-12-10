import type { IModel } from "@sps/crm/models/stage/sdk/model";
import type {
  IReadOnlyTableColumn,
  IReadOnlyTableSearchField,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";

export const columns: readonly IReadOnlyTableColumn<IModel>[] = [
  { label: "ID", cell: (record) => record.id },
  { label: "Name", cell: (record) => record.name },
  { label: "Key", cell: (record) => record.key },
];

export const searchableFields: readonly IReadOnlyTableSearchField[] = [
  { column: "id", match: "uuid" },
  { column: "name", match: "text" },
  { column: "key", match: "text" },
];
