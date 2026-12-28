import { z } from "zod";
import { storePageSchema } from "./store";
import type { IModel as ISocialProfile } from "@sps/social/models/profile/sdk/model";

export const storeCustomerSchema = z.object({
  storeId: z.uuid(),
  customerId: z.uuid(),
});

export interface IStoreCustomerQuery extends z.input<
  typeof storeCustomerSchema
> {}

export interface IStoreCustomer extends Pick<
  ISocialProfile,
  "title" | "subtitle"
> {
  subjectId: string;
  subjectSlug: string;
  profileSlug: string | null;
  orderCount: number;
}

export interface IStoreCustomerPage {
  items: IStoreCustomer[];
  total: number;
}
