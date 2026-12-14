export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/rbac/models/widget/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/rbac/widgets";
export const variants = [
  "subject-me-wallet-accounts",
  "subject-ecommerce-module-service-list-default",
  "subject-ecommerce-module-service-detail-default",
  "subject-ecommerce-module-service-consultant-default",
  "subject-me-blog-module-publication-workspace",
  "subject-me-blog-module-publication-editor",
  "subject-me-blog-module-publication-products",
  "subject-me-crm-module-store-workspace",
  "subject-me-ecommerce-module-offer-create",
  "hidden",
  "subject-me-blog-module-article-create",
  "subject-me-social-module-profile-chat-overview-default",
  "subject-me-social-module-profile-chat-list-default",
  "subject-me-ecommerce-module-product-list-default",
  "subject-me-ecommerce-module-product-overview-default",
  "subject-me-ecommerce-module-category-overview-default",
  "subject-me-ecommerce-module-store-overview-default",
  "subject-me-ecommerce-module-store-orders",
  "subject-me-ecommerce-module-store-wallets",
  "subject-me-ecommerce-module-store-settings",
  "subject-ecommerce-order",
  "subject-ecommerce-product-list-default",
  "subject-me-crm-module-form-request-create",
  "subject-me-authentication-reset-password-default",
  "subject-me-authentication-forgot-password-default",
  "subject-me-authentication-registration-default",
  "subject-me-authentication-select-method-default",
  "subject-me-profile-settings",
  "default",
  "subject-authentication-email-and-password-forgot-password-form-default",
  "subject-authentication-select-method-default",
  "subject-authentication-email-and-password-registration-form-default",
  "subject-authentication-email-and-password-reset-password-form-default",
  "subject-overview-default",
  "subject-list-default",
  "subject-list-social-module-profile-default",
  "subject-identity-settings-default",
  "subject-authentication-logout-action-default",
  "subject-overview-ecommerce-module-product-list-default",
  "subject-overview-social-module-profile-overview-default",
];
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
