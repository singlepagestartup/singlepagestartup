import { Component as SocialModuleProfileChatOverviewDefault } from "./social-module-profile-chat-overview-default";
import { Component as SocialModuleProfileChatListDefault } from "./social-module-profile-chat-list-default";
import { Component as MePrivacy } from "./me-privacy";
import { Component as StoreEmployeeOverview } from "./store-employee-overview";
import { Component as StoreEmployeeForm } from "./store-employee-form";
import { Component as StoreCustomerOverview } from "./store-customer-overview";
import { Component as StoreEmployeeList } from "./store-employee-list";
import { Component as StoreCustomerList } from "./store-customer-list";
import { Component as MeEcommerceModuleProductCheckoutDefault } from "./me/ecommerce-module/product/checkout-default";
import { Component as EcommerceModuleOrderCreateDefault } from "./ecommerce-module/order/create-default";
import { Component as MeEcommerceModuleOrderDetailCustomerDefault } from "./me/ecommerce-module/order/detail/customer-default";
import { Component as MeEcommerceModuleOrderListCustomerDefault } from "./me/ecommerce-module/order/list/customer-default";
import { Component as MeBlogModuleArticleCreateDefault } from "./me-blog-module-article-create-default";
import { Component as AdminV2Card } from "./admin-v2-card/index";
import { Component as AdminV2Form } from "./admin-v2-form/index";
import { Component as AdminV2Settings } from "./admin-v2-settings/index";
import { Component as AdminV2Table } from "./admin-v2-table/index";
import { Component as MeCrmModuleFormDefault } from "./me-crm-module-form-default/index";
import { Component as MeInformation } from "./me-information/index";
import { Component as MeSocialModuleProfileFindInformation } from "./me-social-module-profile-find-information/index";
import { Component as MeAccount } from "./me/account/index";
import { Component as MeAuthenticationEmailAndPasswordAccountChangeDefault } from "./me/authentication/email-and-password/account-change/default/index";
import { Component as MeAuthenticationEmailAndPasswordAuthenticationFormCard } from "./me/authentication/email-and-password/authentication-form/card/index";
import { Component as MeAuthenticationEmailAndPasswordAuthenticationFormDefault } from "./me/authentication/email-and-password/authentication-form/default/index";
import { Component as MeAuthenticationEmailAndPasswordForgotPasswordFormDefault } from "./me/authentication/email-and-password/forgot-password-form/default/index";
import { Component as MeAuthenticationEmailAndPasswordRegistrationFormCard } from "./me/authentication/email-and-password/registration-form/card/index";
import { Component as MeAuthenticationEmailAndPasswordRegistrationFormDefault } from "./me/authentication/email-and-password/registration-form/default/index";
import { Component as MeAuthenticationEmailAndPasswordResetPasswordFormDefault } from "./me/authentication/email-and-password/reset-password-form/default/index";
import { Component as MeAuthenticationEthereumVirtualMachineDefault } from "./me/authentication/ethereum-virtual-machine/default/index";
import { Component as MeAuthenticationOauthAuthorizationDefault } from "./me/authentication/oauth/authorization/default/index";
import { Component as MeAuthenticationProviderConnectDefault } from "./me/authentication/provider-connect/default/index";
import { Component as MeAuthenticationSelectMethodCard } from "./me/authentication/select-method/card/index";
import { Component as MeAuthenticationSelectMethodDefault } from "./me/authentication/select-method/default/index";
import { Component as MeDeleteDefault } from "./me/delete/default/index";
import { Component as MeEcommerceModuleOrderList } from "./me/ecommerce-module/order/list/default/index";
import { Component as MeIdentityChangeEmail } from "./me/identity/change-email/index";
import { Component as MeIdentityChangePassword } from "./me/identity/change-password/index";
import { Component as MeIdentityCreateEmailAndPassword } from "./me/identity/create/email-and-password/index";
import { Component as MeIdentityCreateEthereumVirtualMachine } from "./me/identity/create/ethereum-virtual-machine/index";
import { Component as MeIdentityCreateOauthGoogle } from "./me/identity/create/oauth-google/index";
import { Component as MeIdentityCreateTelegram } from "./me/identity/create/telegram/index";
import { Component as MeIdentityDelete } from "./me/identity/delete/index";
import { Component as MeIdentityFindInformation } from "./me/identity/find/information/index";
import { Component as MeSocialModuleProfileIdSettings } from "./me/social-module/profile/id/settings/default/index";

