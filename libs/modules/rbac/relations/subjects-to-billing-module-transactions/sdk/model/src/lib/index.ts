import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  type NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

import type { ITransactionReceipt } from "@sps/billing/models/transaction/sdk/model";
import type {
  ISelectSchema,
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
export const participantsRoute = `${route}/participants`;
export * from "./variants";
export type IModel = ISelectSchema;

export interface ISubjectTransactionParticipants extends IModel {
  storeId: string | null;
  senderId: string | null;
  recipientId: string | null;
  advanceRecipientId: string | null;
}

export type IWorkReceipt = Omit<
  ITransactionReceipt,
  "operationKey" | "settlement"
> & {
  storeId: string;
  senderWalletId: string;
  recipientWalletId: string;
  advanceRecipientWalletId: string | null;
  providerWork: IProviderWork | null;
  actorId: string;
  operationKey: string;
  senderId: string | null;
  recipientId: string | null;
  advanceRecipientId: string | null;
  reservationId: string | null;
  taskId: string | null;
  budget: string | null;
  runBudget: string | null;
  eventId: string | null;
  stageId: string | null;
  providerWalletId: string | null;
  workFunding: IWorkFundingSnapshot | null;
  settlement:
    | (NonNullable<ITransactionReceipt["settlement"]> & {
        providerSubjectId?: string;
      })
    | null;
};
