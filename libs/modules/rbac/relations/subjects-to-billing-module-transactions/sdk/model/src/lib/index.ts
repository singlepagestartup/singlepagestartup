import type { z } from "zod";
import type { IModel as Transaction } from "@sps/billing/models/transaction/sdk/model";
import type { IModel as TaskLink } from "@sps/crm/relations/tasks-to-billing-module-transactions/sdk/model";
import type {
  adminRecordSchema,
  ISelectSchema as SubjectLink,
  IWorkFundingSnapshot,
} from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/repository/database";

export {
  type IInsertSchema,
  type IProviderWork,
  type IWorkFundingSnapshot,
  insertSchema,
  selectSchema,
} from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/repository/database";

export const route = "/api/rbac/subjects-to-billing-module-transactions";
export type IModel = z.infer<typeof adminRecordSchema>;

export type IWorkReceipt = Omit<Transaction, "operationKey" | "settlement"> & {
  workFunding: IWorkFundingSnapshot | null;
  settlement:
    | (NonNullable<Transaction["settlement"]> & { providerSubjectId?: string })
    | null;
} & Pick<
    SubjectLink,
    | "storeId"
    | "actorId"
    | "senderId"
    | "recipientId"
    | "advanceRecipientId"
    | "operationKey"
    | "providerWork"
  > &
  Pick<TaskLink, "taskId" | "eventId" | "stageId" | "budget" | "runBudget">;
