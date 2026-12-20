import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/rbac/models/widget/sdk/server";
import {
  policy as policySubjectMeCrmModuleFormRequestCreate,
  render as renderSubjectMeCrmModuleFormRequestCreate,
} from "./subject-me-crm-module-form-request-create";
import {
  policy as policySubjectMeEcommerceModuleTokenFind,
  render as renderSubjectMeEcommerceModuleTokenFind,
} from "./subject-me-ecommerce-module-token-find";
import {
  policy as policySubjectMeEcommerceModuleProductListDefault,
  render as renderSubjectMeEcommerceModuleProductListDefault,
} from "./subject-me-ecommerce-module-product-list-default";
import {
  policy as policySubjectMeEcommerceModuleProductOverviewDefault,
  render as renderSubjectMeEcommerceModuleProductOverviewDefault,
} from "./subject-me-ecommerce-module-product-overview-default";
import {
  policy as policySubjectMeEcommerceModuleCategoryOverviewDefault,
  render as renderSubjectMeEcommerceModuleCategoryOverviewDefault,
} from "./subject-me-ecommerce-module-category-overview-default";
import {
  policy as policySubjectEcommerceModuleServiceListDefault,
  render as renderSubjectEcommerceModuleServiceListDefault,
} from "./subject-ecommerce-module-service-list-default";
import {
  policy as policySubjectEcommerceModuleServiceDetailDefault,
  render as renderSubjectEcommerceModuleServiceDetailDefault,
} from "./subject-ecommerce-module-service-detail-default";
import {
  policy as policySubjectEcommerceModuleServiceConsultantDefault,
  render as renderSubjectEcommerceModuleServiceConsultantDefault,
} from "./subject-ecommerce-module-service-consultant-default";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderSubjectMeWalletAccounts } from "./subject-me-wallet-accounts";
import { render as renderSubjectMeCrmModuleStoreWorkspace } from "./subject-me-crm-module-store-workspace";
import { render as renderSubjectMeEcommerceModuleOfferCreate } from "./subject-me-ecommerce-module-offer-create";
import { render as renderSubjectMeBlogModuleArticleCreate } from "./subject-me-blog-module-article-create";
import { render as renderSubjectMeBlogModulePublicationProducts } from "./subject-me-blog-module-publication-products";
import { render as renderSubjectMeBlogModulePublicationEditor } from "./subject-me-blog-module-publication-editor";
import { render as renderSubjectMeBlogModulePublicationWorkspace } from "./subject-me-blog-module-publication-workspace";
import { render as renderSubjectMeSocialModuleProfileChatOverviewDefault } from "./subject-me-social-module-profile-chat-overview-default";
import { render as renderSubjectMeSocialModuleProfileChatListDefault } from "./subject-me-social-module-profile-chat-list-default";
import { render as renderSubjectMeEcommerceModuleStoreOverviewDefault } from "./subject-me-ecommerce-module-store-overview-default";
import { render as renderSubjectMeEcommerceModuleStoreOrders } from "./subject-me-ecommerce-module-store-orders";
import { render as renderSubjectMeEcommerceModuleStoreWallets } from "./subject-me-ecommerce-module-store-wallets";
import { render as renderSubjectMeEcommerceModuleStoreSettings } from "./subject-me-ecommerce-module-store-settings";
import { render as renderSubjectEcommerceOrder } from "./subject-ecommerce-order";
import { render as renderSubjectEcommerceProductListDefault } from "./subject-ecommerce-product-list-default";
import { render as renderSubjectMeAuthenticationResetPasswordDefault } from "./subject-me-authentication-reset-password-default";
import { render as renderSubjectMeAuthenticationForgotPasswordDefault } from "./subject-me-authentication-forgot-password-default";
import { render as renderSubjectMeAuthenticationRegistrationDefault } from "./subject-me-authentication-registration-default";
import { render as renderSubjectMeAuthenticationSelectMethodDefault } from "./subject-me-authentication-select-method-default";
import { render as renderSubjectMeProfileSettings } from "./subject-me-profile-settings";
import { render as renderSubjectAuthenticationEmailAndPasswordForgotPasswordFormDefault } from "./subject-authentication-email-and-password-forgot-password-form-default";
import { render as renderSubjectAuthenticationSelectMethodDefault } from "./subject-authentication-select-method-default";
import { render as renderSubjectAuthenticationEmailAndPasswordRegistrationFormDefault } from "./subject-authentication-email-and-password-registration-form-default";
import { render as renderSubjectAuthenticationEmailAndPasswordResetPasswordFormDefault } from "./subject-authentication-email-and-password-reset-password-form-default";
import { render as renderSubjectOverviewDefault } from "./subject-overview-default";
import { render as renderSubjectListDefault } from "./subject-list-default";
import { render as renderSubjectListSocialModuleProfileDefault } from "./subject-list-social-module-profile-default";
import { render as renderSubjectIdentitySettingsDefault } from "./subject-identity-settings-default";
import { render as renderSubjectAuthenticationLogoutActionDefault } from "./subject-authentication-logout-action-default";
import { render as renderSubjectOverviewEcommerceModuleProductListDefault } from "./subject-overview-ecommerce-module-product-list-default";
import { render as renderSubjectOverviewSocialModuleProfileOverviewDefault } from "./subject-overview-social-module-profile-overview-default";
import { render as renderSubjectMeCrmModuleStoreFunnelCreate } from "./subject-me-crm-module-store-funnel-create";
import { render as renderSubjectMeCrmModuleStoreFunnelEdit } from "./subject-me-crm-module-store-funnel-edit";
import { render as renderSubjectMeCrmModuleStoreFunnelList } from "./subject-me-crm-module-store-funnel-list";
import { render as renderSubjectMeCrmModuleTaskCreate } from "./subject-me-crm-module-task-create";
import { render as renderSubjectMeCrmModuleTaskDetail } from "./subject-me-crm-module-task-detail";
import { render as renderSubjectMeCustomerOrder } from "./subject-me-customer-order";
import { render as renderSubjectMeCustomerOrders } from "./subject-me-customer-orders";
import { render as renderSubjectMeEcommerceModuleStoreCreate } from "./subject-me-ecommerce-module-store-create";
import { render as renderSubjectMeEcommerceModuleStoreCustomerDetail } from "./subject-me-ecommerce-module-store-customer-detail";
import { render as renderSubjectMeEcommerceModuleStoreCustomers } from "./subject-me-ecommerce-module-store-customers";
import { render as renderSubjectMeEcommerceModuleStoreEmployeeCreate } from "./subject-me-ecommerce-module-store-employee-create";
import { render as renderSubjectMeEcommerceModuleStoreEmployeeDetail } from "./subject-me-ecommerce-module-store-employee-detail";
import { render as renderSubjectMeEcommerceModuleStoreEmployees } from "./subject-me-ecommerce-module-store-employees";
import { render as renderSubjectMeEcommerceModuleStoreOrderDetail } from "./subject-me-ecommerce-module-store-order-detail";
import { render as renderSubjectMeEcommerceModuleStoreProductAttributeKeys } from "./subject-me-ecommerce-module-store-product-attribute-keys";
import { render as renderSubjectMeEcommerceModuleStoreProductAttributes } from "./subject-me-ecommerce-module-store-product-attributes";
import { render as renderSubjectMeEcommerceModuleStoreProductCategories } from "./subject-me-ecommerce-module-store-product-categories";
import { render as renderSubjectMeEcommerceModuleStoreProductCreate } from "./subject-me-ecommerce-module-store-product-create";
import { render as renderSubjectMeEcommerceModuleStoreProductDetail } from "./subject-me-ecommerce-module-store-product-detail";
import { render as renderSubjectMeEcommerceModuleStoreProductEdit } from "./subject-me-ecommerce-module-store-product-edit";
import { render as renderSubjectMeEcommerceModuleStoreProducts } from "./subject-me-ecommerce-module-store-products";
import { render as renderAiChatLanding } from "./ai-chat-landing";
import { render as renderSubjectMeCrmModuleFormSupportAiChat } from "./subject-me-crm-module-form-support-ai-chat";
import { render as renderSubjectMeSocialModuleProfileCreateAiChat } from "./subject-me-social-module-profile-create-ai-chat";
import { render as renderSubjectMeSocialModuleProfileIdChatIdThreadCreateAiChat } from "./subject-me-social-module-profile-id-chat-id-thread-create-ai-chat";
import { render as renderSubjectMeSocialModuleProfileIdChatIdThreadIdAiChat } from "./subject-me-social-module-profile-id-chat-id-thread-id-ai-chat";
import { render as renderSubjectMeSocialModuleProfileIdSettingsAiChat } from "./subject-me-social-module-profile-id-settings-ai-chat";
import { render as renderSubjectOverviewEcommerceModuleProductListCardDefault } from "./subject-overview-ecommerce-module-product-list-card-default";

