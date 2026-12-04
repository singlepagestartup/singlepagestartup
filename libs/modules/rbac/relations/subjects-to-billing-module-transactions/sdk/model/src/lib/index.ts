import type { z } from "zod";
import type { ITransactionDetails as Transaction } from "@sps/billing/models/transaction/sdk/model";
import type { IModel as TaskLink } from "@sps/crm/relations/tasks-to-billing-module-transactions/sdk/model";
import type {
  adminRecordSchema,
  IProviderWork,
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
  storeId: string;
  senderWalletId: string;
  recipientWalletId: string;
  advanceRecipientWalletId: string | null;
  providerWork: IProviderWork | null;
  actorId: string;
  operationKey: string;
  senderId: string;
  recipientId: string;
  advanceRecipientId: string | null;
  reservationId: string | null;
  eventId: string | null;
  stageId: string | null;
  providerWalletId: string | null;
  workFunding: IWorkFundingSnapshot | null;
  settlement:
    | (NonNullable<Transaction["settlement"]> & { providerSubjectId?: string })
    | null;
} & Pick<TaskLink, "taskId" | "budget" | "runBudget">;
