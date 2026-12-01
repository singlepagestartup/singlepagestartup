export * from "./ecommerce-catalog";
export * from "./store-catalog-directories";
export * from "./store-product-relations";
export {
  articleCreateSchema,
  type IArticleCreateInput,
  type IArticleCreateResult,
} from "./blog-article-create";
export * from "./ecommerce-cart-selection";
export * from "./ecommerce-product-purchase";
export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/rbac/models/subject/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export interface IPermissionDefault {
  type: string;
  method: string;
  path: string;
  configured: boolean;
}

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;

export function configuredSubjectApiHost(host = serverHost): string {
  const requestedHost = host.replace(/\/$/, "");
  const base = [serverHost, clientHost]
    .map((value) => value.replace(/\/$/, ""))
    .find((value) => value === requestedHost);
  if (!base)
    throw new Error("Validation error. Expected a configured API host");
  return base;
}

export const route = "/api/rbac/subjects";
export const orderPaymentIntentsRoute = `${route}/ecommerce-module/orders/payment-intents`;
export const variants = [
  "hidden",
  "me-account",
  "me-blog-module-article-create-default",

  "authentication-email-and-password-reset-password-form-default",
  "authentication-email-and-password-forgot-password-form-default",
  "authentication-email-and-password-registration-form-default",
  "authentication-email-and-password-authentication-form-default",
  "me-social-module-profile-id-update-ai-chat",
  "me-social-module-profile-id-avatar-update-ai-chat",
  "me-identity-id-settings-ai-chat",
  "me-social-module-profile-list-settings-ai-chat",
  "me-identity-list-settings-ai-chat",

  "me-social-module-profile-id-chat-id-thread-id-message-list-ai-chat",
  "me-social-module-profile-id-chat-id-thread-id-message-create-ai-chat",
  "me-social-module-profile-id-chat-id-thread-id-knowledge-module-source-id-update-ai-chat",
  "me-social-module-profile-id-chat-id-thread-id-knowledge-module-source-list-document-ai-chat",
  "me-social-module-profile-id-chat-id-thread-id-download-ai-chat",

  "me-crm-module-form-request-create",
  "me-ecommerce-module-order-list-ai-chat",
  "me-account-menu-default",
  "me-social-module-profile-id-chat-id-thread-id-ai-chat",
  "default",
  "agent",
  "provider-agent",
];
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
export * from "./ai-reaction-request";
export * from "./wallet-accounts";
export * from "./ai-execution-action";
export * from "./ai-thread-preferences";
export * from "./ai-thread-context";
export * from "./telegram-personal-ai-agent";

export * from "./token-revocation";
export * from "./crm-workspace";

export * from "./customer-work";
export * from "./storefront";
export * from "./customer-order";

export * from "./order-work";
export * from "./protected-file";
