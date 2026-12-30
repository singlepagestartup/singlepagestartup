import { Component as SocialModuleChatList } from "./social-module-chat-list";
import { Component as RbacModuleSubjectMeWalletAccounts } from "./rbac-module-subject-me-wallet-accounts";
import { Component as RbacModuleSubjectMeCustomerOrders } from "./rbac-module-subject-me-customer-orders";
import { Component as RbacModuleSubjectMeBlogModulePublicationWorkspace } from "./rbac-module-subject-me-blog-module-publication-workspace";
import { Component as RbacModuleSubjectMeCrmModuleStoreWorkspace } from "./rbac-module-subject-me-crm-module-store-workspace";
import { Component as FrameworkServiceList } from "./framework-service-list";
import { Component as FrameworkServiceDetail } from "./framework-service-detail";
import { Component as AdminDashboard } from "./admin-dashboard/index";
import { Component as AdminEntityDrawer } from "./admin-entity-drawer/index";
import { Component as AdminModelEdit } from "./admin-model-edit/index";
import { Component as AdminModelList } from "./admin-model-list/index";
import { Component as AdminModuleDashboard } from "./admin-module-dashboard/index";
import { Component as AdminPreviewDialog } from "./admin-preview-dialog/index";
import { Component as AdminSettings } from "./admin-settings/index";
import { Component as AdminV2Card } from "./admin-v2-card/index";
import { Component as AdminV2Form } from "./admin-v2-form/index";
import { Component as AdminV2List } from "./admin-v2-list/index";
import { Component as AdminV2SelectInput } from "./admin-v2-select-input/index";
import { Component as AdminV2Table } from "./admin-v2-table/index";
import { Component as BlogModuleArticleFind } from "./blog-module-article-find/index";
import { Component as BlogModuleArticlePrivateSlug } from "./blog-module-article-private-slug/index";
import { Component as BlogModuleArticleSlug } from "./blog-module-article-slug/index";
import { Component as BlogModuleCategorySlug } from "./blog-module-category-slug/index";
import { Component as Composition } from "./composition/index";
import { Component as Default } from "./default/index";
import { Component as EcommerceModuleCategorySlug } from "./ecommerce-module-category-slug/index";
import { Component as EcommerceModuleProductFind } from "./ecommerce-module-product-find/index";
import { Component as EcommerceModuleTokenFind } from "./ecommerce-module-token-find/index";
import { Component as EcommerceModuleProductSlug } from "./ecommerce-module-product-slug/index";
import { Component as Framework } from "./framework/index";
import { Component as FrameworkModuleFind } from "./framework-module-find";
import { Component as FrameworkModuleSlug } from "./framework-module-slug";
import { Component as Privacy } from "./privacy/index";
import { Component as RbacModuleSubjectMeAuthenticationRegistrationSplit } from "./rbac-module-subject-me-authentication-registration-split/index";
import { Component as RbacModuleSubjectMeAuthenticationResetPassword } from "./rbac-module-subject-me-authentication-reset-password/index";
import { Component as RbacModuleSubjectMeAuthenticationSelectMethod } from "./rbac-module-subject-me-authentication-select-method/index";
import { Component as RbacModuleSubjectMeAuthenticationSelectMethodSplit } from "./rbac-module-subject-me-authentication-select-method-split/index";
import { Component as RbacModuleSubjectMeEcommerceModuleOrderCheckout } from "./rbac-module-subject-me-ecommerce-module-order-checkout/index";
import { Component as RbacModuleSubjectMeEcommerceModuleOrderCheckoutConfirmation } from "./rbac-module-subject-me-ecommerce-module-order-checkout-confirmation/index";
import { Component as RbacModuleSubjectMeEcommerceModuleOrderCheckoutPayment } from "./rbac-module-subject-me-ecommerce-module-order-checkout-payment/index";
import { Component as RbacModuleSubjectMeSettings } from "./rbac-module-subject-me-settings/index";
import { Component as Root } from "./root/index";
import { Component as SocialModuleChatIdThreadId } from "./social-module-chat-id-thread-id/index";
import { Component as SocialModuleProfileSlugAuthor } from "./social-module-profile-slug-author/index";
import { Component as Terms } from "./terms/index";

import { Component as SeoPreview } from "./seo-preview";

export const variants = {
  "social-module-chat-list": SocialModuleChatList,
  "rbac-module-subject-me-wallet-accounts": RbacModuleSubjectMeWalletAccounts,
  "rbac-module-subject-me-customer-orders": RbacModuleSubjectMeCustomerOrders,
  "rbac-module-subject-me-blog-module-publication-workspace":
    RbacModuleSubjectMeBlogModulePublicationWorkspace,
  "rbac-module-subject-me-crm-module-store-workspace":
    RbacModuleSubjectMeCrmModuleStoreWorkspace,
  "framework-service-list": FrameworkServiceList,
  "framework-service-detail": FrameworkServiceDetail,
  "seo-preview": SeoPreview,
  "admin-dashboard": AdminDashboard,
  "admin-entity-drawer": AdminEntityDrawer,
  "admin-model-edit": AdminModelEdit,
  "admin-model-list": AdminModelList,
  "admin-module-dashboard": AdminModuleDashboard,
  "admin-preview-dialog": AdminPreviewDialog,
  "admin-settings": AdminSettings,
  "admin-v2-card": AdminV2Card,
  "admin-v2-form": AdminV2Form,
  "admin-v2-list": AdminV2List,
  "admin-v2-select-input": AdminV2SelectInput,
  "admin-v2-table": AdminV2Table,
  "blog-module-article-find": BlogModuleArticleFind,
  "blog-module-article-private-slug": BlogModuleArticlePrivateSlug,
  "blog-module-article-slug": BlogModuleArticleSlug,
  "blog-module-category-slug": BlogModuleCategorySlug,
  composition: Composition,
  default: Default,
  "ecommerce-module-category-slug": EcommerceModuleCategorySlug,
  "ecommerce-module-product-find": EcommerceModuleProductFind,
  "ecommerce-module-token-find": EcommerceModuleTokenFind,
  "ecommerce-module-product-slug": EcommerceModuleProductSlug,
  framework: Framework,
  "framework-module-find": FrameworkModuleFind,
  "framework-module-slug": FrameworkModuleSlug,
  privacy: Privacy,
  "rbac-module-subject-me-authentication-registration-split":
    RbacModuleSubjectMeAuthenticationRegistrationSplit,
  "rbac-module-subject-me-authentication-reset-password":
    RbacModuleSubjectMeAuthenticationResetPassword,
  "rbac-module-subject-me-authentication-select-method":
    RbacModuleSubjectMeAuthenticationSelectMethod,
  "rbac-module-subject-me-authentication-select-method-split":
    RbacModuleSubjectMeAuthenticationSelectMethodSplit,
  "rbac-module-subject-me-ecommerce-module-order-checkout":
    RbacModuleSubjectMeEcommerceModuleOrderCheckout,
  "rbac-module-subject-me-ecommerce-module-order-checkout-confirmation":
    RbacModuleSubjectMeEcommerceModuleOrderCheckoutConfirmation,
  "rbac-module-subject-me-ecommerce-module-order-checkout-payment":
    RbacModuleSubjectMeEcommerceModuleOrderCheckoutPayment,
  "rbac-module-subject-me-settings": RbacModuleSubjectMeSettings,
  root: Root,
  "social-module-chat-id-thread-id": SocialModuleChatIdThreadId,
  "social-module-profile-slug-author": SocialModuleProfileSlugAuthor,
  terms: Terms,
};
