import { z } from "zod";
import { customerWorkOfferScopeSchema } from "./customer-work";
import { orderWorkFulfillmentSchema } from "./order-work";
import { storePageSchema } from "./store";
import type {
  IStoreOrderRow,
  IOrderPhysicalEvent,
  IModel as IEcommerceOrder,
} from "@sps/ecommerce/models/order/sdk/model";
import type { IModel as ISocialProfile } from "@sps/social/models/profile/sdk/model";
import type { ICrmWorkspaceTask } from "./crm-workspace";

export const storeOrdersSchema = storePageSchema.extend({
  customerId: z.uuid().optional(),
});

export interface IStoreOrder extends Pick<IEcommerceOrder, "id" | "status"> {
  createdAt: string;
}

export const storeOrderSchema = z.object({
  storeId: z.uuid(),
  orderId: z.uuid(),
});

export interface IStoreOrderQuery extends z.input<typeof storeOrderSchema> {}

export interface IStoreOrderContents {
  resultFiles?: Array<{
    id: string;
    mime?: string;
    name?: string;
    createdAt: string;
    original?: true;
  }>;
  lines: Array<{
    id: string;
    productId: string;
    title: Record<string, string | undefined> | null;
    name: string;
    quantity: number;
    destination: {
      address?: string;
      region?: string;
      pickupPointId?: string;
      coordinates?: { latitude: number; longitude: number };
    };
  }>;
  comment: string | null;
  trackingNumber: string | null;
  payments?: Array<{
    id: string;
    status: string;
    currency: string | null;
    amount: number | null;
    paid: number | null;
    invoices: Array<{ id: string; status: string }>;
  }>;
}

export interface IStoreOrderDetail extends IStoreOrder, IStoreOrderContents {
  customers: Array<{
    subjectId: string;
    name: string;
    profile?: Pick<ISocialProfile, "slug" | "title" | "subtitle">;
  }>;
  tasks: Array<Pick<ICrmWorkspaceTask, "id" | "label">>;
}

export interface IStoreOrderPage {
  items: IStoreOrderRow[];
  total: number;
  nextOffset?: number;
}

const participantIds = z.array(z.uuid()).max(100).optional();

export const storeOpenOrderWorkSchema = z.object({
  storeId: z.uuid(),
  orderId: z.uuid(),
  participantIds,
});

export interface IStoreOpenOrderWorkInput extends z.input<
  typeof storeOpenOrderWorkSchema
> {}

export interface IStoreOpenOrderWorkResult {
  kind: "open-order-work";
  data: { id: string };
}

export const storeAskOfferSchema = customerWorkOfferScopeSchema.extend({
  operationKey: z.uuid(),
  participantIds,
});

export interface IStoreAskOfferInput extends z.input<
  typeof storeAskOfferSchema
> {}

export interface IStoreAskOfferResult {
  kind: "start-work";
  data: { id: string; chatId: string; threadId: string };
}

export const storeAddOfferSchema = customerWorkOfferScopeSchema.extend({
  operationKey: z.uuid(),
  participantIds,
});

export interface IStoreAddOfferInput extends z.input<
  typeof storeAddOfferSchema
> {}

export interface IStoreAddOfferResult {
  kind: "start-work";
  data: { id: string; chatId: string; threadId: string };
}

export const storeFulfillSchema = orderWorkFulfillmentSchema.extend({
  orderId: z.uuid(),
});

export interface IStoreFulfillInput extends z.input<
  typeof storeFulfillSchema
> {}

export interface IStoreFulfillResult {
  kind: "fulfill";
  data: IOrderPhysicalEvent;
}
