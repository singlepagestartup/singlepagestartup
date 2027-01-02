import type { IComponentProps as ISubjectMeWalletAccounts } from "./subject/me/billing-module/wallet/accounts/interface";
import type { IComponentProps as IServiceListDefaultProps } from "./subject/ecommerce-module/service/list/interface";
import type { IComponentProps as IServiceDetailDefaultProps } from "./subject/ecommerce-module/service/detail/interface";
import type { IComponentProps as IServiceConsultantDefaultProps } from "./subject/ecommerce-module/service/consultant/interface";
import type { IComponentProps as ISubjectMeCustomerOrderProps } from "./subject/me/ecommerce-module/order/detail/interface";
import type { IComponentProps as ISubjectMeCustomerOrdersProps } from "./subject/me/ecommerce-module/order/list/interface";
import type { IComponentProps as IStoreCustomers } from "./subject/me/ecommerce-module/store/customers/interface";
import type { IComponentProps as IStoreCustomerDetail } from "./subject/me/ecommerce-module/store/customers/detail/interface";
import type { IComponentProps as IStoreOrderDetail } from "./subject/me/ecommerce-module/store/orders/detail/interface";
import type { IComponentProps as ISubjectMeTaskDetail } from "./subject/me/crm-module/task/detail/interface";
import type { IComponentProps as ISubjectMeTaskCreate } from "./subject/me/crm-module/task/create/interface";
import type { IComponentProps as ISubjectMeStoreEmployeeDetail } from "./subject/me/ecommerce-module/store/employees/detail/interface";
import type { IComponentProps as ISubjectMeStoreEmployeeCreate } from "./subject/me/ecommerce-module/store/employees/create/interface";
import type { IComponentProps as ISubjectMeStoreProductDetail } from "./subject/me/ecommerce-module/store/products/detail/interface";
import type { IComponentProps as ISubjectMeStoreProductEdit } from "./subject/me/ecommerce-module/store/products/edit/interface";
import type { IComponentProps as ISubjectMeStoreProductCreate } from "./subject/me/ecommerce-module/store/products/create/interface";
import type { IComponentProps as IStoreWallets } from "./subject/me/ecommerce-module/store/wallets/interface";
import type { IComponentProps as ISubjectMeEcommerceModuleStoreSettings } from "./subject/me/ecommerce-module/store/settings/interface";
import type { IComponentProps as ISubjectMeEcommerceModuleStoreCreate } from "./subject/me/ecommerce-module/store/create/interface";
import type { IComponentProps as ISubjectMeEcommerceModuleStoreOrders } from "./subject/me/ecommerce-module/store/orders/interface";
import type { IComponentProps as ISubjectMeEcommerceModuleStoreEmployees } from "./subject/me/ecommerce-module/store/employees/interface";
import type { IComponentProps as IStoreProductDirectory } from "./subject/me/ecommerce-module/store/products/directories/interface";
import type { IComponentProps as ISubjectMeEcommerceModuleStoreProducts } from "./subject/me/ecommerce-module/store/products/interface";
import type { IComponentProps as ISubjectMeCrmModuleStoreFunnelEdit } from "./subject/me/crm-module/funnel/edit/interface";
import type { IComponentProps as ISubjectMeCrmModuleStoreFunnelCreate } from "./subject/me/crm-module/funnel/create/interface";
import type { IComponentProps as ISubjectMeCrmModuleStoreFunnelList } from "./subject/me/crm-module/funnel/list/interface";
import type { IComponentProps as ISubjectMeCrmModuleStoreWorkspace } from "./subject-me-crm-module-store-workspace/interface";
import type { IComponentProps as ISubjectMeEcommerceModuleOfferCreateProps } from "./subject/me/ecommerce-module/offer/create/interface";
import { IComponentProps as IHiddenComponentProps } from "@sps/shared-frontend-components/singlepage/hidden/interface";
import type { IComponentProps as ISubjectMeBlogModuleArticleCreateProps } from "./subject/me/blog-module/article/create/interface";
import type { IComponentProps as ISubjectMeBlogModulePublicationProductsProps } from "./subject/me/blog-module/article/publication/products/interface";
import type { IComponentProps as ISubjectMeBlogModulePublicationEditorProps } from "./subject/me/blog-module/article/publication/editor/interface";
import type { IComponentProps as ISubjectMeBlogModulePublicationWorkspaceProps } from "./subject/me/blog-module/article/publication/workspace/interface";
import type { IComponentProps as ISubjectMeCrmModuleFormRequestCreate } from "./subject-me-crm-module-form-request-create/interface";
import type { IComponentProps as ISubjectMeSocialModuleProfileChatOverviewDefault } from "./subject/me/social-module/profile/chat/overview-default/interface";
import type { IComponentProps as ISubjectMeSocialModuleProfileChatListDefault } from "./subject/me/social-module/profile/chat/list-default/interface";
import type { IComponentProps as ISubjectMeEcommerceModuleStoreOverviewDefault } from "./subject-me-ecommerce-module-store-overview-default/interface";
import type { IComponentProps as ISubjectMeEcommerceModuleCategoryOverviewDefault } from "./subject-me-ecommerce-module-category-overview-default/interface";
import type { IComponentProps as ISubjectMeEcommerceModuleProductOverviewDefault } from "./subject-me-ecommerce-module-product-overview-default/interface";
import type { IComponentProps as ISubjectMeEcommerceModuleProductListDefault } from "./subject-me-ecommerce-module-product-list-default/interface";
import type { IComponentProps as ISubjectMeEcommerceModuleDepositFind } from "./subject-me-ecommerce-module-deposit-find/interface";
import type { IComponentProps as ISubjectEcommerceOrderInterface } from "./subject-ecommerce-order/interface";
import type { IComponentProps as ISubjectEcommerceProductListDefaultInterface } from "./subject-ecommerce-product-list-default/interface";
import type { IComponentProps as ISubjectMeAuthenticationResetPasswordDefault } from "./subject-me-authentication-reset-password-default/interface";
import type { IComponentProps as ISubjectMeAuthenticationForgotPasswordDefault } from "./subject-me-authentication-forgot-password-default/interface";
import type { IComponentProps as ISubjectMeAuthenticationRegistrationDefault } from "./subject-me-authentication-registration-default/interface";
import type { IComponentProps as ISubjectMeAuthenticationSelectMethodDefault } from "./subject-me-authentication-select-method-default/interface";
import type { IComponentProps as ISubjectMeProfileSettings } from "./subject-me-profile-settings/interface";
import { IComponentProps as ISubjectListSocialModuleProfileDefaultComponentProps } from "./subject/list/social-module/profile/default/interface";
import { IComponentProps as ISubjectOverviewSocialModuleProfileOverviewDefaultComponentProps } from "./subject/overview/social-module/profile/overview/default/interface";
import { IComponentProps as ISubjectOverviewEcommerceModuleProductListDefaultComponentProps } from "./subject/overview/ecommerce-module/product/list/default/interface";
import { IComponentProps as IFindComponentProps } from "./find/interface";
import type { IComponentProps as IFindByIdComponentProps } from "./find-by-id/interface";
import { IComponentProps as IAdminTableRowComponentProps } from "./admin/table-row/interface";
import { IComponentProps as IAdminTableComponentProps } from "./admin/table/interface";
import { IComponentProps as IAdminSelectInputComponentProps } from "./admin/select-input/interface";
import { IComponentProps as IAdminFormComponentProps } from "./admin/form/interface";
import { IComponentProps as IAdminV2TableRowComponentProps } from "./admin-v2/table-row/interface";
import { IComponentProps as IAdminV2TableComponentProps } from "./admin-v2/table/interface";
import { IComponentProps as IAdminV2SelectInputComponentProps } from "./admin-v2/select-input/interface";
import { IComponentProps as IAdminV2FormComponentProps } from "./admin-v2/form/interface";
import { IComponentProps as IAdminV2CardComponentProps } from "./admin-v2/card/interface";
import { IComponentProps as IAdminV2SidebarItemComponentProps } from "./admin-v2/sidebar-item/interface";
import { IComponentProps as IDefaultComponentProps } from "./default/interface";
import { IComponentProps as ISubjectIdentitySettingsDefaultComponentProps } from "./subject/identity/settings-default/interface";
import { IComponentProps as ISubjectAuthenticationEmailAndPasswordForgotPasswordComponentProps } from "./subject/authentication/email-and-password/forgot-password-form-default/interface";
import { IComponentProps as ISubjectAuthenticationSelectMethodDefaultComponentProps } from "./subject/authentication/select-method-default/interface";
import { IComponentProps as ISubjectAuthenticationLogoutActionDefaultComponentProps } from "./subject/authentication/logout-action-default/interface";
import { IComponentProps as ISubjectAuthenticationEmailAndPasswordRegistrationFormDefaultComponentProps } from "./subject/authentication/email-and-password/registration-form-default/interface";
import { IComponentProps as ISubjectAuthenticationEmailAndPasswordResetPasswordFormDefaultComponentProps } from "./subject/authentication/email-and-password/reset-password-form-default/interface";
import { IComponentProps as ISubjectOverviewDefaultComponentProps } from "./subject/overview/default/interface";
import { IComponentProps as ISubjectListDefaultComponentProps } from "./subject/list/default/interface";

