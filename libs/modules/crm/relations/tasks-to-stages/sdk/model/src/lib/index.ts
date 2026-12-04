import type { ITaskEventDetail } from "./workflow";
import type { ISelectSchema } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
export {
  type IInsertSchema,
  insertSchema,
  selectSchema,
} from "@sps/crm/relations/tasks-to-stages/backend/repository/database";

export interface IModel extends Omit<
  ISelectSchema,
  "externalCause" | "detail"
> {
  detail: ITaskEventDetail;
  actorId: string | null;
  causeId: string | null;
}

export const route = "/api/crm/tasks-to-stages";

export * from "./workflow";
