import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  type NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

import type { z } from "zod";
import type { ITransactionDetails as Transaction } from "@sps/billing/models/transaction/sdk/model";
import type {
  subjectTransactionSchema,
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

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
export const route = "/api/rbac/subjects-to-billing-module-transactions";
export * from "./variants";
export type IModel = z.infer<typeof subjectTransactionSchema>;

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
  taskId: string;
  budget: string | null;
  runBudget: string | null;
  eventId: string | null;
  stageId: string | null;
  providerWalletId: string | null;
  workFunding: IWorkFundingSnapshot | null;
  settlement:
    | (NonNullable<Transaction["settlement"]> & { providerSubjectId?: string })
    | null;
};
