export * from "./diagnostics";
export * from "./ecommerce-catalog";
export * from "./store-catalog-directories";
export * from "./store-product-relations";
export {
  articleCreateSchema,
  parseArticleContent,
  articleDivider,
  type IArticleContentInput,
  type IArticleCreateInput,
  type IArticleCreateResult,
} from "./blog-module-article-create";
export * from "./ecommerce-cart-selection";
export * from "./ecommerce-product-purchase";
import type { ISelectSchema } from "@sps/rbac/models/subject/backend/repository/database";
export type IModel = ISelectSchema;
export {
  type IInsertSchema,
  insertSchema,
  selectSchema,
} from "@sps/rbac/models/subject/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";
import { route } from "./route";

export interface IPermissionDefault {
  type: string;
  method: string;
  path: string;
  configured: boolean;
}

export type {
  IDiagnosticDetail,
  IDiagnosticEvent,
  IDiagnosticPage,
  IDiagnosticQuery,
  IDiagnosticRow,
  IDiagnosticSummary,
  IDiagnosticWindow,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;

export { route };
export const orderPaymentIntentsRoute = `${route}/ecommerce-module/orders/payment-intents`;
export * from "./variants";
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
export * from "./ai-reaction-request";
export * from "./transaction";
export * from "./wallet-accounts";
export * from "./wallet-paths";
export * from "./ai-execution-action";
export * from "./ai-thread-preferences";
export * from "./ai-thread-context";
export * from "./telegram-personal-ai-agent";
export * from "./telegram-command-topic";

export * from "./token-revocation";
export * from "./store";
export * from "./store-order";
export * from "./store-customer";
export * from "./store-employee";
export * from "./store-task-options";
export * from "./crm-workspace";
export * from "./store-funnel";
export * from "./store-task";
export * from "./ecommerce-store-paths";

export * from "./attached-product";
export * from "./customer-work";
export * from "./storefront";
export * from "./customer-order";

export * from "./order-work";
export * from "./protected-file";
export * from "./article-access";
export * from "./blog-module-article-private-files";
export * from "./blog-module-article-paths";
export * from "./blog-module-article";
export * from "./blog-module-article-access-products";