export const variants = {
  "social-module-profile-chat-overview-default":
    SocialModuleProfileChatOverviewDefault,
  "social-module-profile-chat-list-default": SocialModuleProfileChatListDefault,
  "me-privacy": MePrivacy,
  "store-employee-overview": StoreEmployeeOverview,
  "store-employee-form": StoreEmployeeForm,
  "store-customer-overview": StoreCustomerOverview,
  "store-employee-list": StoreEmployeeList,
  "store-customer-list": StoreCustomerList,
  "me-ecommerce-module-product-checkout-default":
    MeEcommerceModuleProductCheckoutDefault,
  "ecommerce-module-order-create-default": EcommerceModuleOrderCreateDefault,
  "me-ecommerce-module-order-detail-customer-default":
    MeEcommerceModuleOrderDetailCustomerDefault,
  "me-ecommerce-module-order-list-customer-default":
    MeEcommerceModuleOrderListCustomerDefault,
  "me-blog-module-article-create-default": MeBlogModuleArticleCreateDefault,
  "admin-v2-card": AdminV2Card,
  "admin-v2-form": AdminV2Form,
  "admin-v2-settings": AdminV2Settings,
  "admin-v2-table": AdminV2Table,
  "me-crm-module-form-default": MeCrmModuleFormDefault,
  "me-information": MeInformation,
  "me-social-module-profile-find-information":
    MeSocialModuleProfileFindInformation,
  "me-account": MeAccount,
  "me-authentication-email-and-password-account-change-default":
    MeAuthenticationEmailAndPasswordAccountChangeDefault,
  "me-authentication-email-and-password-authentication-form-card":
    MeAuthenticationEmailAndPasswordAuthenticationFormCard,
  "me-authentication-email-and-password-authentication-form-default":
    MeAuthenticationEmailAndPasswordAuthenticationFormDefault,
  "me-authentication-email-and-password-forgot-password-form-default":
    MeAuthenticationEmailAndPasswordForgotPasswordFormDefault,
  "me-authentication-email-and-password-registration-form-card":
    MeAuthenticationEmailAndPasswordRegistrationFormCard,
  "me-authentication-email-and-password-registration-form-default":
    MeAuthenticationEmailAndPasswordRegistrationFormDefault,
  "me-authentication-email-and-password-reset-password-form-default":
    MeAuthenticationEmailAndPasswordResetPasswordFormDefault,
  "me-authentication-ethereum-virtual-machine-default":
    MeAuthenticationEthereumVirtualMachineDefault,
  "me-authentication-oauth-authorization-default":
    MeAuthenticationOauthAuthorizationDefault,
  "me-authentication-provider-connect-default":
    MeAuthenticationProviderConnectDefault,
  "me-authentication-select-method-card": MeAuthenticationSelectMethodCard,
  "me-authentication-select-method-default":
    MeAuthenticationSelectMethodDefault,
  "me-delete": MeDeleteDefault,
  "me-ecommerce-module-order-list": MeEcommerceModuleOrderList,
  "me-identity-change-email": MeIdentityChangeEmail,
  "me-identity-change-password": MeIdentityChangePassword,
  "me-identity-create-email-and-password": MeIdentityCreateEmailAndPassword,
  "me-identity-create-ethereum-virtual-machine":
    MeIdentityCreateEthereumVirtualMachine,
  "me-identity-create-oauth-google": MeIdentityCreateOauthGoogle,
  "me-identity-create-telegram": MeIdentityCreateTelegram,
  "me-identity-delete": MeIdentityDelete,
  "me-identity-find-information": MeIdentityFindInformation,
  "me-social-module-profile-id-settings": MeSocialModuleProfileIdSettings,
};