export const content = {
  api,
  variants: {
    "subject-me-crm-module-form-request-create":
      policySubjectMeCrmModuleFormRequestCreate,
    "subject-me-ecommerce-module-token-find":
      policySubjectMeEcommerceModuleTokenFind,
    "subject-me-ecommerce-module-product-list-default":
      policySubjectMeEcommerceModuleProductListDefault,
    "subject-me-ecommerce-module-product-overview-default":
      policySubjectMeEcommerceModuleProductOverviewDefault,
    "subject-me-ecommerce-module-category-overview-default":
      policySubjectMeEcommerceModuleCategoryOverviewDefault,
    "subject-ecommerce-module-service-list-default":
      policySubjectEcommerceModuleServiceListDefault,
    "subject-ecommerce-module-service-detail-default":
      policySubjectEcommerceModuleServiceDetailDefault,
    "subject-ecommerce-module-service-consultant-default":
      policySubjectEcommerceModuleServiceConsultantDefault,
  },
  renderers: {
    "subject-me-crm-module-form-request-create":
      renderSubjectMeCrmModuleFormRequestCreate,
    "subject-me-ecommerce-module-token-find":
      renderSubjectMeEcommerceModuleTokenFind,
    "subject-me-ecommerce-module-product-list-default":
      renderSubjectMeEcommerceModuleProductListDefault,
    "subject-me-ecommerce-module-product-overview-default":
      renderSubjectMeEcommerceModuleProductOverviewDefault,
    "subject-me-ecommerce-module-category-overview-default":
      renderSubjectMeEcommerceModuleCategoryOverviewDefault,
    "subject-ecommerce-module-service-list-default":
      renderSubjectEcommerceModuleServiceListDefault,
    "subject-ecommerce-module-service-detail-default":
      renderSubjectEcommerceModuleServiceDetailDefault,
    "subject-ecommerce-module-service-consultant-default":
      renderSubjectEcommerceModuleServiceConsultantDefault,
    default: renderDefault,
    hidden: renderHidden,
    "subject-me-wallet-accounts": renderSubjectMeWalletAccounts,
    "subject-me-crm-module-store-workspace":
      renderSubjectMeCrmModuleStoreWorkspace,
    "subject-me-ecommerce-module-offer-create":
      renderSubjectMeEcommerceModuleOfferCreate,
    "subject-me-blog-module-article-create":
      renderSubjectMeBlogModuleArticleCreate,
    "subject-me-blog-module-publication-products":
      renderSubjectMeBlogModulePublicationProducts,
    "subject-me-blog-module-publication-editor":
      renderSubjectMeBlogModulePublicationEditor,
    "subject-me-blog-module-publication-workspace":
      renderSubjectMeBlogModulePublicationWorkspace,
    "subject-me-social-module-profile-chat-overview-default":
      renderSubjectMeSocialModuleProfileChatOverviewDefault,
    "subject-me-social-module-profile-chat-list-default":
      renderSubjectMeSocialModuleProfileChatListDefault,
    "subject-me-ecommerce-module-store-overview-default":
      renderSubjectMeEcommerceModuleStoreOverviewDefault,
    "subject-me-ecommerce-module-store-orders":
      renderSubjectMeEcommerceModuleStoreOrders,
    "subject-me-ecommerce-module-store-wallets":
      renderSubjectMeEcommerceModuleStoreWallets,
    "subject-me-ecommerce-module-store-settings":
      renderSubjectMeEcommerceModuleStoreSettings,
    "subject-ecommerce-order": renderSubjectEcommerceOrder,
    "subject-ecommerce-product-list-default":
      renderSubjectEcommerceProductListDefault,
    "subject-me-authentication-reset-password-default":
      renderSubjectMeAuthenticationResetPasswordDefault,
    "subject-me-authentication-forgot-password-default":
      renderSubjectMeAuthenticationForgotPasswordDefault,
    "subject-me-authentication-registration-default":
      renderSubjectMeAuthenticationRegistrationDefault,
    "subject-me-authentication-select-method-default":
      renderSubjectMeAuthenticationSelectMethodDefault,
    "subject-me-profile-settings": renderSubjectMeProfileSettings,
    "subject-authentication-email-and-password-forgot-password-form-default":
      renderSubjectAuthenticationEmailAndPasswordForgotPasswordFormDefault,
    "subject-authentication-select-method-default":
      renderSubjectAuthenticationSelectMethodDefault,
    "subject-authentication-email-and-password-registration-form-default":
      renderSubjectAuthenticationEmailAndPasswordRegistrationFormDefault,
    "subject-authentication-email-and-password-reset-password-form-default":
      renderSubjectAuthenticationEmailAndPasswordResetPasswordFormDefault,
    "subject-overview-default": renderSubjectOverviewDefault,
    "subject-list-default": renderSubjectListDefault,
    "subject-list-social-module-profile-default":
      renderSubjectListSocialModuleProfileDefault,
    "subject-identity-settings-default": renderSubjectIdentitySettingsDefault,
    "subject-authentication-logout-action-default":
      renderSubjectAuthenticationLogoutActionDefault,
    "subject-overview-ecommerce-module-product-list-default":
      renderSubjectOverviewEcommerceModuleProductListDefault,
    "subject-overview-social-module-profile-overview-default":
      renderSubjectOverviewSocialModuleProfileOverviewDefault,
    "subject-me-crm-module-store-funnel-create":
      renderSubjectMeCrmModuleStoreFunnelCreate,
    "subject-me-crm-module-store-funnel-edit":
      renderSubjectMeCrmModuleStoreFunnelEdit,
    "subject-me-crm-module-store-funnel-list":
      renderSubjectMeCrmModuleStoreFunnelList,
    "subject-me-crm-module-task-create": renderSubjectMeCrmModuleTaskCreate,
    "subject-me-crm-module-task-detail": renderSubjectMeCrmModuleTaskDetail,
    "subject-me-customer-order": renderSubjectMeCustomerOrder,
    "subject-me-customer-orders": renderSubjectMeCustomerOrders,
    "subject-me-ecommerce-module-store-create":
      renderSubjectMeEcommerceModuleStoreCreate,
    "subject-me-ecommerce-module-store-customer-detail":
      renderSubjectMeEcommerceModuleStoreCustomerDetail,
    "subject-me-ecommerce-module-store-customers":
      renderSubjectMeEcommerceModuleStoreCustomers,
    "subject-me-ecommerce-module-store-employee-create":
      renderSubjectMeEcommerceModuleStoreEmployeeCreate,
    "subject-me-ecommerce-module-store-employee-detail":
      renderSubjectMeEcommerceModuleStoreEmployeeDetail,
    "subject-me-ecommerce-module-store-employees":
      renderSubjectMeEcommerceModuleStoreEmployees,
    "subject-me-ecommerce-module-store-order-detail":
      renderSubjectMeEcommerceModuleStoreOrderDetail,
    "subject-me-ecommerce-module-store-product-attribute-keys":
      renderSubjectMeEcommerceModuleStoreProductAttributeKeys,
    "subject-me-ecommerce-module-store-product-attributes":
      renderSubjectMeEcommerceModuleStoreProductAttributes,
    "subject-me-ecommerce-module-store-product-categories":
      renderSubjectMeEcommerceModuleStoreProductCategories,
    "subject-me-ecommerce-module-store-product-create":
      renderSubjectMeEcommerceModuleStoreProductCreate,
    "subject-me-ecommerce-module-store-product-detail":
      renderSubjectMeEcommerceModuleStoreProductDetail,
    "subject-me-ecommerce-module-store-product-edit":
      renderSubjectMeEcommerceModuleStoreProductEdit,
    "subject-me-ecommerce-module-store-products":
      renderSubjectMeEcommerceModuleStoreProducts,
    "ai-chat-landing": renderAiChatLanding,
    "subject-me-crm-module-form-support-ai-chat":
      renderSubjectMeCrmModuleFormSupportAiChat,
    "subject-me-social-module-profile-create-ai-chat":
      renderSubjectMeSocialModuleProfileCreateAiChat,
    "subject-me-social-module-profile-id-chat-id-thread-create-ai-chat":
      renderSubjectMeSocialModuleProfileIdChatIdThreadCreateAiChat,
    "subject-me-social-module-profile-id-chat-id-thread-id-ai-chat":
      renderSubjectMeSocialModuleProfileIdChatIdThreadIdAiChat,
    "subject-me-social-module-profile-id-settings-ai-chat":
      renderSubjectMeSocialModuleProfileIdSettingsAiChat,
    "subject-overview-ecommerce-module-product-list-card-default":
      renderSubjectOverviewEcommerceModuleProductListCardDefault,
  },
} satisfies IContentModel;
