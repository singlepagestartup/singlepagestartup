import { z } from "zod";
import { storePageSchema, type IStorePageQuery } from "./store";
import type { IModel as ISocialProfile } from "@sps/social/models/profile/sdk/model";

export interface IStoreParticipant {
  id: string;
  name: string;
  kind: "human" | "ai";
  profileId?: string;
}

export const storeEmployeeListSchema = storePageSchema;

export const storeEmployeeDetailSchema = z.object({
  storeId: z.uuid(),
  subjectId: z.uuid(),
});

export interface IStoreEmployeeListQuery extends IStorePageQuery {}

export interface IStoreEmployeeDetailQuery extends z.input<
  typeof storeEmployeeDetailSchema
> {}

export interface IStoreEmployee {
  id: string;
  name: string;
  profileId: string;
}

export interface IStoreEmployeeProfile extends IStoreParticipant {
  canTrain: boolean;
  workPayout?: {
    wallets: { id: string; title: string }[];
    selectedWalletId?: string;
    bankStoreId?: string;
  };
  training?: IStoreEmployeeTraining;
}

export interface IStoreEmployeeListItem extends IStoreParticipant {
  profile?: Pick<ISocialProfile, "title" | "subtitle" | "slug" | "variant">;
}

export interface IStoreEmployeePage {
  total: number;
  items: IStoreEmployeeListItem[];
  nextOffset?: number;
}

export interface IStoreEmployeeChat {
  id: string;
  profileId: string;
  chatId: string;
  threadId: string;
}

export interface IStoreEmployeeTraining extends Omit<IStoreEmployeeChat, "id"> {
  actorProfile: ISocialProfile;
  threads: Array<{ id: string; title: string }>;
}

export const storeCreateEmployeeSchema = z.object({
  storeId: z.uuid(),
  name: z.string().trim().min(1).max(120),
  operationKey: z.uuid(),
});

export interface IStoreCreateEmployeeInput extends z.input<
  typeof storeCreateEmployeeSchema
> {}

export interface IStoreCreateEmployeeResult {
  kind: "create-employee";
  data: IStoreEmployeeChat;
}

export const storeSetEmployeeWorkWalletSchema =
  storeEmployeeDetailSchema.extend({
    walletId: z.uuid().optional(),
  });

export interface IStoreSetEmployeeWorkWalletInput extends z.input<
  typeof storeSetEmployeeWorkWalletSchema
> {}

export interface IStoreSetEmployeeWorkWalletResult {
  kind: "set-employee-work-wallet";
  data: { id: string; walletId: string };
}

export const storeOpenEmployeeChatSchema = storeEmployeeDetailSchema;

export interface IStoreOpenEmployeeChatInput extends z.input<
  typeof storeOpenEmployeeChatSchema
> {}

export interface IStoreOpenEmployeeChatResult {
  kind: "open-employee-chat";
  data: IStoreEmployeeChat;
}

export const storeCreateEmployeeThreadSchema = storeEmployeeDetailSchema.extend(
  {
    title: z.string().trim().min(1).max(120),
    operationKey: z.uuid(),
  },
);

export interface IStoreCreateEmployeeThreadInput extends z.input<
  typeof storeCreateEmployeeThreadSchema
> {}

export interface IStoreCreateEmployeeThreadResult {
  kind: "create-employee-thread";
  data: IStoreEmployeeChat;
}
