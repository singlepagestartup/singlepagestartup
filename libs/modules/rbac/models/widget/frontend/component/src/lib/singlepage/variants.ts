import { Component as SubjectMeWalletAccounts } from "./subject/me/billing-module/wallet/accounts";
import { Component as StoreOrderDetail } from "./subject/me/ecommerce-module/store/orders/detail";
import { Component as ServiceListDefault } from "./subject/ecommerce-module/service/list";
import { Component as ServiceDetailDefault } from "./subject/ecommerce-module/service/detail";
import { Component as ServiceConsultantDefault } from "./subject/ecommerce-module/service/consultant";
import { Component as SubjectMeCustomerOrder } from "./subject/me/ecommerce-module/order/detail";
import { Component as SubjectMeCustomerOrders } from "./subject/me/ecommerce-module/order/list";
import { Component as StoreCustomers } from "./subject/me/ecommerce-module/store/customers";
import { Component as StoreCustomerDetail } from "./subject/me/ecommerce-module/store/customers/detail";

import { Component as SubjectMeTaskDetail } from "./subject/me/crm-module/task/detail";
import { Component as SubjectMeTaskCreate } from "./subject/me/crm-module/task/create";
import { Component as SubjectMeStoreEmployeeDetail } from "./subject/me/ecommerce-module/store/employees/detail";
import { Component as SubjectMeStoreEmployeeCreate } from "./subject/me/ecommerce-module/store/employees/create";
import { Component as SubjectMeStoreProductDetail } from "./subject/me/ecommerce-module/store/products/detail";
import { Component as SubjectMeStoreProductEdit } from "./subject/me/ecommerce-module/store/products/edit";
import { Component as SubjectMeStoreProductCreate } from "./subject/me/ecommerce-module/store/products/create";
import { Component as StoreWallets } from "./subject/me/ecommerce-module/store/wallets";
import { Component as SubjectMeEcommerceModuleStoreSettings } from "./subject/me/ecommerce-module/store/settings";
import { Component as SubjectMeEcommerceModuleStoreCreate } from "./subject/me/ecommerce-module/store/create";
import { Component as SubjectMeEcommerceModuleStoreOrders } from "./subject/me/ecommerce-module/store/orders";
import { Component as SubjectMeEcommerceModuleStoreEmployees } from "./subject/me/ecommerce-module/store/employees";
import { Component as StoreProductDirectory } from "./subject/me/ecommerce-module/store/products/directories";
import { Component as SubjectMeEcommerceModuleStoreProducts } from "./subject/me/ecommerce-module/store/products";
import { Component as SubjectMeCrmModuleStoreFunnelEdit } from "./subject/me/crm-module/funnel/edit";
import { Component as SubjectMeCrmModuleStoreFunnelCreate } from "./subject/me/crm-module/funnel/create";
import { Component as SubjectMeCrmModuleStoreFunnelList } from "./subject/me/crm-module/funnel/list";
import { Component as SubjectMeCrmModuleStoreWorkspace } from "./subject-me-crm-module-store-workspace";
import { Component as SubjectMeEcommerceModuleOfferCreate } from "./subject/me/ecommerce-module/offer/create";
import { Component as Hidden } from "@sps/shared-frontend-components/singlepage/hidden";
import { Component as SubjectMeBlogModuleArticleCreate } from "./subject/me/blog-module/article/create";
import { Component as SubjectMeCrmModuleFormRequestCreate } from "./subject-me-crm-module-form-request-create";
import { Component as SubjectMeSocialModuleProfileChatOverviewDefault } from "./subject/me/social-module/profile/chat/overview-default";
import { Component as SubjectMeSocialModuleProfileChatListDefault } from "./subject/me/social-module/profile/chat/list-default";
import { Component as SubjectMeEcommerceModuleStoreOverviewDefault } from "./subject-me-ecommerce-module-store-overview-default";
import { Component as SubjectMeEcommerceModuleCategoryOverviewDefault } from "./subject-me-ecommerce-module-category-overview-default";
import { Component as SubjectMeEcommerceModuleProductOverviewDefault } from "./subject-me-ecommerce-module-product-overview-default";
import { Component as SubjectMeEcommerceModuleProductListDefault } from "./subject-me-ecommerce-module-product-list-default";
import { Component as SubjectMeEcommerceModuleDepositFind } from "./subject-me-ecommerce-module-deposit-find";
import { Component as SubjectEcommerceOrder } from "./subject-ecommerce-order";
import { Component as SubjectEcommerceProductListDefault } from "./subject-ecommerce-product-list-default";
import { Component as SubjectMeAuthenticationResetPasswordDefault } from "./subject-me-authentication-reset-password-default";
import { Component as SubjectMeAuthenticationForgotPasswordDefault } from "./subject-me-authentication-forgot-password-default";
import { Component as SubjectMeAuthenticationRegistrationDefault } from "./subject-me-authentication-registration-default";
import { Component as SubjectMeAuthenticationSelectMethodDefault } from "./subject-me-authentication-select-method-default";
import { Component as SubjectMeProfileSettings } from "./subject-me-profile-settings";
import { Component as SubjectListSocialModuleProfileDefault } from "./subject/list/social-module/profile/default";
import { Component as SubjectOverviewSocialModuleProfileOverviewDefault } from "./subject/overview/social-module/profile/overview/default";
import { Component as SubjectOverviewEcommerceModuleProductListDefault } from "./subject/overview/ecommerce-module/product/list/default";
import { Component as Find } from "./find";
import { Component as FindById } from "./find-by-id";
import { Component as AdminTableRow } from "./admin/table-row";
import { Component as AdminTable } from "./admin/table";
import { Component as AdminSelectInput } from "./admin/select-input";
import { Component as AdminForm } from "./admin/form";
import { Component as AdminV2TableRow } from "./admin-v2/table-row";
import { Component as AdminV2Table } from "./admin-v2/table";
import { Component as AdminV2SelectInput } from "./admin-v2/select-input";
import { Component as AdminV2Form } from "./admin-v2/form";
import { Component as AdminV2Card } from "./admin-v2/card";
import { Component as AdminV2SidebarItem } from "./admin-v2/sidebar-item";
import { Component as Default } from "./default";
import { Component as SubjectIdentitySettingsDefault } from "./subject/identity/settings-default";
import { Component as SubjectAuthenticationEmailAndPasswordForgotPasswordFormDefault } from "./subject/authentication/email-and-password/forgot-password-form-default";
import { Component as SubjectAuthenticationSelectMethodDefault } from "./subject/authentication/select-method-default";
import { Component as SubjectAuthenticationLogoutActionDefault } from "./subject/authentication/logout-action-default";
import { Component as SubjectAuthenticationEmailAndPasswordRegistrationFormDefault } from "./subject/authentication/email-and-password/registration-form-default";
import {
  Component as SubjectAuthenticationEmailAndPasswordResetPasswordFormDefault,
  variant as resetPasswordFormVariant,
} from "./subject/authentication/email-and-password/reset-password-form-default";
import { Component as SubjectOverviewDefault } from "./subject/overview/default";
import { Component as SubjectListDefault } from "./subject/list/default";

