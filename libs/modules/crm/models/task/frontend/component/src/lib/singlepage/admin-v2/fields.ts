import type { IAdminRecord } from "@sps/crm/models/task/sdk/model";
import type {
  IReadOnlyTableColumn,
  IReadOnlyTableSearchField,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";

export const columns: readonly IReadOnlyTableColumn<IAdminRecord>[] = [
  { label: "ID", cell: (record) => record.id },
  { label: "Status", cell: (record) => record.status },
  { label: "Stage", cell: (record) => record.stageId },
  { label: "Funnel ID", cell: (record) => record.funnelId ?? "—" },
  { label: "Customer ID", cell: (record) => record.customerId ?? "—" },
];

export const searchableFields: readonly IReadOnlyTableSearchField[] = [
  { column: "id", match: "uuid" },
  { column: "status", match: "exact" },
  { column: "stageId", match: "text" },
];
