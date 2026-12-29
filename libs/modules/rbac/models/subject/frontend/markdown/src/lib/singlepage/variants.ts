import { nonPublicMarkdownModel } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderMeAccount } from "./me-account";
import { render as renderMeEcommerceModuleStoreProductCount } from "./me-ecommerce-module-store-product-count";
import { render as renderMeEcommerceModuleStoreOrderCount } from "./me-ecommerce-module-store-order-count";
import { render as renderMeEcommerceModuleStoreCrmModuleTaskCount } from "./me-ecommerce-module-store-crm-module-task-count";
import { render as renderMeBlogModuleArticleCreateDefault } from "./me-blog-module-article-create-default";
import { render as renderAuthenticationEmailAndPasswordResetPasswordFormDefault } from "./authentication-email-and-password-reset-password-form-default";
import { render as renderAuthenticationEmailAndPasswordForgotPasswordFormDefault } from "./authentication-email-and-password-forgot-password-form-default";
import { render as renderAuthenticationEmailAndPasswordRegistrationFormDefault } from "./authentication-email-and-password-registration-form-default";
import { render as renderAuthenticationEmailAndPasswordAuthenticationFormDefault } from "./authentication-email-and-password-authentication-form-default";
import { render as renderMeSocialModuleProfileIdUpdate } from "./me-social-module-profile-id-update";
import { render as renderMeSocialModuleProfileIdAvatarUpdate } from "./me-social-module-profile-id-avatar-update";
import { render as renderMeIdentityIdSettings } from "./me-identity-id-settings";
import { render as renderMeSocialModuleProfileListSettings } from "./me-social-module-profile-list-settings";
import { render as renderMeIdentityListSettings } from "./me-identity-list-settings";
import { render as renderMeCrmModuleFormRequestCreate } from "./me-crm-module-form-request-create";
import { render as renderMeEcommerceModuleOrderList } from "./me-ecommerce-module-order-list";
import { render as renderMeAccountMenuDefault } from "./me-account-menu-default";
import { render as renderAgent } from "./agent";
import { render as renderProviderAgent } from "./provider-agent";

export const content = {
  ...nonPublicMarkdownModel,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "me-account": renderMeAccount,
    "me-ecommerce-module-store-product-count":
      renderMeEcommerceModuleStoreProductCount,
    "me-ecommerce-module-store-order-count":
      renderMeEcommerceModuleStoreOrderCount,
    "me-ecommerce-module-store-crm-module-task-count":
      renderMeEcommerceModuleStoreCrmModuleTaskCount,
    "me-blog-module-article-create-default":
      renderMeBlogModuleArticleCreateDefault,
    "authentication-email-and-password-reset-password-form-default":
      renderAuthenticationEmailAndPasswordResetPasswordFormDefault,
    "authentication-email-and-password-forgot-password-form-default":
      renderAuthenticationEmailAndPasswordForgotPasswordFormDefault,
    "authentication-email-and-password-registration-form-default":
      renderAuthenticationEmailAndPasswordRegistrationFormDefault,
    "authentication-email-and-password-authentication-form-default":
      renderAuthenticationEmailAndPasswordAuthenticationFormDefault,
    "me-social-module-profile-id-update": renderMeSocialModuleProfileIdUpdate,
    "me-social-module-profile-id-avatar-update":
      renderMeSocialModuleProfileIdAvatarUpdate,
    "me-identity-id-settings": renderMeIdentityIdSettings,
    "me-social-module-profile-list-settings":
      renderMeSocialModuleProfileListSettings,
    "me-identity-list-settings": renderMeIdentityListSettings,
    "me-crm-module-form-request-create": renderMeCrmModuleFormRequestCreate,
    "me-ecommerce-module-order-list": renderMeEcommerceModuleOrderList,
    "me-account-menu-default": renderMeAccountMenuDefault,
    agent: renderAgent,
    "provider-agent": renderProviderAgent,
  },
};