export type IComponentProps =
  | ISubjectMeWalletAccounts
  | ISubjectMeCustomerOrderProps
  | ISubjectMeCustomerOrdersProps
  | IServiceListDefaultProps
  | IServiceDetailDefaultProps
  | IServiceConsultantDefaultProps
  | ISubjectMeTaskDetail
  | ISubjectMeTaskCreate
  | ISubjectMeStoreEmployeeDetail
  | ISubjectMeStoreEmployeeCreate
  | ISubjectMeStoreProductDetail
  | ISubjectMeStoreProductEdit
  | ISubjectMeStoreProductCreate
  | ISubjectMeCrmModuleStoreFunnelList
  | ISubjectMeCrmModuleStoreFunnelCreate
  | ISubjectMeCrmModuleStoreFunnelEdit
  | ISubjectMeCrmModuleStoreWorkspace
  | ISubjectMeEcommerceModuleOfferCreateProps
  | IHiddenComponentProps
  | ISubjectMeBlogModuleArticleCreateProps
  | ISubjectMeBlogModulePublicationProductsProps
  | ISubjectMeBlogModulePublicationEditorProps
  | ISubjectMeBlogModulePublicationWorkspaceProps
  | ISubjectMeCrmModuleFormRequestCreate
  | ISubjectMeSocialModuleProfileChatOverviewDefault
  | ISubjectMeSocialModuleProfileChatListDefault
  | IStoreProductDirectory
  | ISubjectMeEcommerceModuleStoreProducts
  | ISubjectMeEcommerceModuleStoreCreate
  | IStoreCustomers
  | IStoreCustomerDetail
  | IStoreOrderDetail
  | ISubjectMeEcommerceModuleStoreOrders
  | ISubjectMeEcommerceModuleStoreEmployees
  | IStoreWallets
  | ISubjectMeEcommerceModuleStoreSettings
  | ISubjectMeEcommerceModuleStoreOverviewDefault
  | ISubjectMeEcommerceModuleCategoryOverviewDefault
  | ISubjectMeEcommerceModuleProductOverviewDefault
  | ISubjectMeEcommerceModuleProductListDefault
  | ISubjectMeEcommerceModuleDepositFind
  | ISubjectEcommerceOrderInterface
  | ISubjectEcommerceProductListDefaultInterface
  | ISubjectMeAuthenticationResetPasswordDefault
  | ISubjectMeAuthenticationForgotPasswordDefault
  | ISubjectMeAuthenticationRegistrationDefault
  | ISubjectMeAuthenticationSelectMethodDefault
  | ISubjectMeProfileSettings
  | ISubjectListSocialModuleProfileDefaultComponentProps
  | ISubjectOverviewSocialModuleProfileOverviewDefaultComponentProps
  | ISubjectOverviewEcommerceModuleProductListDefaultComponentProps
  | IFindComponentProps
  | IFindByIdComponentProps
  | IAdminTableRowComponentProps
  | IAdminTableComponentProps
  | IAdminSelectInputComponentProps
  | IAdminFormComponentProps
  | IAdminV2TableRowComponentProps
  | IAdminV2TableComponentProps
  | IAdminV2SelectInputComponentProps
  | IAdminV2FormComponentProps
  | IAdminV2CardComponentProps
  | IAdminV2SidebarItemComponentProps
  | IDefaultComponentProps
  | ISubjectIdentitySettingsDefaultComponentProps
  | ISubjectAuthenticationEmailAndPasswordForgotPasswordComponentProps
  | ISubjectAuthenticationSelectMethodDefaultComponentProps
  | ISubjectAuthenticationLogoutActionDefaultComponentProps
  | ISubjectAuthenticationEmailAndPasswordRegistrationFormDefaultComponentProps
  | ISubjectAuthenticationEmailAndPasswordResetPasswordFormDefaultComponentProps
  | ISubjectOverviewDefaultComponentProps
  | ISubjectListDefaultComponentProps
  | never;
