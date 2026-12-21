import type { IModel } from "@sps/crm/models/task/sdk/model";
import type {
  IReadOnlyTableColumn,
  IReadOnlyTableSearchField,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";

export const columns: readonly IReadOnlyTableColumn<IModel>[] = [
  { label: "ID", cell: (record) => record.id },
  { label: "Status", cell: (record) => record.status },
  { label: "Stage", cell: (record) => record.stageId },
  { label: "Revision", cell: (record) => record.revision },
];

export const searchableFields: readonly IReadOnlyTableSearchField[] = [
  { column: "id", match: "uuid" },
  { column: "status", match: "exact" },
  { column: "stageId", match: "text" },
];
