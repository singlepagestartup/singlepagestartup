import { z } from "zod";
import type { ICustomerWorkView } from "./customer-work";

export const frameworkAgentServicesStoreSlug = "framework-agent-services";
export const agentServicesCatalogPath = "/agent-services/catalog";
export const agentServicesConsultationPrefix = "agent-services-consultation:";

export type TAgentServicesChannel = "web" | "telegram";
export type TAgentServicesTitle = Record<string, string | undefined>;

export interface IAgentServicesCategory {
  id: string;
  slug: string;
  title: TAgentServicesTitle;
}

export interface IAgentServicesService {
  productId: string;
  offerId: string;
  slug: string;
  title: TAgentServicesTitle;
  description?: TAgentServicesTitle;
  pricingLabel?: TAgentServicesTitle;
  categoryIds: string[];
  consultation: boolean;
  order: boolean;
}

export interface IAgentServicesCatalog {
  storeId: string;
  categories: IAgentServicesCategory[];
  services: IAgentServicesService[];
  consultation: boolean;
}

export interface IAgentServicesConversation {
  storeId: string;
  taskId: string;
  chatId: string;
  threadId: string;
  title: string;
  status: ICustomerWorkView["status"];
  orderId?: string;
  productId?: string;
}

export interface IAgentServicesConversations {
  items: IAgentServicesConversation[];
  selectedTaskId?: string;
}

export const agentServicesCommandSchema = z.discriminatedUnion("operation", [
  z
    .object({
      operation: z.literal("open-consultation"),
      productId: z.uuid().optional(),
      operationKey: z.uuid(),
    })
    .strict(),
  z
    .object({
      operation: z.literal("order-service"),
      productId: z.uuid(),
      operationKey: z.uuid(),
    })
    .strict(),
  z
    .object({
      operation: z.literal("resume"),
      taskId: z.uuid(),
    })
    .strict(),
  z.object({ operation: z.literal("exit") }).strict(),
]);
export type TAgentServicesCommand = z.infer<typeof agentServicesCommandSchema>;

export interface IAgentServicesResult {
  view?: ICustomerWorkView;
}