import { Component as SubjectMeBlogModulePublicationWorkspace } from "./subject/me/blog-module/article/publication/workspace";
import { Component as SubjectMeBlogModulePublicationEditor } from "./subject/me/blog-module/article/publication/editor";
import { Component as SubjectMeBlogModulePublicationProducts } from "./subject/me/blog-module/article/publication/products";

export const variants = {
  "subject-me-wallet-accounts": SubjectMeWalletAccounts,
  "subject-ecommerce-module-service-list-default": ServiceListDefault,
  "subject-ecommerce-module-service-detail-default": ServiceDetailDefault,
  "subject-ecommerce-module-service-consultant-default":
    ServiceConsultantDefault,
  "subject-me-customer-order": SubjectMeCustomerOrder,
  "subject-me-customer-orders": SubjectMeCustomerOrders,
  "subject-me-ecommerce-module-store-customers": StoreCustomers,
  "subject-me-ecommerce-module-store-customer-detail": StoreCustomerDetail,
  "subject-me-ecommerce-module-store-order-detail": StoreOrderDetail,
  "subject-me-ecommerce-module-store-wallets": StoreWallets,
  "subject-me-ecommerce-module-store-settings":
    SubjectMeEcommerceModuleStoreSettings,
  "subject-me-ecommerce-module-store-create":
    SubjectMeEcommerceModuleStoreCreate,
  "subject-me-ecommerce-module-store-orders":
    SubjectMeEcommerceModuleStoreOrders,
  "subject-me-ecommerce-module-store-employees":
    SubjectMeEcommerceModuleStoreEmployees,
  "subject-me-ecommerce-module-store-product-categories": StoreProductDirectory,
  "subject-me-ecommerce-module-store-product-attribute-keys":
    StoreProductDirectory,
  "subject-me-ecommerce-module-store-product-attributes": StoreProductDirectory,
  "subject-me-ecommerce-module-store-products":
    SubjectMeEcommerceModuleStoreProducts,
  "subject-me-crm-module-store-funnel-edit": SubjectMeCrmModuleStoreFunnelEdit,
  "subject-me-crm-module-store-funnel-create":
    SubjectMeCrmModuleStoreFunnelCreate,
  "subject-me-crm-module-store-funnel-list": SubjectMeCrmModuleStoreFunnelList,
  "subject-me-ecommerce-module-store-product-create":
    SubjectMeStoreProductCreate,
  "subject-me-ecommerce-module-store-product-detail":
    SubjectMeStoreProductDetail,
  "subject-me-ecommerce-module-store-product-edit": SubjectMeStoreProductEdit,
  "subject-me-ecommerce-module-store-employee-create":
    SubjectMeStoreEmployeeCreate,
  "subject-me-ecommerce-module-store-employee-detail":
    SubjectMeStoreEmployeeDetail,
  "subject-me-crm-module-task-create": SubjectMeTaskCreate,
  "subject-me-crm-module-task-detail": SubjectMeTaskDetail,
  "subject-me-crm-module-store-workspace": SubjectMeCrmModuleStoreWorkspace,
  "subject-me-ecommerce-module-offer-create":
    SubjectMeEcommerceModuleOfferCreate,
  hidden: Hidden,
  "subject-me-blog-module-article-create": SubjectMeBlogModuleArticleCreate,
  "subject-me-blog-module-publication-workspace":
    SubjectMeBlogModulePublicationWorkspace,
  "subject-me-blog-module-publication-editor":
    SubjectMeBlogModulePublicationEditor,
  "subject-me-blog-module-publication-products":
    SubjectMeBlogModulePublicationProducts,
  "subject-me-crm-module-form-request-create":
    SubjectMeCrmModuleFormRequestCreate,
  "subject-me-social-module-profile-chat-overview-default":
    SubjectMeSocialModuleProfileChatOverviewDefault,
  "subject-me-social-module-profile-chat-list-default":
    SubjectMeSocialModuleProfileChatListDefault,
  "subject-me-ecommerce-module-store-overview-default":
    SubjectMeEcommerceModuleStoreOverviewDefault,
  "subject-me-ecommerce-module-category-overview-default":
    SubjectMeEcommerceModuleCategoryOverviewDefault,
  "subject-me-ecommerce-module-product-overview-default":
    SubjectMeEcommerceModuleProductOverviewDefault,
  "subject-me-ecommerce-module-product-list-default":
    SubjectMeEcommerceModuleProductListDefault,
  "subject-me-ecommerce-module-deposit-find":
    SubjectMeEcommerceModuleDepositFind,
  "subject-ecommerce-order": SubjectEcommerceOrder,
  "subject-ecommerce-product-list-default": SubjectEcommerceProductListDefault,
  "subject-me-authentication-reset-password-default":
    SubjectMeAuthenticationResetPasswordDefault,
  "subject-me-authentication-forgot-password-default":
    SubjectMeAuthenticationForgotPasswordDefault,
  "subject-me-authentication-registration-default":
    SubjectMeAuthenticationRegistrationDefault,
  "subject-me-authentication-select-method-default":
    SubjectMeAuthenticationSelectMethodDefault,
  "subject-me-profile-settings": SubjectMeProfileSettings,
  "subject-list-social-module-profile-default":
    SubjectListSocialModuleProfileDefault,
  "subject-overview-social-module-profile-overview-default":
    SubjectOverviewSocialModuleProfileOverviewDefault,
  "subject-overview-ecommerce-module-product-list-default":
    SubjectOverviewEcommerceModuleProductListDefault,
  find: Find,
  "find-by-id": FindById,
  "admin-table-row": AdminTableRow,
  "admin-table": AdminTable,
  "admin-select-input": AdminSelectInput,
  "admin-form": AdminForm,
  "admin-v2-table-row": AdminV2TableRow,
  "admin-v2-table": AdminV2Table,
  "admin-v2-select-input": AdminV2SelectInput,
  "admin-v2-form": AdminV2Form,
  "admin-v2-card": AdminV2Card,
  "admin-v2-sidebar-item": AdminV2SidebarItem,
  "subject-authentication-email-and-password-forgot-password-form-default":
    SubjectAuthenticationEmailAndPasswordForgotPasswordFormDefault,
  "subject-authentication-select-method-default":
    SubjectAuthenticationSelectMethodDefault,
  "subject-authentication-logout-action-default":
    SubjectAuthenticationLogoutActionDefault,
  "subject-authentication-email-and-password-registration-form-default":
    SubjectAuthenticationEmailAndPasswordRegistrationFormDefault,
  [resetPasswordFormVariant]:
    SubjectAuthenticationEmailAndPasswordResetPasswordFormDefault,
  default: Default,
  "subject-overview-default": SubjectOverviewDefault,
  "subject-list-default": SubjectListDefault,
  "subject-identity-settings-default": SubjectIdentitySettingsDefault,
};
