import { Handler as BlogModuleArticleDeleteWidget } from "../startup/blog-module/article/author/delete-widget";
import { Handler as BlogModuleArticleUpdateWidgetVisibility } from "../startup/blog-module/article/author/update-widget-visibility";
import { Handler as BlogModuleArticleReorderWidgets } from "../startup/blog-module/article/author/reorder-widgets";
import { Handler as BlogModuleArticleFindWidget } from "../startup/blog-module/article/author/find-widget";
import { Handler as BlogModuleArticleFindWidgets } from "../startup/blog-module/article/author/find-widgets";
import { Handler as BlogModuleArticleUpdateAccessProducts } from "../startup/blog-module/article/author/update-products";
import { Handler as BlogModuleArticleUpdateCover } from "../startup/blog-module/article/author/update-cover";
import { Handler as EcommerceModuleStoreFindByIdProductFind } from "../startup/ecommerce-module/store/id/product/find";
import { Handler as EcommerceModuleStoreFindByIdProductFindById } from "../startup/ecommerce-module/store/id/product/find-by-id";
import { Handler as EcommerceModuleStoreFindByIdProductCreate } from "../startup/ecommerce-module/store/id/product/create";
import { Handler as EcommerceModuleStoreFindByIdProductFindByIdUpdate } from "../startup/ecommerce-module/store/id/product/find-by-id/update";
import { Handler as EcommerceModuleStoreFindByIdProductFindByIdImageCreate } from "../startup/ecommerce-module/store/id/product/find-by-id/image/create";
import { Handler as EcommerceModuleStoreFindByIdProductFindByIdOfferCreate } from "../startup/ecommerce-module/store/id/product/find-by-id/offer/create";
import { Handler as EcommerceModuleStoreFindByIdCurrencyFind } from "../startup/ecommerce-module/store/id/currency/find";
import { Handler as EcommerceModuleStoreFindByIdDirectoryFind } from "../startup/ecommerce-module/store/id/directory/find";
import { Handler as EcommerceModuleStoreFindByIdDirectoryFindById } from "../startup/ecommerce-module/store/id/directory/find-by-id";
import { Handler as EcommerceModuleStoreFindByIdDirectoryCreate } from "../startup/ecommerce-module/store/id/directory/create";
import { Handler as EcommerceModuleStoreFindByIdDirectoryFindByIdUpdate } from "../startup/ecommerce-module/store/id/directory/find-by-id/update";
import { Handler as EcommerceModuleStoreFind } from "../startup/ecommerce-module/store/find";
import { Handler as EcommerceModuleStoreFindById } from "../startup/ecommerce-module/store/find-by-id";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleTaskOptions } from "../startup/ecommerce-module/store/id/crm-module/task-options";
import { Handler as EcommerceModuleStoreFindByIdProductCount } from "../startup/ecommerce-module/store/id/product-count";
import { Handler as EcommerceModuleStoreFindByIdOrderCount } from "../startup/ecommerce-module/store/id/order-count";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleTaskCount } from "../startup/ecommerce-module/store/id/crm-module/task-count";
import { Handler as EcommerceModuleStoreFindByIdOrderFind } from "../startup/ecommerce-module/store/id/order/find";
import { Handler as EcommerceModuleStoreFindByIdOrderFindById } from "../startup/ecommerce-module/store/id/order/find-by-id";
import { Handler as EcommerceModuleStoreFindByIdCustomerFind } from "../startup/ecommerce-module/store/id/customer/find";
import { Handler as EcommerceModuleStoreFindByIdCustomerFindById } from "../startup/ecommerce-module/store/id/customer/find-by-id";
import { Handler as EcommerceModuleStoreFindByIdEmployeeFind } from "../startup/ecommerce-module/store/id/employee/find";
import { Handler as EcommerceModuleStoreFindByIdEmployeeFindById } from "../startup/ecommerce-module/store/id/employee/find-by-id";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleFunnelFind } from "../startup/ecommerce-module/store/id/crm-module/funnel/find";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug } from "../startup/ecommerce-module/store/id/crm-module/funnel/find-by-slug";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleTaskFind } from "../startup/ecommerce-module/store/id/crm-module/task/find";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleTaskFindById } from "../startup/ecommerce-module/store/id/crm-module/task/find-by-id";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleTaskOfferFind } from "../startup/ecommerce-module/store/id/crm-module/task-offer/find";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById } from "../startup/ecommerce-module/store/id/crm-module/task/id/social-module/chat/id/thread/find-by-id";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate } from "../startup/ecommerce-module/store/id/crm-module/task/id/social-module/chat/id/thread/id/message/create";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindById } from "../startup/ecommerce-module/store/id/crm-module/task/id/social-module/chat/id/thread/id/message/id/attachment/find-by-id";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById } from "../startup/ecommerce-module/store/id/crm-module/task/id/social-module/chat/id/thread/id/artifact/find-by-id";
import { Handler as EcommerceModuleStoreFindByIdEmployeeCreate } from "../startup/ecommerce-module/store/id/employee/create";
import { Handler as EcommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate } from "../startup/ecommerce-module/store/id/employee/id/work-wallet/update";
import { Handler as EcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen } from "../startup/ecommerce-module/store/id/employee/id/social-module/chat/open";
import { Handler as EcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate } from "../startup/ecommerce-module/store/id/employee/id/social-module/thread/create";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoin } from "../startup/ecommerce-module/store/id/crm-module/task/id/social-module/chat/join";
import { Handler as EcommerceModuleStoreFindByIdOrderFindByIdWorkOpen } from "../startup/ecommerce-module/store/id/order/id/work/open";
import { Handler as EcommerceModuleStoreFindByIdOfferFindByIdQuestionCreate } from "../startup/ecommerce-module/store/id/offer/id/question/create";
import { Handler as EcommerceModuleStoreFindByIdOfferFindByIdCartAdd } from "../startup/ecommerce-module/store/id/offer/id/cart/add";
import { Handler as EcommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreate } from "../startup/ecommerce-module/store/id/order/id/crm-module/task/id/fulfillment/create";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleFunnelCreate } from "../startup/ecommerce-module/store/id/crm-module/funnel/create";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdate } from "../startup/ecommerce-module/store/id/crm-module/funnel/id/settings/update";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate } from "../startup/ecommerce-module/store/id/crm-module/funnel/id/stage/create";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate } from "../startup/ecommerce-module/store/id/crm-module/funnel/id/stage/id/update";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdate } from "../startup/ecommerce-module/store/id/crm-module/funnel/id/stage/id/position/update";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete } from "../startup/ecommerce-module/store/id/crm-module/funnel/id/stage/id/delete";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate } from "../startup/ecommerce-module/store/id/crm-module/task/id/transition/create";
import { Handler as EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate } from "../startup/ecommerce-module/store/id/crm-module/task/id/assignee/update";
import { Handler as BuyerCustomerWorkAvailability } from "../startup/ecommerce-module/customer-work/customer-work-availability";
import { Handler as BuyerCustomerWorkForOrder } from "../startup/ecommerce-module/customer-work/customer-work-for-order";
import { Handler as BuyerCustomerWork } from "../startup/ecommerce-module/customer-work/customer-work";
import { Handler as BuyerAskCustomerWork } from "../startup/ecommerce-module/customer-work/ask-customer-work";
import { Handler as BuyerAddCustomerWork } from "../startup/ecommerce-module/customer-work/add-customer-work";
import { Handler as BuyerOpenCustomerCartDiscussion } from "../startup/ecommerce-module/customer-work/open-customer-cart-discussion";
import { Handler as BuyerEnterCustomerOrderDiscussion } from "../startup/ecommerce-module/customer-work/enter-customer-order-discussion";
import { Handler as BuyerBeginCustomerCheckout } from "../startup/ecommerce-module/customer-work/begin-customer-checkout";
import { Handler as BuyerAnswerCustomerCheckout } from "../startup/ecommerce-module/customer-work/answer-customer-checkout";
import { Handler as BuyerConfirmCustomerCart } from "../startup/ecommerce-module/customer-work/confirm-customer-cart";
import { Handler as BuyerSendCustomerWorkMessage } from "../startup/ecommerce-module/customer-work/send-customer-work-message";
import { Handler as BuyerRequestCustomerHandoff } from "../startup/ecommerce-module/customer-work/request-customer-handoff";
import { Handler as BuyerApproveCustomerBudget } from "../startup/ecommerce-module/customer-work/approve-customer-budget";
import { Handler as BuyerRememberCustomerWork } from "../startup/ecommerce-module/customer-work/remember-customer-work";
import { Handler as BuyerForgetCustomerWork } from "../startup/ecommerce-module/customer-work/forget-customer-work";
import { Handler as BuyerUpdateCustomerWorkNote } from "../startup/ecommerce-module/customer-work/update-customer-work-note";
import {
  RequestSocialModuleProfileAuthor,
  RequestBlogModuleArticleOwner,
  RequestBlogModuleArticleWidgetPlacement,
} from "@sps/rbac/models/subject/backend/app/middlewares";
import { Handler as BlogModuleArticleWorkspace } from "../startup/blog-module/article/author/workspace";
import { Handler as BlogModuleArticleCreateForAuthor } from "../startup/blog-module/article/author/create";
import { Handler as BlogModuleArticleUpdate } from "../startup/blog-module/article/author/update";
import { Handler as BlogModuleArticleDelete } from "../startup/blog-module/article/author/delete";
import { Handler as BlogModuleArticleCreateWidget } from "../startup/blog-module/article/author/create-widget";
import { Handler as BlogModuleArticleUpdateWidget } from "../startup/blog-module/article/author/update-widget";
import { Handler as BlogModuleArticleUploadFile } from "../startup/blog-module/article/author/file";
import { Handler as ArticleAccessProducts } from "../startup/ecommerce-module/article-access-products";
import { Handler as BlogModuleArticleFindByIdPrivateFileFind } from "../startup/blog-module/article/private-files/find";
import { Handler as BlogModuleArticleFindByIdPrivateFileCreate } from "../startup/blog-module/article/private-files/create";
import { Handler as BlogModuleArticleFindByIdPrivateFileFindByIdRoleCreate } from "../startup/blog-module/article/private-files/find-by-id/role/create";
import { Handler as BlogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDelete } from "../startup/blog-module/article/private-files/find-by-id/role/find-by-id/delete";

import { RequestBodyFitsUploadLimit } from "@sps/file-storage/models/file/backend/app/middlewares";
import { Handler as ProtectedFile } from "../startup/protected-file";
import { Handler as OrderPaymentProvider } from "../startup/ecommerce-module/order/payment-intent/provider";
import { Handler as OrderPaymentCheck } from "../startup/ecommerce-module/order/payment-intent/check";
import { Handler as OrderPaymentWebhook } from "../startup/ecommerce-module/order/payment-intent/provider-webhook";
import { Handler as CustomerWork } from "../startup/ecommerce-module/customer-work";
import { Handler as CatalogStoreCreate } from "../startup/ecommerce-module/catalog/store/create";
import { Handler as CatalogStoreUpdate } from "../startup/ecommerce-module/catalog/store/update";
import { Handler as CatalogStoreDelete } from "../startup/ecommerce-module/catalog/store/delete";
import { Handler as CatalogProductUpdate } from "../startup/ecommerce-module/catalog/product/update";
import { Handler as CatalogProductDelete } from "../startup/ecommerce-module/catalog/product/delete";
import { Handler as CatalogOfferCreate } from "../startup/ecommerce-module/catalog/offer/create";
import { Handler as CatalogOfferUpdate } from "../startup/ecommerce-module/catalog/offer/update";
import { Handler as CatalogOfferDelete } from "../startup/ecommerce-module/catalog/offer/delete";
import { Handler as CatalogOfferLinkCreate } from "../startup/ecommerce-module/catalog/offer-link/create";
import { Handler as CatalogOfferLinkUpdate } from "../startup/ecommerce-module/catalog/offer-link/update";
import { Handler as CatalogOfferLinkDelete } from "../startup/ecommerce-module/catalog/offer-link/delete";
import { Handler as CatalogAttributeUpdate } from "../startup/ecommerce-module/catalog/attribute/update";
import { Handler as CatalogAttributeDelete } from "../startup/ecommerce-module/catalog/attribute/delete";
import { Handler as CatalogStoreAttributeCreate } from "../startup/ecommerce-module/catalog/store-attribute/create";
import { Handler as CatalogStoreAttributeUpdate } from "../startup/ecommerce-module/catalog/store-attribute/update";
import { Handler as CatalogStoreAttributeDelete } from "../startup/ecommerce-module/catalog/store-attribute/delete";
import { Handler as CatalogProductAttributeCreate } from "../startup/ecommerce-module/catalog/product-attribute/create";
import { Handler as CatalogProductAttributeUpdate } from "../startup/ecommerce-module/catalog/product-attribute/update";
import { Handler as CatalogProductAttributeDelete } from "../startup/ecommerce-module/catalog/product-attribute/delete";
import { Handler as CatalogOfferAttributeCreate } from "../startup/ecommerce-module/catalog/offer-attribute/create";
import { Handler as CatalogOfferAttributeUpdate } from "../startup/ecommerce-module/catalog/offer-attribute/update";
import { Handler as CatalogOfferAttributeDelete } from "../startup/ecommerce-module/catalog/offer-attribute/delete";
import { Handler as CatalogAttributeKeyLinkCreate } from "../startup/ecommerce-module/catalog/attribute-key-link/create";
import { Handler as CatalogAttributeKeyLinkUpdate } from "../startup/ecommerce-module/catalog/attribute-key-link/update";
import { Handler as CatalogAttributeKeyLinkDelete } from "../startup/ecommerce-module/catalog/attribute-key-link/delete";
import { Handler as CatalogAttributeCurrencyCreate } from "../startup/ecommerce-module/catalog/attribute-currency/create";
import { Handler as CatalogAttributeCurrencyUpdate } from "../startup/ecommerce-module/catalog/attribute-currency/update";
import { Handler as CatalogAttributeCurrencyDelete } from "../startup/ecommerce-module/catalog/attribute-currency/delete";
import { Handler as ProviderStoreAgent } from "../startup/provider-connections/store-agent";
import { Handler as ProviderConnectStore } from "../startup/provider-connections/connect-store";
import { Handler as ProviderRotateStore } from "../startup/provider-connections/rotate-store";
import { Handler as ProviderRevokeStore } from "../startup/provider-connections/revoke-store";
import { Handler as ProviderAdminAgent } from "../startup/provider-connections/admin-agent";
import { Handler as ProviderConnectAdmin } from "../startup/provider-connections/connect-admin";
import { Handler as ProviderRotateAdmin } from "../startup/provider-connections/rotate-admin";
import { Handler as ProviderRevokeAdmin } from "../startup/provider-connections/revoke-admin";
import { Handler as ProviderList } from "../startup/provider-connections/list";
import { Handler as ProviderAssociations } from "../startup/provider-connections/associations";
import { Handler as ProviderReconcile } from "../startup/provider-connections/reconcile";
import { Handler as ProviderFund } from "../startup/provider-connections/fund";
import { Handler as StorefrontConversations } from "../startup/ecommerce-module/storefront/list";
import { Handler as StorefrontDialog } from "../startup/ecommerce-module/storefront/dialog";
import { Handler as StorefrontOpenConsultation } from "../startup/ecommerce-module/storefront/open-consultation";
import { Handler as StorefrontOrderProduct } from "../startup/ecommerce-module/storefront/order-product";
import { Handler as StorefrontOrderRecommendation } from "../startup/ecommerce-module/storefront/order-recommendation";
import { Handler as StorefrontDialogOrder } from "../startup/ecommerce-module/storefront/order-reply";
import { Handler as StorefrontResume } from "../startup/ecommerce-module/storefront/resume";
import { Handler as StorefrontExit } from "../startup/ecommerce-module/storefront/exit";
import { Handler as CatalogStoreAttributeSet } from "../startup/ecommerce-module/catalog/store-attribute/set";
import { Handler as CatalogProductAttributeSet } from "../startup/ecommerce-module/catalog/product-attribute/set";
import { Handler as CatalogOfferAttributeSet } from "../startup/ecommerce-module/catalog/offer-attribute/set";
import { Handler as CatalogContext } from "../startup/ecommerce-module/catalog/context";
import { Handler as BlogModuleArticleCreate } from "../startup/blog-module/article/create";
import { Handler as FreezeSubscriptionPeriod } from "../startup/ecommerce-module/order/freeze-subscription-period";
import { Handler as SubjectProfileAvatarUpdate } from "../startup/social-module/profile/find-by-id/avatar/update";
import { Handler as SubjectBalance } from "../startup/billing-module/balance";
import { Handler as SubjectProfileAvatarFind } from "../startup/social-module/profile/find-by-id/avatar/find";
import { Handler as SubjectProfileUpdate } from "../startup/social-module/profile/find-by-id/update";
import { Handler as SocialModuleProfileFind } from "../startup/social-module/profile/find";
import { Handler as IdentityChangeEmail } from "../startup/identity/change-email";
import { Handler as KnowledgeSourceFiles } from "../startup/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find-by-id/files";
import "reflect-metadata";
import { inject, injectable } from "inversify";
import {
  DI,
  RequestBodyFitsLimitMiddleware,
  RESTController,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/subject/backend/repository/database";
import { customerWorkTelegramCheckoutPath } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import { articleInlineImageLimits } from "@sps/rbac/models/subject/sdk/model";
import { Service } from "../../service";
import { Context } from "hono";
import {
  RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ACCOUNT,
  RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ADDRESS,
  RBAC_RATE_LIMIT_SESSION_ATTEMPTS_PER_ADDRESS,
} from "@sps/shared-utils";
import {
  RequestCustomerWorkResource,
  RequestStoreResource,
  RequestStorefrontStore,
  RequestStorefrontResource,
  RequestProviderResource,
  RequestCatalogResource,
  RequestCustomerWorkChat,
  RequestProfileSubjectIdOwner,
  RequestRateLimit,
  RequestPasswordAttempts,
  RequestSocialModuleThreadBelongsToChat,
  RequestSubjectCanManageChatAgentProfile,
  RequestSubjectIdOwner,
  RequestSignedInSubject,
  RequestWalletResource,
  RequestOperatorSecret,
  RequestAuthenticatedAdmin,
  RequestPrivatePermission,
  RequestSubjectOwnsEcommerceModuleOrder,
  RequestSubjectOwnsSocialModuleChat,
  RequestSubjectOwnsIdentity,
} from "../../../../../middlewares";

import { Handler as AuthenticationMe } from "../startup/authentication/me";
import { Handler as AuthenticationIsAuthorized } from "../startup/authentication/is-authorized";
import { Handler as AuthenticationLogout } from "../startup/authentication/logout";
import { Handler as AuthenticationEmailAndPasswordForgotPassword } from "../startup/authentication/email-and-password/forgot-password";
import { Handler as AuthenticationEmailAndPasswordResetPassword } from "../startup/authentication/email-and-password/reset-password";
import { Handler as AuthenticationEmailAndPasswordRegistraion } from "../startup/authentication/email-and-password/registration";
import { Handler as AuthenticationInit } from "../startup/authentication/init";
import { Handler as AuthenticationEmailAndPasswordAuthentication } from "../startup/authentication/email-and-password/authentication";
import { Handler as AuthenticationRefresh } from "../startup/authentication/refresh";
import { Handler as AuthenticationEthereumVirtualMachineNonce } from "../startup/authentication/ethereum-virtual-machine/nonce";
import { Handler as AuthenticationEthereumVirtualMachine } from "../startup/authentication/ethereum-virtual-machine";
import { Handler as AuthenticationOAuthStart } from "../startup/authentication/oauth/start";
import { Handler as AuthenticationOAuthCallback } from "../startup/authentication/oauth/callback";
import { Handler as AuthenticationOAuthExchange } from "../startup/authentication/oauth/exchange";

import { Handler as CreatePublicReadPermission } from "../startup/permissions";
import { Handler as PermissionDefaults } from "../startup/permission-defaults";
import { Handler as Diagnostics } from "../startup/diagnostics";
import { Handler as RevalidateHostCache } from "../startup/revalidate-host-cache";
import { Handler as Notify } from "../startup/notify";
import { Handler as Check } from "../startup/check";
import { Handler as DeleteAnonymous } from "../startup/delete-anonymous";
import { Handler as FindByIdCheck } from "../startup/findById/check";

import { Handler as IdentitiesList } from "../startup/identity/find";
import { Handler as IdentitiesUpdate } from "../startup/identity/update";
import { Handler as IdentitiesCreate } from "../startup/identity/create";
import { Handler as IdentitiesDelete } from "../startup/identity/delete";

import { Handler as EcommerceModuleProductsEnforce } from "../startup/ecommerce-module/product/enforce";
import { Handler as EcommerceModuleOrderCreate } from "../startup/ecommerce-module/order/create";
import { Handler as EcommerceModuleOrderRepeat } from "../startup/ecommerce-module/order/id/repeat";
import { Handler as EcommerceModuleOrderSelection } from "../startup/ecommerce-module/order/id/selection";
import { Handler as EcommerceModuleOrderIdUpdate } from "../startup/ecommerce-module/order/id/update";
import { Handler as EcommerceModuleOrderIdDelete } from "../startup/ecommerce-module/order/id/delete";
import { Handler as EcommerceModuleOrderList } from "../startup/ecommerce-module/order/list";
import { Handler as EcommerceModuleOrderTotal } from "../startup/ecommerce-module/order/total";
import { Handler as EcommerceModuleOrderQuantity } from "../startup/ecommerce-module/order/quantity";
import { Handler as EcommerceModuleOrdersToProductsList } from "../startup/ecommerce-module/orders-to-products/list";
import { Handler as EcommerceModuleOrderIdTotal } from "../startup/ecommerce-module/order/id/total";
import { Handler as EcommerceModuleOrderIdQuantity } from "../startup/ecommerce-module/order/id/quantity";
import { Handler as EcommerceModuleProductIdCheckout } from "../startup/ecommerce-module/product/id/checkout";
import { Handler as EcommerceModuleOrderCheckout } from "../startup/ecommerce-module/order/checkout";

import { Handler as CrmModuleFromRequestCreate } from "../startup/crm-module/from/request/create";
import { Handler as OrderSupport } from "../startup/ecommerce-module/order/id/support";
import { Handler as OrderWork } from "../startup/ecommerce-module/order/id/work";
import { Handler as OrderWorkArtifact } from "../startup/ecommerce-module/order/id/work/artifact/read";
import { Handler as OrderWorkArtifactKnowledgeCreate } from "../startup/ecommerce-module/order/id/work/artifact/knowledge/create";
import { Handler as OrderWorkArtifactKnowledgeDelete } from "../startup/ecommerce-module/order/id/work/artifact/knowledge/delete";

import { Handler as SocialModuleProfileFindByIdChatFind } from "../startup/social-module/profile/find-by-id/chat/find";
import { Handler as SocialModuleChatCoverContent } from "../startup/social-module/profile/find-by-id/chat/find-by-id/cover";
import { Handler as SocialModuleProfileFindByIdChatFindById } from "../startup/social-module/profile/find-by-id/chat/find-by-id";
import { Handler as SocialModuleProfileFindByIdChatFindByIdMessageFind } from "../startup/social-module/profile/find-by-id/chat/find-by-id/message/find";
import { Handler as SocialModuleProfileFindByIdChatFindByIdMessageCreate } from "../startup/social-module/profile/find-by-id/chat/find-by-id/message/create";
import { Handler as SocialModuleProfileFindByIdChatFindByIdMessageUpdate } from "../startup/social-module/profile/find-by-id/chat/find-by-id/message/update";
import { Handler as SocialModuleProfileFindByIdChatFindByIdMessageDelete } from "../startup/social-module/profile/find-by-id/chat/find-by-id/message/delete";
import { Handler as SocialModuleProfileFindByIdChatFindByIdOpenrouterModelFind } from "../startup/social-module/profile/find-by-id/chat/find-by-id/openrouter/models";
import { Handler as SocialModuleProfileFindByIdChatFindByIdOpenrouterModelFavorites } from "../startup/social-module/profile/find-by-id/chat/find-by-id/openrouter/model-favorites";
import { Handler as PersonalKnowledgeSources } from "../startup/social-module/profile/find-by-id/knowledge/source/personal";
import { Handler as SocialModuleProfileFindByIdKnowledgeSourceFind } from "../startup/social-module/profile/find-by-id/knowledge/source/find";
import { Handler as SocialModuleProfileFindByIdKnowledgeSourceCreate } from "../startup/social-module/profile/find-by-id/knowledge/source/create";
import { Handler as SocialModuleProfileFindByIdKnowledgeSourceFindByIdUpdate } from "../startup/social-module/profile/find-by-id/knowledge/source/find-by-id/update";
import { Handler as SocialModuleProfileFindByIdKnowledgeSourceFindByIdReindex } from "../startup/social-module/profile/find-by-id/knowledge/source/find-by-id/reindex";
import { Handler as SocialModuleProfileFindByIdKnowledgeSourceFindByIdDelete } from "../startup/social-module/profile/find-by-id/knowledge/source/find-by-id/delete";
import { Handler as SocialModuleProfileFindByIdMcpServerFind } from "../startup/social-module/profile/find-by-id/mcp/server/find";
import { Handler as SocialModuleProfileFindByIdChatFindByIdThreadFindByIdSkillFindByIdRun } from "../startup/social-module/profile/find-by-id/chat/find-by-id/thread/find-by-id/skill/find-by-id/run";
import { Handler as SocialModuleProfileFindByIdChatCreate } from "../startup/social-module/profile/find-by-id/chat/create";
import { Handler as SocialModuleProfileFindByIdChatFindByIdDelete } from "../startup/social-module/profile/find-by-id/chat/find-by-id/delete";
import { Handler as SocialModuleProfileFindByIdChatFindByIdActionCreate } from "../startup/social-module/profile/find-by-id/chat/find-by-id/action/create";
import { Handler as SocialModuleProfileFindByIdChatFindByIdActionFind } from "../startup/social-module/profile/find-by-id/chat/find-by-id/action/find";
import { Handler as SocialModuleChatCreate } from "../startup/social-module/chat/create";
import { Handler as SocialModuleChatFindByIdUpdate } from "../startup/social-module/chat/find-by-id/update";
import { Handler as ChatPresence } from "../startup/social-module/chat/find-by-id/thread/presence";
import { Handler as SocialModuleChatFindByIdThreadFind } from "../startup/social-module/chat/find-by-id/thread/find";
import { Handler as SocialModuleChatFindByIdThreadCreate } from "../startup/social-module/chat/find-by-id/thread/create";
import { Handler as SocialModuleChatFindByIdThreadUpdate } from "../startup/social-module/chat/find-by-id/thread/update";
import { Handler as SocialModuleChatFindByIdThreadDelete } from "../startup/social-module/chat/find-by-id/thread/delete";
import { Handler as ChatTyping } from "../startup/social-module/chat/find-by-id/thread/typing";
import { Handler as SocialModuleChatFindByIdThreadMarkRead } from "../startup/social-module/chat/find-by-id/thread/mark-read";
import { Handler as SocialModuleChatFindByIdProfileCreate } from "../startup/social-module/chat/find-by-id/profile/create";
import { Handler as SocialModuleChatFindByIdProfileSearch } from "../startup/social-module/chat/find-by-id/profile/search";
import { Handler as SocialModuleChatFindByIdProfileDelete } from "../startup/social-module/chat/find-by-id/profile/delete";
import { Handler as SocialModuleChatFindByIdAgentSubjectSearch } from "../startup/social-module/chat/find-by-id/agent-subject/search";
import { Handler as SocialModuleProfileFindByIdChatFindByIdProfileFindByIdUpdate } from "../startup/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/update";
import { Handler as SocialModuleProfileFindByIdChatFindByIdProfileFind } from "../startup/social-module/profile/find-by-id/chat/find-by-id/profile/find";
import { Handler as SocialModuleProfileFindByIdChatFindByIdProfileFindByIdAvatarUpdate } from "../startup/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/avatar/update";
import { Handler as SocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillFind } from "../startup/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/find";
import { Handler as SocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillCreate } from "../startup/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/create";
import { Handler as SocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUpdate } from "../startup/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/update";
import { Handler as SocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillAvailable } from "../startup/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/available";
import { Handler as SocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillLink } from "../startup/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/link";
import { Handler as SocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUnlink } from "../startup/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/unlink";
import { Handler as SocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFind } from "../startup/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find";
import { Handler as SocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceCreate } from "../startup/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/create";
import { Handler as SocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdUpdate } from "../startup/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find-by-id/update";
import { Handler as SocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdReindex } from "../startup/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find-by-id/reindex";
import { Handler as SocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdDelete } from "../startup/social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find-by-id/delete";
import { Handler as TelegramStorefront } from "../startup/telegram/storefront";
import { Handler as Wallets } from "../startup/billing-module/wallet/find";
import { Handler as CreateWallet } from "../startup/billing-module/wallet/create";
import { Handler as StoreWallets } from "../startup/ecommerce-module/store/id/billing-module/wallet/find";
import { Handler as StoreWalletAssignments } from "../startup/ecommerce-module/store/id/billing-module/wallet-assignment/find";
import { Handler as StoreWalletOptions } from "../startup/ecommerce-module/store/id/billing-module/wallet/options";
import { Handler as CreateStoreRevenueAccount } from "../startup/ecommerce-module/store/id/billing-module/revenue-account/create";
import { Handler as AssignStoreWallet } from "../startup/ecommerce-module/store/id/billing-module/wallet-assignment/create";
import { Handler as EndStoreWalletAssignment } from "../startup/ecommerce-module/store/id/billing-module/wallet-assignment/id/end";
import { Handler as PublishOfferPrice } from "../startup/ecommerce-module/store/id/offer/id/price/create";
import { Handler as OfferPriceHistory } from "../startup/ecommerce-module/store/id/offer/id/price-history";
import { Handler as Wallet } from "../startup/billing-module/wallet/find-by-id";
import { Handler as TransactionFind } from "../startup/billing-module/transaction/find";
import { Handler as TransactionCreate } from "../startup/billing-module/transaction/create";
import { Handler as TransactionFindByIdPlanCopy } from "../startup/billing-module/transaction/plan/id/copy";
import { Handler as TransactionFindByIdPlanComplete } from "../startup/billing-module/transaction/plan/id/complete";
import { Handler as TransactionFindByIdPlanCancel } from "../startup/billing-module/transaction/plan/id/cancel";
import { Handler as TransactionFindByIdPlanFulfil } from "../startup/billing-module/transaction/plan/id/fulfil";
import { Handler as TransactionFindByIdFactCorrect } from "../startup/billing-module/transaction/fact/id/correct";
import { Handler as TransactionFindByIdFactMatch } from "../startup/billing-module/transaction/fact/id/match";
import { Handler as WalletHistory } from "../startup/billing-module/wallet/id/history";
import { Handler as WalletTransferRecipientFindById } from "../startup/billing-module/wallet/id/transfer-recipient/find-by-id";
import { Handler as UpdateWalletCurrencyPolicy } from "../startup/billing-module/wallet/id/currency-policy/update";
import { Handler as UpdateWalletTitle } from "../startup/billing-module/wallet/id/title/update";
import { Handler as StartWalletServicing } from "../startup/billing-module/wallet/id/servicing/start";
import { Handler as EndWalletServicing } from "../startup/billing-module/wallet/id/servicing/id/end";
import { Handler as QuoteWalletTransfer } from "../startup/billing-module/wallet/id/transfer/quote";
import { Handler as ConfirmWalletTransfer } from "../startup/billing-module/wallet/id/transfer/confirm";
import { Handler as QuoteWalletExchange } from "../startup/billing-module/wallet/id/exchange/quote";
import { Handler as ConfirmWalletExchange } from "../startup/billing-module/wallet/id/exchange/confirm";
import { Handler as PrepareWalletPayment } from "../startup/billing-module/wallet/id/order/id/payment/prepare";
import { Handler as ConfirmWalletPayment } from "../startup/billing-module/wallet/id/order/id/payment/confirm";
import { Handler as StoreWallet } from "../startup/ecommerce-module/store/id/billing-module/wallet/find-by-id";
import { Handler as StoreWalletTransferOffers } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/transfer-offers";
import { Handler as StoreWalletHistory } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/history";
import { Handler as StoreWalletTransferRecipientFindById } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/transfer-recipient/find-by-id";
import { Handler as UpdateStoreWalletCurrencyPolicy } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/currency-policy/update";
import { Handler as UpdateStoreWalletTitle } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/title/update";
import { Handler as StartStoreWalletServicing } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/servicing/start";
import { Handler as EndStoreWalletServicing } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/servicing/id/end";
import { Handler as QuoteStoreWalletTransfer } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/transfer/quote";
import { Handler as ConfirmStoreWalletTransfer } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/transfer/confirm";
import { Handler as PrepareStoreWalletPayment } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/order/id/payment/prepare";
import { Handler as ConfirmStoreWalletPayment } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/order/id/payment/confirm";
import { Handler as CheckoutWalletOptions } from "../startup/ecommerce-module/order/id/wallet-option";
import { Handler as CancelSubscriptionRenewal } from "../startup/ecommerce-module/order/id/subscription-renewal/cancel";
import { Handler as OrderPayments } from "../startup/ecommerce-module/order/id/payment/find";
import { Handler as StoreOrderPayments } from "../startup/ecommerce-module/store/id/order/id/payment/find";
import { Handler as AllocateOrderPayout } from "../startup/ecommerce-module/store/id/order/id/payout-allocation/create";
import { Handler as RecordOrderWorkExpense } from "../startup/ecommerce-module/store/id/order/id/work-expense/create";
import { TransactionAccess } from "../../service/startup/billing/transaction";
import { PersonalWallet } from "../../service/startup/billing/accounts/access/personal-wallet";
import { StoreOwner } from "../../service/startup/billing/accounts/access/store-owner";
import { StoreWallet as StoreWalletAccess } from "../../service/startup/billing/accounts/access/store-wallet";
import { Buyer } from "../../service/startup/billing/accounts/access/buyer";
import { Seller } from "../../service/startup/billing/accounts/access/seller";
import { Handler as TelegramBootstrap } from "../startup/telegram/bootstrap";
import { Handler as TelegramSyncMembership } from "../startup/telegram/sync-membership";

@injectable()
export class Controller extends RESTController<(typeof Table)["$inferSelect"]> {
  service: Service;

  configureRoleRevocation() {
    return this.service.configureRoleRevocation();
  }

  constructor(@inject(DI.IService) service: Service) {
    super(service);
    this.service = service;
    const profileOwner = new RequestProfileSubjectIdOwner(this.service);
    const personalProfileOwner = profileOwner.init({
      requireJwt: true,
      personalProfileOnly: true,
      activeSubjectId: (token) =>
        this.service.isAuthorizedService.getSubjectId(token),
    });
    const customerSession = new RequestSubjectIdOwner().init({
      requireJwt: true,
      activeSubjectId: (token) =>
        this.service.isAuthorizedService.getSubjectId(token),
    });
    const identityOwner = new RequestSubjectOwnsIdentity(
      () => this.service.module.subjectsToIdentities,
    ).init();
    const customerResource = new RequestCustomerWorkResource();
    const customerTask = customerResource.init(
      (customerId, storeId, taskId) =>
        this.service.customerWork.taskForCustomer(customerId, {
          storeId,
          taskId,
        }),
      "taskId",
    );
    const customerOrder = customerResource.init(
      (customerId, storeId, orderId) =>
        this.service.customerWork.assertOrderScope(
          customerId,
          storeId,
          orderId,
        ),
      "orderId",
    );
    const customerOffer = customerResource.init(
      (_customerId, storeId, productId, offerId) =>
        this.service.customerWork.assertOfferScope({
          storeId,
          productId,
          offerId,
        }),
      "productId",
      "offerId",
    );
    const privatePermission = new RequestPrivatePermission().init();
    const authenticatedAdmin = new RequestAuthenticatedAdmin().init({
      authenticationMe: (props) => this.service.authenticationMe(props),
      isAdmin: (subjectId) => this.service.isAdmin(subjectId),
    });
    const signedInSubject = new RequestSignedInSubject().init({
      getSubjectId: (token) =>
        this.service.isAuthorizedService.getSubjectId(token),
      isAuthenticated: async (subjectId) =>
        Boolean(
          (await this.service.authenticationMe({ subjectId }))?.authenticated,
        ),
    });
    const access = new RequestWalletResource();
    const transactions = new TransactionAccess(this.service);
    const plan = access.init(
      (actor, id) => transactions.check(actor, id, "plan"),
      "planId",
    );
    const recorded = access.init(
      (actor, id) => transactions.check(actor, id, "recorded"),
      "factId",
    );
    const source = access.init(
      (actor, id) => transactions.check(actor, id, "fact"),
      "transactionId",
    );
    const posted = access.init(
      (actor, id) => transactions.check(actor, id, "posted"),
      "postedId",
    );
    const personal = access.init(
      (actorId, walletId) =>
        new PersonalWallet(this.service).check(actorId, walletId),
      "walletId",
    );
    const owner = access.init(
      (actorId, storeId) =>
        new StoreOwner(this.service).check(actorId, storeId),
      "storeId",
    );
    const settlement = access.init(
      (actorId, storeId, walletId) =>
        new StoreWalletAccess(this.service).check(actorId, storeId, walletId),
      "storeId",
      "walletId",
    );
    const buyer = access.init(
      (actorId, orderId) => new Buyer(this.service).check(actorId, orderId),
      "orderId",
    );
    const seller = access.init(
      (actorId, storeId, orderId) =>
        new Seller(this.service).check(actorId, storeId, orderId),
      "storeId",
      "orderId",
    );
    const profilePath = "/:id/social-module/profiles/:profileId";
    const authorArticles = profilePath + "/blog-module/articles";
    const authorArticleService = this.service.authorArticles;
    const articleProfile = new RequestSocialModuleProfileAuthor().init(
      (scope) => authorArticleService.assertProfile(scope),
    );
    const articleOwner = new RequestBlogModuleArticleOwner().init((scope) =>
      authorArticleService.managedArticle(scope),
    );
    const articleWidgetPlacement =
      new RequestBlogModuleArticleWidgetPlacement().init((scope) =>
        authorArticleService.assertPlacement(scope),
      );
    const articleAccess = [signedInSubject, articleProfile, articleOwner];
    const articleBodyLimit = new RequestBodyFitsLimitMiddleware({
      maxBytes: articleInlineImageLimits.maxMediaBytes + 1024 * 1024,
      limitName: "article upload limit",
    }).init();
    const articleAccessProducts =
      profilePath + "/blog-module/article-access-products";
    const storeAccess = this.service.storeAccess;
    const resource = new RequestStoreResource();

    const storefrontStore = new RequestStorefrontStore().init(
      (customerId, storeId) =>
        this.service.storefront.ensureStorefrontAccess(customerId, storeId),
    );
    const storefrontResource = new RequestStorefrontResource();
    const storefrontTask = storefrontResource.init(
      (customerId, storeId, taskId) =>
        this.service.storefront.ensureTaskAccess(customerId, storeId, taskId),
      "taskId",
    );
    const storefrontProduct = storefrontResource.init(
      (customerId, storeId, productId) =>
        this.service.storefront.ensureProductAccess(
          customerId,
          storeId,
          productId,
        ),
      "productId",
    );
    const storefrontRecommendation = storefrontResource.init(
      (customerId, storeId, messageId, productId) =>
        this.service.storefront.ensureRecommendationAccess(
          customerId,
          storeId,
          messageId,
          productId,
        ),
      "messageId",
      "productId",
    );
    const providerAccess = new RequestProviderResource();
    const providerStoreOwner = providerAccess.init(
      (actorId, storeId) =>
        this.service.providerConnections.assertOwner(actorId, storeId),
      "storeId",
    );
    const providerStoreAgent = providerAccess.init(
      (actorId, storeId, agentId) =>
        this.service.providerConnections.assertManageAgent(
          actorId,
          storeId,
          agentId,
        ),
      "storeId",
      "agentSubjectId",
    );
    const providerAdminAgent = providerAccess.init(
      (actorId, agentId) =>
        this.service.providerConnections.assertManageAgent(
          actorId,
          undefined,
          agentId,
        ),
      "agentSubjectId",
    );
    const providerAgentConnection = providerAccess.init(
      (_actorId, agentId, connectionId) =>
        this.service.providerConnections.requireConnection(
          agentId,
          connectionId,
        ),
      "agentSubjectId",
      "connectionId",
    );
    const providerReservation = providerAccess.init(
      (actorId, storeId, connectionId, executionId) =>
        this.service.providerConnections.reservationAgent(actorId, {
          storeId,
          connectionId,
          executionId,
        }),
      "storeId",
      "connectionId",
      "executionId",
    );
    const providerTask = providerAccess.init(
      (actorId, storeId, connectionId, executionId, taskId) =>
        this.service.providerConnections.reservationAgent(actorId, {
          storeId,
          connectionId,
          executionId,
          taskId,
        }),
      "storeId",
      "connectionId",
      "executionId",
      "taskId",
    );
    const catalogAccess = new RequestCatalogResource();
    const catalog = this.service.ecommerceCatalog;
    const catalogReader = resource.init((actorId, storeId) =>
      this.service.storeProducts.storeAccess(actorId, storeId),
    );
    const catalogOfferProduct = resource.init(
      (actorId, storeId, productId) =>
        catalog.assertProductSupportsNewOffer(actorId, storeId, productId),
      "productId",
    );
    const catalogStoreOwner = catalogAccess.init(
      (actorId, storeId) => catalog.assertOwner(actorId, "store", storeId),
      "storeId",
    );
    const catalogProductOwner = catalogAccess.init(
      (actorId, productId) =>
        catalog.assertOwner(actorId, "product", productId),
      "productId",
    );
    const catalogStoreProduct = catalogAccess.init(
      (actorId, storeId, productId) =>
        catalog.assertOwner(actorId, "product", productId, false, storeId),
      "storeId",
      "productId",
    );
    const catalogStoreOffer = catalogAccess.init(
      (actorId, storeId, offerId) =>
        catalog.assertStoreOffer(actorId, storeId, offerId),
      "storeId",
      "offerId",
    );
    const catalogStoreAttribute = catalogAccess.init(
      (actorId, storeId, attributeId) =>
        catalog.assertStoreAttribute(actorId, storeId, attributeId),
      "storeId",
      "attributeId",
    );
    const catalogOfferLinkScope = catalogAccess.init(
      (_subjectId, parentId, linkId) =>
        catalog.assertLink(
          "stores-to-products-to-stores-to-products",
          "sourceStoresToProductsId",
          parentId,
          linkId,
        ),
      "offerId",
      "linkId",
    );
    const catalogStoreAttributeScope = catalogAccess.init(
      (_subjectId, parentId, linkId) =>
        catalog.assertLink("stores-to-attributes", "storeId", parentId, linkId),
      "storeId",
      "linkId",
    );
    const catalogProductAttributeScope = catalogAccess.init(
      (_subjectId, parentId, linkId) =>
        catalog.assertLink(
          "products-to-attributes",
          "productId",
          parentId,
          linkId,
        ),
      "productId",
      "linkId",
    );
    const catalogOfferAttributeScope = catalogAccess.init(
      (_subjectId, parentId, linkId) =>
        catalog.assertLink(
          "stores-to-products-to-attributes",
          "storesToProductsId",
          parentId,
          linkId,
        ),
      "offerId",
      "linkId",
    );
    const catalogAttributeKeyLinkScope = catalogAccess.init(
      (_subjectId, parentId, linkId) =>
        catalog.assertLink(
          "attribute-keys-to-attributes",
          "attributeId",
          parentId,
          linkId,
        ),
      "attributeId",
      "linkId",
    );
    const catalogAttributeCurrencyScope = catalogAccess.init(
      (_subjectId, parentId, linkId) =>
        catalog.assertLink(
          "attributes-to-billing-module-currencies",
          "attributeId",
          parentId,
          linkId,
        ),
      "attributeId",
      "linkId",
    );
    const storeManager = resource.init((actorId, storeId) =>
      storeAccess.access(actorId, storeId),
    );
    const storeStaff = resource.init((actorId, storeId) =>
      storeAccess.taskAccess(actorId, storeId),
    );
    const storeOwner = resource.init((actorId, storeId) =>
      storeAccess.assertOwner(actorId, storeId),
    );
    const storeEmployee = resource.init(
      (actorId, storeId, subjectId) =>
        this.service.storeEmployees.assertAgent(actorId, storeId, subjectId),
      "subjectId",
    );
    const storeTask = resource.init(
      (actorId, storeId, taskId) =>
        this.service.storeTaskAccess.assertTaskScope(actorId, storeId, taskId),
      "taskId",
    );
    const storeFunnel = resource.init(
      (_actorId, storeId, funnelId) =>
        this.service.storeFunnelAccess.storeFunnel(storeId, funnelId),
      "funnelId",
    );
    const storeStage = resource.init(
      (_actorId, storeId, funnelId, stageId) =>
        this.service.storeFunnelAccess.assertStage(storeId, funnelId, stageId),
      "funnelId",
      "stageId",
    );
    const storeOrder = resource.init(
      (_actorId, storeId, orderId) =>
        this.service.storeOrderAccess.assertStoreOrder(storeId, orderId),
      "orderId",
    );
    const storeOffer = resource.init(
      (_actorId, storeId, offerId) =>
        this.service.storeCatalogue.assertOffer(storeId, offerId),
      "offerId",
    );
    const customerChat = new RequestCustomerWorkChat(this.service.customerWork);
    const chatSubjectOwner = new RequestSubjectIdOwner().init({
      activeSubjectId: (token) =>
        this.service.isAuthorizedService.getSubjectId(token),
    });
    const chatProfileOwner = profileOwner.init({
      activeProfileOnly: true,
      activeSubjectId: (token) =>
        this.service.isAuthorizedService.getSubjectId(token),
    });
    const chatParticipant = new RequestSubjectOwnsSocialModuleChat(
      this.service,
    ).init();
    const chatMemberProfile = new RequestSubjectOwnsSocialModuleChat(
      this.service,
    ).init({ requireProfile: true });
    const chatThread = new RequestSocialModuleThreadBelongsToChat(
      this.service,
    ).init();
    const modelFavoritesPath =
      "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/openrouter/model-favorites";
    const authenticatedProfileOwner = profileOwner.init({
      activeProfileOnly: true,
      requireJwt: true,
      activeSubjectId: (token) =>
        this.service.isAuthorizedService.getSubjectId(token),
    });
    const typingPath =
      "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/typing";
    const threadReadPath =
      "/:id/social-module/chats/:socialModuleChatId/threads/:socialModuleThreadId/read";
    const routes: Parameters<typeof this.bindHttpRoutes>[0] = [
      {
        method: "GET",
        path: "/:id/ecommerce-module/orders/:orderId/work",
        handler: (c: Context) =>
          new OrderWork(this.service.orderWorkRead).execute(c),
        middlewares: [signedInSubject],
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/orders/:orderId/work/artifacts/:artifactId",
        handler: (c: Context) =>
          new OrderWorkArtifact(this.service.orderWorkArtifact).execute(c),
        middlewares: [signedInSubject],
      },
      {
        method: "HEAD",
        path: "/:id/ecommerce-module/orders/:orderId/work/artifacts/:artifactId",
        handler: (c: Context) =>
          new OrderWorkArtifact(this.service.orderWorkArtifact).execute(c),
        middlewares: [signedInSubject],
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/orders/:orderId/work/artifacts/:artifactId/knowledge",
        handler: (c: Context) =>
          new OrderWorkArtifactKnowledgeCreate(
            this.service.orderWorkArtifactKnowledgeCreate,
          ).execute(c),
        middlewares: [signedInSubject],
      },
      {
        method: "DELETE",
        path: "/:id/ecommerce-module/orders/:orderId/work/artifacts/:artifactId/knowledge",
        handler: (c: Context) =>
          new OrderWorkArtifactKnowledgeDelete(
            this.service.orderWorkArtifactKnowledgeDelete,
          ).execute(c),
        middlewares: [signedInSubject],
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/orders/:orderId/support",
        handler: (c: Context) =>
          new OrderSupport(this.service.placedOrderSupport).execute(c),
        middlewares: [signedInSubject],
      },
      ...(["GET", "HEAD"] as const).map((method) => ({
        method,
        path: "/:id/file-storage-module/files/:fileId/content",
        handler: (c: Context) =>
          new ProtectedFile(this.service.protectedFile).execute(c),
        middlewares: [
          new RequestSignedInSubject().init({
            allowCurrentSubject: true,
            getSubjectId: (token) =>
              this.service.protectedContent.currentSubjectId(token),
            isAuthenticated: (id, current) =>
              this.service.protectedContent.isAuthenticated(id, current),
          }),
        ],
      })),
      ...(["GET", "HEAD"] as const).map((method) => ({
        method,
        path: "/:id/customer-work/threads/:threadId/messages/:messageId/attachments/:attachmentId",
        handler: (c: Context) => new CustomerWork(this.service).attachment(c),
        middlewares: [
          new RequestSubjectIdOwner().init({
            requireJwt: true,
            activeSubjectId: (token) =>
              this.service.protectedContent.currentSubjectId(token),
          }),
        ],
      })),
      {
        method: "GET",
        path: "/:id/customer-work/threads/:threadId",
        handler: (c: Context) => new CustomerWork(this.service).forThread(c),
        middlewares: [customerSession],
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:store/conversations",
        middlewares: [customerSession, storefrontStore],
        handler: (c: Context) =>
          new StorefrontConversations(
            this.service.storefrontConversations,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:store/conversations/dialog",
        middlewares: [customerSession, storefrontStore],
        handler: (c: Context) =>
          new StorefrontDialog(this.service.storefrontDialog).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:store/conversations/consultations",
        middlewares: [customerSession, storefrontStore],
        handler: (c: Context) =>
          new StorefrontOpenConsultation(
            this.service.storefrontOpenConsultation,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:store/conversations/products/:productId/orders",
        middlewares: [customerSession, storefrontStore, storefrontProduct],
        handler: (c: Context) =>
          new StorefrontOrderProduct(
            this.service.storefrontOrderProduct,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:store/conversations/messages/:messageId/products/:productId/orders",
        middlewares: [
          customerSession,
          storefrontStore,
          storefrontRecommendation,
        ],
        handler: (c: Context) =>
          new StorefrontOrderRecommendation(
            this.service.storefrontOrderRecommendation,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:store/conversations/messages/:messageId/products/:productId/order-replies",
        middlewares: [
          customerSession,
          storefrontStore,
          storefrontRecommendation,
        ],
        handler: (c: Context) =>
          new StorefrontDialogOrder(this.service.storefrontDialogOrder).execute(
            c,
          ),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:store/conversations/:taskId/selection",
        middlewares: [customerSession, storefrontStore, storefrontTask],
        handler: (c: Context) =>
          new StorefrontResume(this.service.storefrontResume).execute(c),
      },
      {
        method: "DELETE",
        path: "/:id/ecommerce-module/stores/:store/conversations/selection",
        middlewares: [customerSession, storefrontStore],
        handler: (c: Context) =>
          new StorefrontExit(this.service.storefrontExit).execute(c),
      },
      {
        method: "GET",
        path: "/:id/stores/:storeId/customer-work/products/:productId/offers/:offerId/availability",
        middlewares: [customerSession, customerOffer],
        handler: (c: Context) =>
          new BuyerCustomerWorkAvailability(this.service).execute(c),
      },
      {
        method: "GET",
        path: "/:id/stores/:storeId/customer-work/orders/:orderId/discussion",
        middlewares: [customerSession, customerOrder],
        handler: (c: Context) =>
          new BuyerCustomerWorkForOrder(this.service).execute(c),
      },
      {
        method: "GET",
        path: "/:id/stores/:storeId/customer-work/tasks/:taskId",
        middlewares: [customerSession, customerTask],
        handler: (c: Context) => new BuyerCustomerWork(this.service).execute(c),
      },
      {
        method: "POST",
        path: "/:id/stores/:storeId/customer-work/products/:productId/offers/:offerId/questions",
        middlewares: [customerSession, customerOffer],
        handler: (c: Context) =>
          new BuyerAskCustomerWork(this.service).execute(c),
      },
      {
        method: "POST",
        path: "/:id/stores/:storeId/customer-work/products/:productId/offers/:offerId/cart",
        middlewares: [customerSession, customerOffer],
        handler: (c: Context) =>
          new BuyerAddCustomerWork(this.service).execute(c),
      },
      {
        method: "POST",
        path: "/:id/stores/:storeId/customer-work/orders/:orderId/products/:productId/offers/:offerId/discussion",
        middlewares: [customerSession, customerOrder, customerOffer],
        handler: (c: Context) =>
          new BuyerOpenCustomerCartDiscussion(this.service).execute(c),
      },
      {
        method: "POST",
        path: "/:id/stores/:storeId/customer-work/orders/:orderId/tasks/:taskId/discussion",
        middlewares: [customerSession, customerOrder, customerTask],
        handler: (c: Context) =>
          new BuyerEnterCustomerOrderDiscussion(this.service).execute(c),
      },
      {
        method: "POST",
        path: "/:id/stores/:storeId/customer-work/tasks/:taskId/checkout",
        middlewares: [customerSession, customerTask],
        handler: (c: Context) =>
          new BuyerBeginCustomerCheckout(this.service).execute(c),
      },
      {
        method: "POST",
        path: "/:id/stores/:storeId/customer-work/tasks/:taskId/messages/:messageId/checkout",
        middlewares: [customerSession, customerTask],
        handler: (c: Context) =>
          new BuyerAnswerCustomerCheckout(this.service).execute(c),
      },
      {
        method: "POST",
        path: "/:id/stores/:storeId/customer-work/tasks/:taskId/proposals/:proposalId/confirmation",
        middlewares: [customerSession, customerTask],
        handler: (c: Context) =>
          new BuyerConfirmCustomerCart(this.service).execute(c),
      },
      {
        method: "POST",
        path: "/:id/stores/:storeId/customer-work/tasks/:taskId/messages",
        middlewares: [customerSession, customerTask],
        handler: (c: Context) =>
          new BuyerSendCustomerWorkMessage(this.service).execute(c),
      },
      {
        method: "POST",
        path: "/:id/stores/:storeId/customer-work/tasks/:taskId/handoff",
        middlewares: [customerSession, customerTask],
        handler: (c: Context) =>
          new BuyerRequestCustomerHandoff(this.service).execute(c),
      },
      {
        method: "POST",
        path: "/:id/stores/:storeId/customer-work/tasks/:taskId/budget-approvals",
        middlewares: [customerSession, customerTask],
        handler: (c: Context) =>
          new BuyerApproveCustomerBudget(this.service).execute(c),
      },
      {
        method: "POST",
        path: "/:id/stores/:storeId/customer-work/tasks/:taskId/notes",
        middlewares: [customerSession, customerTask],
        handler: (c: Context) =>
          new BuyerRememberCustomerWork(this.service).execute(c),
      },
      {
        method: "DELETE",
        path: "/:id/stores/:storeId/customer-work/tasks/:taskId/notes/:sourceId",
        middlewares: [customerSession, customerTask],
        handler: (c: Context) =>
          new BuyerForgetCustomerWork(this.service).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/stores/:storeId/customer-work/tasks/:taskId/notes/:sourceId",
        middlewares: [customerSession, customerTask],
        handler: (c: Context) =>
          new BuyerUpdateCustomerWorkNote(this.service).execute(c),
      },
      {
        method: "GET",
        path: "/:id/billing-module/transactions",
        middlewares: [signedInSubject],
        handler: (c: Context) =>
          new TransactionFind(
            this.service.billingModuleTransactionFind,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/billing-module/transactions",
        middlewares: [signedInSubject],
        handler: (c: Context) =>
          new TransactionCreate(
            this.service.billingModuleTransactionCreate,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/billing-module/transactions/plans/:planId/copies",
        middlewares: [signedInSubject, plan],
        handler: (c: Context) =>
          new TransactionFindByIdPlanCopy(
            this.service.billingModuleTransactionFindByIdPlanCopy,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/billing-module/transactions/plans/:planId/complete",
        middlewares: [signedInSubject, plan],
        handler: (c: Context) =>
          new TransactionFindByIdPlanComplete(
            this.service.billingModuleTransactionFindByIdPlanComplete,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/billing-module/transactions/plans/:planId/cancel",
        middlewares: [signedInSubject, plan],
        handler: (c: Context) =>
          new TransactionFindByIdPlanCancel(
            this.service.billingModuleTransactionFindByIdPlanCancel,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/billing-module/transactions/plans/:planId/fulfilments/:transactionId",
        middlewares: [signedInSubject, plan, source],
        handler: (c: Context) =>
          new TransactionFindByIdPlanFulfil(
            this.service.billingModuleTransactionFindByIdPlanFulfil,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/billing-module/transactions/facts/:factId/corrections",
        middlewares: [signedInSubject, recorded],
        handler: (c: Context) =>
          new TransactionFindByIdFactCorrect(
            this.service.billingModuleTransactionFindByIdFactCorrect,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/billing-module/transactions/facts/:factId/matches/:postedId",
        middlewares: [signedInSubject, recorded, posted],
        handler: (c: Context) =>
          new TransactionFindByIdFactMatch(
            this.service.billingModuleTransactionFindByIdFactMatch,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/billing-module/wallets",
        middlewares: [signedInSubject],
        handler: (c: Context) =>
          new Wallets(this.service.billingModuleWalletFind).execute(c),
      },
      {
        method: "POST",
        path: "/:id/billing-module/wallets",
        middlewares: [signedInSubject],
        handler: (c: Context) =>
          new CreateWallet(this.service.billingModuleWalletCreate).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets",
        middlewares: [signedInSubject, owner],
        handler: (c: Context) =>
          new StoreWallets(
            this.service.ecommerceModuleStoreIdBillingModuleWalletFind,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallet-assignments",
        middlewares: [signedInSubject, owner],
        handler: (c: Context) =>
          new StoreWalletAssignments(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletAssignmentFind,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallet-options",
        middlewares: [signedInSubject, owner],
        handler: (c: Context) =>
          new StoreWalletOptions(
            this.service.ecommerceModuleStoreIdBillingModuleWalletOptions,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/revenue-accounts",
        middlewares: [signedInSubject, owner],
        handler: (c: Context) =>
          new CreateStoreRevenueAccount(
            this.service
              .ecommerceModuleStoreIdBillingModuleRevenueAccountCreate,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallet-assignments",
        middlewares: [signedInSubject, owner],
        handler: (c: Context) =>
          new AssignStoreWallet(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletAssignmentCreate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallet-assignments/:assignmentId/end",
        middlewares: [signedInSubject, owner],
        handler: (c: Context) =>
          new EndStoreWalletAssignment(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletAssignmentIdEnd,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/offers/:offerId/prices",
        middlewares: [signedInSubject, owner],
        handler: (c: Context) =>
          new PublishOfferPrice(
            this.service.ecommerceModuleStoreIdOfferIdPriceCreate,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/offers/:offerId/price-history",
        middlewares: [signedInSubject],
        handler: (c: Context) =>
          new OfferPriceHistory(
            this.service.ecommerceModuleStoreIdOfferIdPriceHistory,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/billing-module/wallets/:walletId",
        middlewares: [signedInSubject, personal],
        handler: (c: Context) =>
          new Wallet(this.service.billingModuleWalletFindById).execute(c),
      },
      {
        method: "GET",
        path: "/:id/billing-module/wallets/:walletId/history",
        middlewares: [signedInSubject, personal],
        handler: (c: Context) =>
          new WalletHistory(this.service.billingModuleWalletIdHistory).execute(
            c,
          ),
      },
      {
        method: "GET",
        path: "/:id/billing-module/wallets/:walletId/transfer-recipients/:recipientWalletId",
        middlewares: [signedInSubject, personal],
        handler: (c: Context) =>
          new WalletTransferRecipientFindById(
            this.service.billingModuleWalletIdTransferRecipientFindById,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/billing-module/wallets/:walletId/currency-policy",
        middlewares: [signedInSubject, personal],
        handler: (c: Context) =>
          new UpdateWalletCurrencyPolicy(
            this.service.billingModuleWalletIdCurrencyPolicyUpdate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/billing-module/wallets/:walletId/title",
        middlewares: [signedInSubject, personal],
        handler: (c: Context) =>
          new UpdateWalletTitle(
            this.service.billingModuleWalletIdTitleUpdate,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/billing-module/wallets/:walletId/servicing",
        middlewares: [signedInSubject, personal],
        handler: (c: Context) =>
          new StartWalletServicing(
            this.service.billingModuleWalletIdServicingStart,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/billing-module/wallets/:walletId/servicing/:assignmentId/end",
        middlewares: [signedInSubject, personal],
        handler: (c: Context) =>
          new EndWalletServicing(
            this.service.billingModuleWalletIdServicingIdEnd,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/billing-module/wallets/:walletId/transfers/quote",
        middlewares: [signedInSubject, personal],
        handler: (c: Context) =>
          new QuoteWalletTransfer(
            this.service.billingModuleWalletIdTransferQuote,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/billing-module/wallets/:walletId/transfers/confirm",
        middlewares: [signedInSubject, personal],
        handler: (c: Context) =>
          new ConfirmWalletTransfer(
            this.service.billingModuleWalletIdTransferConfirm,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/billing-module/wallets/:walletId/exchanges/quote",
        middlewares: [signedInSubject, personal],
        handler: (c: Context) =>
          new QuoteWalletExchange(
            this.service.billingModuleWalletIdExchangeQuote,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/billing-module/wallets/:walletId/exchanges/confirm",
        middlewares: [signedInSubject, personal],
        handler: (c: Context) =>
          new ConfirmWalletExchange(
            this.service.billingModuleWalletIdExchangeConfirm,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/billing-module/wallets/:walletId/orders/:orderId/payments/prepare",
        middlewares: [signedInSubject, personal, buyer],
        handler: (c: Context) =>
          new PrepareWalletPayment(
            this.service.billingModuleWalletIdOrderIdPaymentPrepare,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/billing-module/wallets/:walletId/orders/:orderId/payments/confirm",
        middlewares: [signedInSubject, personal, buyer],
        handler: (c: Context) =>
          new ConfirmWalletPayment(
            this.service.billingModuleWalletIdOrderIdPaymentConfirm,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new StoreWallet(
            this.service.ecommerceModuleStoreIdBillingModuleWalletFindById,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/transfer-offers",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new StoreWalletTransferOffers(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletFindByIdTransferOfferFind,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/history",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new StoreWalletHistory(
            this.service.ecommerceModuleStoreIdBillingModuleWalletIdHistory,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/transfer-recipients/:recipientWalletId",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new StoreWalletTransferRecipientFindById(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletIdTransferRecipientFindById,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/currency-policy",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new UpdateStoreWalletCurrencyPolicy(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletIdCurrencyPolicyUpdate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/title",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new UpdateStoreWalletTitle(
            this.service.ecommerceModuleStoreIdBillingModuleWalletIdTitleUpdate,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/servicing",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new StartStoreWalletServicing(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletIdServicingStart,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/servicing/:assignmentId/end",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new EndStoreWalletServicing(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletIdServicingIdEnd,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/transfers/quote",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new QuoteStoreWalletTransfer(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletIdTransferQuote,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/transfers/confirm",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new ConfirmStoreWalletTransfer(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletIdTransferConfirm,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/orders/:orderId/payments/prepare",
        middlewares: [signedInSubject, settlement, buyer],
        handler: (c: Context) =>
          new PrepareStoreWalletPayment(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletIdOrderIdPaymentPrepare,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/orders/:orderId/payments/confirm",
        middlewares: [signedInSubject, settlement, buyer],
        handler: (c: Context) =>
          new ConfirmStoreWalletPayment(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletIdOrderIdPaymentConfirm,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/orders/:orderId/wallet-options",
        middlewares: [signedInSubject, buyer],
        handler: (c: Context) =>
          new CheckoutWalletOptions(
            this.service.ecommerceModuleOrderIdWalletOption,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/orders/:orderId/subscription-renewal/cancel",
        middlewares: [signedInSubject, buyer],
        handler: (c: Context) =>
          new CancelSubscriptionRenewal(
            this.service.ecommerceModuleOrderIdSubscriptionRenewalCancel,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/orders/:orderId/payments",
        middlewares: [signedInSubject, buyer],
        handler: (c: Context) =>
          new OrderPayments(
            this.service.ecommerceModuleOrderIdPaymentFind,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/orders/:orderId/payments",
        middlewares: [signedInSubject, owner, seller],
        handler: (c: Context) =>
          new StoreOrderPayments(
            this.service.ecommerceModuleStoreIdOrderIdPaymentFind,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/orders/:orderId/payout-allocations",
        middlewares: [signedInSubject, owner, seller],
        handler: (c: Context) =>
          new AllocateOrderPayout(
            this.service.ecommerceModuleStoreIdOrderIdPayoutAllocationCreate,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/orders/:orderId/work-expenses",
        middlewares: [signedInSubject, owner, seller],
        handler: (c: Context) =>
          new RecordOrderWorkExpense(
            this.service.ecommerceModuleStoreIdOrderIdWorkExpenseCreate,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores",
        middlewares: [signedInSubject],
        handler: (c: Context) =>
          new EcommerceModuleStoreFind(
            this.service.ecommerceModuleStoreFind,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId",
        middlewares: [signedInSubject],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindById(
            this.service.ecommerceModuleStoreFindById,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/task-options",
        middlewares: [signedInSubject, storeManager],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleTaskOptions(
            this.service.ecommerceModuleStoreFindByIdCrmModuleTaskOptions,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/product-count",
        middlewares: [signedInSubject, storeManager],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdProductCount(
            this.service.ecommerceModuleStoreFindByIdProductCount,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/order-count",
        middlewares: [signedInSubject, storeManager],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdOrderCount(
            this.service.ecommerceModuleStoreFindByIdOrderCount,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/task-count",
        middlewares: [signedInSubject, storeManager],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleTaskCount(
            this.service.ecommerceModuleStoreFindByIdCrmModuleTaskCount,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/products",
        middlewares: [signedInSubject, catalogReader],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdProductFind(
            this.service.ecommerceModuleStoreFindByIdProductFind,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/products/:productId",
        middlewares: [signedInSubject, catalogReader],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdProductFindById(
            this.service.ecommerceModuleStoreFindByIdProductFindById,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/products",
        middlewares: [signedInSubject, catalogStoreOwner],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdProductCreate(
            this.service.ecommerceModuleStoreFindByIdProductCreate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/products/:productId",
        middlewares: [signedInSubject, catalogStoreOwner],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdProductFindByIdUpdate(
            this.service.ecommerceModuleStoreFindByIdProductFindByIdUpdate,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/products/:productId/images",
        middlewares: [signedInSubject, catalogStoreOwner],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdProductFindByIdImageCreate(
            this.service.ecommerceModuleStoreFindByIdProductFindByIdImageCreate,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/products/:productId/offers",
        middlewares: [signedInSubject, catalogStoreOwner, catalogOfferProduct],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdProductFindByIdOfferCreate(
            this.service.ecommerceModuleStoreFindByIdProductFindByIdOfferCreate,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/currencies",
        middlewares: [signedInSubject, catalogStoreOwner],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCurrencyFind(
            this.service.ecommerceModuleStoreFindByIdCurrencyFind,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/directories/:kind",
        middlewares: [signedInSubject, catalogReader],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdDirectoryFind(
            this.service.ecommerceModuleStoreFindByIdDirectoryFind,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/directories/:kind/:recordId",
        middlewares: [signedInSubject, catalogReader],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdDirectoryFindById(
            this.service.ecommerceModuleStoreFindByIdDirectoryFindById,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/directories/:kind",
        middlewares: [signedInSubject, catalogStoreOwner],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdDirectoryCreate(
            this.service.ecommerceModuleStoreFindByIdDirectoryCreate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/directories/:kind/:recordId",
        middlewares: [signedInSubject, catalogStoreOwner],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdDirectoryFindByIdUpdate(
            this.service.ecommerceModuleStoreFindByIdDirectoryFindByIdUpdate,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/orders",
        middlewares: [signedInSubject, storeManager],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdOrderFind(
            this.service.ecommerceModuleStoreFindByIdOrderFind,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/orders/:orderId",
        middlewares: [signedInSubject, storeManager, storeOrder],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdOrderFindById(
            this.service.ecommerceModuleStoreFindByIdOrderFindById,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/customers",
        middlewares: [signedInSubject, storeManager],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCustomerFind(
            this.service.ecommerceModuleStoreFindByIdCustomerFind,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/customers/:customerId",
        middlewares: [signedInSubject, storeManager],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCustomerFindById(
            this.service.ecommerceModuleStoreFindByIdCustomerFindById,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/employees",
        middlewares: [signedInSubject, storeManager],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdEmployeeFind(
            this.service.ecommerceModuleStoreFindByIdEmployeeFind,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/employees/:subjectId",
        middlewares: [signedInSubject, storeStaff],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdEmployeeFindById(
            this.service.ecommerceModuleStoreFindByIdEmployeeFindById,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/funnels",
        middlewares: [signedInSubject, storeManager],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleFunnelFind(
            this.service.ecommerceModuleStoreFindByIdCrmModuleFunnelFind,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/funnels/by-slug",
        middlewares: [signedInSubject, storeManager],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug(
            this.service.ecommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/tasks",
        middlewares: [signedInSubject, storeStaff],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleTaskFind(
            this.service.ecommerceModuleStoreFindByIdCrmModuleTaskFind,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/tasks/:taskId",
        middlewares: [signedInSubject, storeStaff, storeTask],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleTaskFindById(
            this.service.ecommerceModuleStoreFindByIdCrmModuleTaskFindById,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/task-offers",
        middlewares: [signedInSubject, storeStaff],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleTaskOfferFind(
            this.service.ecommerceModuleStoreFindByIdCrmModuleTaskOfferFind,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/tasks/:taskId/social-module/chats/:chatId/threads/:threadId",
        middlewares: [signedInSubject, storeStaff, storeTask],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById(
            this.service
              .ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/tasks/:taskId/social-module/chats/:chatId/threads/:threadId/messages",
        middlewares: [signedInSubject, storeStaff, storeTask],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate(
            this.service
              .ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/tasks/:taskId/social-module/chats/:chatId/threads/:threadId/messages/:messageId/attachments/:attachmentId",
        middlewares: [signedInSubject, storeStaff, storeTask],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindById(
            this.service
              .ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindById,
          ).execute(c),
      },
      {
        method: "HEAD",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/tasks/:taskId/social-module/chats/:chatId/threads/:threadId/messages/:messageId/attachments/:attachmentId",
        middlewares: [signedInSubject, storeStaff, storeTask],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindById(
            this.service
              .ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindById,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/tasks/:taskId/social-module/chats/:chatId/threads/:threadId/artifacts/:artifactId",
        middlewares: [signedInSubject, storeStaff, storeTask],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById(
            this.service
              .ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById,
          ).execute(c),
      },
      {
        method: "HEAD",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/tasks/:taskId/social-module/chats/:chatId/threads/:threadId/artifacts/:artifactId",
        middlewares: [signedInSubject, storeStaff, storeTask],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById(
            this.service
              .ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/employees",
        middlewares: [signedInSubject, storeOwner],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdEmployeeCreate(
            this.service.ecommerceModuleStoreFindByIdEmployeeCreate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/employees/:subjectId/work-wallet",
        middlewares: [signedInSubject, storeOwner, storeEmployee],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate(
            this.service
              .ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/employees/:subjectId/social-module/chat",
        middlewares: [signedInSubject, storeOwner, storeEmployee],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen(
            this.service
              .ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/employees/:subjectId/social-module/threads",
        middlewares: [signedInSubject, storeOwner, storeEmployee],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate(
            this.service
              .ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/tasks/:taskId/social-module/chat",
        middlewares: [signedInSubject, storeStaff, storeTask],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoin(
            this.service
              .ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoin,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/orders/:orderId/work",
        middlewares: [signedInSubject, storeStaff, storeOrder],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdOrderFindByIdWorkOpen(
            this.service.ecommerceModuleStoreFindByIdOrderFindByIdWorkOpen,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/offers/:offerId/questions",
        middlewares: [signedInSubject, storeStaff, storeOffer],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdOfferFindByIdQuestionCreate(
            this.service
              .ecommerceModuleStoreFindByIdOfferFindByIdQuestionCreate,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/offers/:offerId/cart",
        middlewares: [signedInSubject, storeStaff, storeOffer],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdOfferFindByIdCartAdd(
            this.service.ecommerceModuleStoreFindByIdOfferFindByIdCartAdd,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/orders/:orderId/crm-module/tasks/:taskId/fulfillment",
        middlewares: [signedInSubject, storeStaff, storeOrder, storeTask],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreate(
            this.service
              .ecommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreate,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/funnels",
        middlewares: [signedInSubject, storeOwner],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleFunnelCreate(
            this.service.ecommerceModuleStoreFindByIdCrmModuleFunnelCreate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/funnels/:funnelId/settings",
        middlewares: [signedInSubject, storeOwner, storeFunnel],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdate(
            this.service
              .ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdate,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/funnels/:funnelId/stages",
        middlewares: [signedInSubject, storeOwner, storeFunnel],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate(
            this.service
              .ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/funnels/:funnelId/stages/:stageId",
        middlewares: [signedInSubject, storeOwner, storeStage],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate(
            this.service
              .ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/funnels/:funnelId/stages/:stageId/position",
        middlewares: [signedInSubject, storeOwner, storeStage],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdate(
            this.service
              .ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdate,
          ).execute(c),
      },
      {
        method: "DELETE",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/funnels/:funnelId/stages/:stageId",
        middlewares: [signedInSubject, storeOwner, storeStage],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete(
            this.service
              .ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/tasks/:taskId/transitions",
        middlewares: [signedInSubject, storeManager, storeTask],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate(
            this.service
              .ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/crm-module/tasks/:taskId/assignee",
        middlewares: [signedInSubject, storeManager, storeTask],
        handler: (c: Context) =>
          new EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate(
            this.service
              .ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/stores/:storeId/agents/:agentSubjectId/provider-connections",
        middlewares: [signedInSubject, providerStoreOwner, providerStoreAgent],
        handler: (c: Context) =>
          new ProviderStoreAgent(this.service.providerStoreAgent).execute(c),
      },
      {
        method: "POST",
        path: "/:id/stores/:storeId/agents/:agentSubjectId/provider-connections",
        middlewares: [signedInSubject, providerStoreOwner, providerStoreAgent],
        handler: (c: Context) =>
          new ProviderConnectStore(this.service.providerConnectStore).execute(
            c,
          ),
      },
      {
        method: "PATCH",
        path: "/:id/stores/:storeId/agents/:agentSubjectId/provider-connections/:connectionId",
        middlewares: [
          signedInSubject,
          providerStoreOwner,
          providerStoreAgent,
          providerAgentConnection,
        ],
        handler: (c: Context) =>
          new ProviderRotateStore(this.service.providerRotateStore).execute(c),
      },
      {
        method: "DELETE",
        path: "/:id/stores/:storeId/agents/:agentSubjectId/provider-connections/:connectionId",
        middlewares: [
          signedInSubject,
          providerStoreOwner,
          providerStoreAgent,
          providerAgentConnection,
        ],
        handler: (c: Context) =>
          new ProviderRevokeStore(this.service.providerRevokeStore).execute(c),
      },
      {
        method: "GET",
        path: "/:id/agents/:agentSubjectId/provider-connections",
        middlewares: [signedInSubject, authenticatedAdmin, providerAdminAgent],
        handler: (c: Context) =>
          new ProviderAdminAgent(this.service.providerAdminAgent).execute(c),
      },
      {
        method: "POST",
        path: "/:id/agents/:agentSubjectId/provider-connections",
        middlewares: [signedInSubject, authenticatedAdmin, providerAdminAgent],
        handler: (c: Context) =>
          new ProviderConnectAdmin(this.service.providerConnectAdmin).execute(
            c,
          ),
      },
      {
        method: "PATCH",
        path: "/:id/agents/:agentSubjectId/provider-connections/:connectionId",
        middlewares: [
          signedInSubject,
          authenticatedAdmin,
          providerAdminAgent,
          providerAgentConnection,
        ],
        handler: (c: Context) =>
          new ProviderRotateAdmin(this.service.providerRotateAdmin).execute(c),
      },
      {
        method: "DELETE",
        path: "/:id/agents/:agentSubjectId/provider-connections/:connectionId",
        middlewares: [
          signedInSubject,
          authenticatedAdmin,
          providerAdminAgent,
          providerAgentConnection,
        ],
        handler: (c: Context) =>
          new ProviderRevokeAdmin(this.service.providerRevokeAdmin).execute(c),
      },
      {
        method: "GET",
        path: "/:id/stores/:storeId/provider-connections",
        middlewares: [signedInSubject, providerStoreOwner],
        handler: (c: Context) =>
          new ProviderList(this.service.providerList).execute(c),
      },
      {
        method: "GET",
        path: "/:id/stores/:storeId/provider-connections/associations",
        middlewares: [signedInSubject, providerStoreOwner],
        handler: (c: Context) =>
          new ProviderAssociations(this.service.providerAssociations).execute(
            c,
          ),
      },
      {
        method: "POST",
        path: "/:id/stores/:storeId/provider-connections/:connectionId/executions/:executionId/reconciliation",
        middlewares: [signedInSubject, providerStoreOwner, providerReservation],
        handler: (c: Context) =>
          new ProviderReconcile(this.service.providerReconcile).execute(c),
      },
      {
        method: "POST",
        path: "/:id/stores/:storeId/provider-connections/:connectionId/executions/:executionId/tasks/:taskId/advances",
        middlewares: [signedInSubject, providerStoreOwner, providerTask],
        handler: (c: Context) =>
          new ProviderFund(this.service.providerFund).execute(c),
      },
      {
        method: "POST",
        path: "/ecommerce-module/orders/payment-intents/:provider/webhook",
        handler: (c, next) =>
          new OrderPaymentWebhook(
            this.service.modules.ecommerce.order.paymentIntent,
            this.service.ecommerceModuleOrderStripePayment,
          ).execute(c, next),
      },
      {
        method: "POST",
        path: "/ecommerce-module/orders/payment-intents/:uuid/check",
        handler: (c, next) =>
          new OrderPaymentCheck(
            this.service.ecommerceModuleOrderPaymentCheck,
          ).execute(c, next),
        middlewares: [new RequestOperatorSecret().init()],
      },
      {
        method: "POST",
        path: "/ecommerce-module/orders/payment-intents/:uuid/providers/:provider",
        handler: (c, next) =>
          new OrderPaymentProvider(
            this.service.ecommerceModuleOrderPaymentDispatch,
          ).execute(c, next),
        middlewares: [new RequestOperatorSecret().init()],
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores",
        middlewares: [signedInSubject],
        handler: (c: Context) =>
          new CatalogStoreCreate(
            this.service.ecommerceModuleStoreCreate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId",
        middlewares: [signedInSubject, catalogStoreOwner],
        handler: (c: Context) =>
          new CatalogStoreUpdate(
            this.service.ecommerceModuleStoreFindByIdUpdate,
          ).execute(c),
      },
      {
        method: "DELETE",
        path: "/:id/ecommerce-module/stores/:storeId",
        middlewares: [signedInSubject, catalogStoreOwner],
        handler: (c: Context) =>
          new CatalogStoreDelete(
            this.service.ecommerceModuleStoreFindByIdDelete,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/products/:productId",
        middlewares: [signedInSubject, catalogProductOwner],
        handler: (c: Context) =>
          new CatalogProductUpdate(
            this.service.ecommerceModuleCatalogProductUpdate,
          ).execute(c),
      },
      {
        method: "DELETE",
        path: "/:id/ecommerce-module/products/:productId",
        middlewares: [signedInSubject, catalogProductOwner],
        handler: (c: Context) =>
          new CatalogProductDelete(
            this.service.ecommerceModuleCatalogProductDelete,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/offers",
        middlewares: [signedInSubject, catalogStoreOwner],
        handler: (c: Context) =>
          new CatalogOfferCreate(
            this.service.ecommerceModuleStoreFindByIdOfferCreate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/offers/:offerId",
        middlewares: [signedInSubject, catalogStoreOwner, catalogStoreOffer],
        handler: (c: Context) =>
          new CatalogOfferUpdate(
            this.service.ecommerceModuleStoreFindByIdOfferFindByIdUpdate,
          ).execute(c),
      },
      {
        method: "DELETE",
        path: "/:id/ecommerce-module/stores/:storeId/offers/:offerId",
        middlewares: [signedInSubject, catalogStoreOwner, catalogStoreOffer],
        handler: (c: Context) =>
          new CatalogOfferDelete(
            this.service.ecommerceModuleStoreFindByIdOfferFindByIdDelete,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/offers/:offerId/links",
        middlewares: [signedInSubject, catalogStoreOwner, catalogStoreOffer],
        handler: (c: Context) =>
          new CatalogOfferLinkCreate(
            this.service.ecommerceModuleStoreFindByIdOfferFindByIdLinkCreate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/offers/:offerId/links/:linkId",
        middlewares: [
          signedInSubject,
          catalogStoreOwner,
          catalogStoreOffer,
          catalogOfferLinkScope,
        ],
        handler: (c: Context) =>
          new CatalogOfferLinkUpdate(
            this.service
              .ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdate,
          ).execute(c),
      },
      {
        method: "DELETE",
        path: "/:id/ecommerce-module/stores/:storeId/offers/:offerId/links/:linkId",
        middlewares: [
          signedInSubject,
          catalogStoreOwner,
          catalogStoreOffer,
          catalogOfferLinkScope,
        ],
        handler: (c: Context) =>
          new CatalogOfferLinkDelete(
            this.service
              .ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDelete,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/attributes/:attributeId",
        middlewares: [
          signedInSubject,
          catalogStoreOwner,
          catalogStoreAttribute,
        ],
        handler: (c: Context) =>
          new CatalogAttributeUpdate(
            this.service.ecommerceModuleStoreFindByIdAttributeFindByIdUpdate,
          ).execute(c),
      },
      {
        method: "DELETE",
        path: "/:id/ecommerce-module/stores/:storeId/attributes/:attributeId",
        middlewares: [
          signedInSubject,
          catalogStoreOwner,
          catalogStoreAttribute,
        ],
        handler: (c: Context) =>
          new CatalogAttributeDelete(
            this.service.ecommerceModuleStoreFindByIdAttributeFindByIdDelete,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/attribute-links",
        middlewares: [signedInSubject, catalogStoreOwner],
        handler: (c: Context) =>
          new CatalogStoreAttributeCreate(
            this.service.ecommerceModuleStoreFindByIdAttributeLinkCreate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/attribute-links/:linkId",
        middlewares: [
          signedInSubject,
          catalogStoreOwner,
          catalogStoreAttributeScope,
        ],
        handler: (c: Context) =>
          new CatalogStoreAttributeUpdate(
            this.service
              .ecommerceModuleStoreFindByIdAttributeLinkFindByIdUpdate,
          ).execute(c),
      },
      {
        method: "DELETE",
        path: "/:id/ecommerce-module/stores/:storeId/attribute-links/:linkId",
        middlewares: [
          signedInSubject,
          catalogStoreOwner,
          catalogStoreAttributeScope,
        ],
        handler: (c: Context) =>
          new CatalogStoreAttributeDelete(
            this.service
              .ecommerceModuleStoreFindByIdAttributeLinkFindByIdDelete,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/products/:productId/attribute-links",
        middlewares: [signedInSubject, catalogStoreOwner, catalogStoreProduct],
        handler: (c: Context) =>
          new CatalogProductAttributeCreate(
            this.service
              .ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/products/:productId/attribute-links/:linkId",
        middlewares: [
          signedInSubject,
          catalogStoreOwner,
          catalogStoreProduct,
          catalogProductAttributeScope,
        ],
        handler: (c: Context) =>
          new CatalogProductAttributeUpdate(
            this.service
              .ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdate,
          ).execute(c),
      },
      {
        method: "DELETE",
        path: "/:id/ecommerce-module/stores/:storeId/products/:productId/attribute-links/:linkId",
        middlewares: [
          signedInSubject,
          catalogStoreOwner,
          catalogStoreProduct,
          catalogProductAttributeScope,
        ],
        handler: (c: Context) =>
          new CatalogProductAttributeDelete(
            this.service
              .ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDelete,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/offers/:offerId/attribute-links",
        middlewares: [signedInSubject, catalogStoreOwner, catalogStoreOffer],
        handler: (c: Context) =>
          new CatalogOfferAttributeCreate(
            this.service
              .ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/offers/:offerId/attribute-links/:linkId",
        middlewares: [
          signedInSubject,
          catalogStoreOwner,
          catalogStoreOffer,
          catalogOfferAttributeScope,
        ],
        handler: (c: Context) =>
          new CatalogOfferAttributeUpdate(
            this.service
              .ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdate,
          ).execute(c),
      },
      {
        method: "DELETE",
        path: "/:id/ecommerce-module/stores/:storeId/offers/:offerId/attribute-links/:linkId",
        middlewares: [
          signedInSubject,
          catalogStoreOwner,
          catalogStoreOffer,
          catalogOfferAttributeScope,
        ],
        handler: (c: Context) =>
          new CatalogOfferAttributeDelete(
            this.service
              .ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDelete,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/attributes/:attributeId/keys",
        middlewares: [
          signedInSubject,
          catalogStoreOwner,
          catalogStoreAttribute,
        ],
        handler: (c: Context) =>
          new CatalogAttributeKeyLinkCreate(
            this.service.ecommerceModuleStoreFindByIdAttributeFindByIdKeyCreate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/attributes/:attributeId/keys/:linkId",
        middlewares: [
          signedInSubject,
          catalogStoreOwner,
          catalogStoreAttribute,
          catalogAttributeKeyLinkScope,
        ],
        handler: (c: Context) =>
          new CatalogAttributeKeyLinkUpdate(
            this.service
              .ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdate,
          ).execute(c),
      },
      {
        method: "DELETE",
        path: "/:id/ecommerce-module/stores/:storeId/attributes/:attributeId/keys/:linkId",
        middlewares: [
          signedInSubject,
          catalogStoreOwner,
          catalogStoreAttribute,
          catalogAttributeKeyLinkScope,
        ],
        handler: (c: Context) =>
          new CatalogAttributeKeyLinkDelete(
            this.service
              .ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDelete,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/attributes/:attributeId/currencies",
        middlewares: [
          signedInSubject,
          catalogStoreOwner,
          catalogStoreAttribute,
        ],
        handler: (c: Context) =>
          new CatalogAttributeCurrencyCreate(
            this.service
              .ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreate,
          ).execute(c),
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/attributes/:attributeId/currencies/:linkId",
        middlewares: [
          signedInSubject,
          catalogStoreOwner,
          catalogStoreAttribute,
          catalogAttributeCurrencyScope,
        ],
        handler: (c: Context) =>
          new CatalogAttributeCurrencyUpdate(
            this.service
              .ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdate,
          ).execute(c),
      },
      {
        method: "DELETE",
        path: "/:id/ecommerce-module/stores/:storeId/attributes/:attributeId/currencies/:linkId",
        middlewares: [
          signedInSubject,
          catalogStoreOwner,
          catalogStoreAttribute,
          catalogAttributeCurrencyScope,
        ],
        handler: (c: Context) =>
          new CatalogAttributeCurrencyDelete(
            this.service
              .ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDelete,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/catalogue-context",
        handler: (c: Context) =>
          new CatalogContext(
            this.service.ecommerceModuleCatalogContext,
          ).execute(c),
        middlewares: [signedInSubject],
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/attributes",
        middlewares: [signedInSubject, catalogStoreOwner],
        handler: (c: Context) =>
          new CatalogStoreAttributeSet(
            this.service.ecommerceModuleStoreFindByIdAttributeSet,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/products/:productId/attributes",
        middlewares: [signedInSubject, catalogProductOwner],
        handler: (c: Context) =>
          new CatalogProductAttributeSet(
            this.service.ecommerceModuleProductFindByIdAttributeSet,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/offers/:offerId/attributes",
        middlewares: [signedInSubject, catalogStoreOwner, catalogStoreOffer],
        handler: (c: Context) =>
          new CatalogOfferAttributeSet(
            this.service.ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet,
          ).execute(c),
      },
      {
        method: "GET",
        path: "/:id/blog-module/articles/workspace",
        handler: (c) =>
          new BlogModuleArticleWorkspace(
            authorArticleService.workspace,
          ).execute(c),
        middlewares: [signedInSubject],
      },
      {
        method: "POST",
        path: authorArticles,
        handler: (c) =>
          new BlogModuleArticleCreateForAuthor(
            authorArticleService.create,
          ).execute(c),
        middlewares: [signedInSubject, articleProfile, articleBodyLimit],
      },
      {
        method: "PATCH",
        path: authorArticles + "/:articleId",
        handler: (c) =>
          new BlogModuleArticleUpdate(authorArticleService.update).execute(c),
        middlewares: [...articleAccess, articleBodyLimit],
      },
      {
        method: "DELETE",
        path: authorArticles + "/:articleId",
        handler: (c) =>
          new BlogModuleArticleDelete(authorArticleService.delete).execute(c),
        middlewares: articleAccess,
      },
      {
        method: "PATCH",
        path: authorArticles + "/:articleId/cover",
        handler: (c) =>
          new BlogModuleArticleUpdateCover(
            authorArticleService.updateCover,
          ).execute(c),
        middlewares: [...articleAccess, articleBodyLimit],
      },
      {
        method: "PATCH",
        path: authorArticles + "/:articleId/access-products",
        handler: (c) =>
          new BlogModuleArticleUpdateAccessProducts(
            authorArticleService.updateProducts,
          ).execute(c),
        middlewares: articleAccess,
      },
      {
        method: "GET",
        path: authorArticles + "/:articleId/widgets",
        handler: (c) =>
          new BlogModuleArticleFindWidgets(
            authorArticleService.findWidgets,
          ).execute(c),
        middlewares: articleAccess,
      },
      {
        method: "GET",
        path: authorArticles + "/:articleId/widgets/:placementId",
        handler: (c) =>
          new BlogModuleArticleFindWidget(
            authorArticleService.findWidget,
          ).execute(c),
        middlewares: [...articleAccess, articleWidgetPlacement],
      },
      {
        method: "PATCH",
        path: authorArticles + "/:articleId/widget-order",
        handler: (c) =>
          new BlogModuleArticleReorderWidgets(
            authorArticleService.reorderWidgets,
          ).execute(c),
        middlewares: articleAccess,
      },
      {
        method: "PATCH",
        path: authorArticles + "/:articleId/widgets/:placementId/visibility",
        handler: (c) =>
          new BlogModuleArticleUpdateWidgetVisibility(
            authorArticleService.updateWidgetVisibility,
          ).execute(c),
        middlewares: [...articleAccess, articleWidgetPlacement],
      },
      {
        method: "DELETE",
        path: authorArticles + "/:articleId/widgets/:placementId",
        handler: (c) =>
          new BlogModuleArticleDeleteWidget(
            authorArticleService.deleteWidget,
          ).execute(c),
        middlewares: [...articleAccess, articleWidgetPlacement],
      },
      {
        method: "POST",
        path: authorArticles + "/:articleId/widgets",
        handler: (c) =>
          new BlogModuleArticleCreateWidget(
            authorArticleService.createWidget,
          ).execute(c),
        middlewares: articleAccess,
      },
      {
        method: "PATCH",
        path: authorArticles + "/:articleId/widgets/:placementId",
        handler: (c) =>
          new BlogModuleArticleUpdateWidget(
            authorArticleService.updateWidget,
          ).execute(c),
        middlewares: [...articleAccess, articleWidgetPlacement],
      },
      {
        method: "POST",
        path: authorArticles + "/:articleId/files",
        handler: (c) =>
          new BlogModuleArticleUploadFile(authorArticleService.file).execute(c),
        middlewares: [
          ...articleAccess,
          new RequestBodyFitsUploadLimit().init(),
        ],
      },
      {
        method: "GET",
        path: articleAccessProducts,
        handler: (c) =>
          new ArticleAccessProducts(this.service.articleAccessProducts).list(c),
        middlewares: [signedInSubject],
      },
      {
        method: "POST",
        path: articleAccessProducts,
        handler: (c) =>
          new ArticleAccessProducts(this.service.articleAccessProducts).create(
            c,
          ),
        middlewares: [signedInSubject],
      },
      {
        method: "POST",
        path: "/permissions",
        handler: (c) => new CreatePublicReadPermission(this.service).execute(c),
        middlewares: [
          new RequestAuthenticatedAdmin().init({
            authenticationMe: (props) => this.service.authenticationMe(props),
            isAdmin: (id) =>
              this.service.isAuthorizedService.hasRootPermission(id),
          }),
        ],
      },
      {
        method: "GET",
        path: "/permission-defaults",
        handler: (c) => new PermissionDefaults(this.service).execute(c),
        middlewares: [authenticatedAdmin],
      },
      {
        method: "GET",
        path: "/diagnostics/events",
        handler: (c) => new Diagnostics(this.service.diagnostics).events(c),
        middlewares: [privatePermission],
      },
      {
        method: "GET",
        path: "/diagnostics/events/:eventId",
        handler: (c) => new Diagnostics(this.service.diagnostics).detail(c),
        middlewares: [privatePermission],
      },
      {
        method: "GET",
        path: "/diagnostics/summary",
        handler: (c) => new Diagnostics(this.service.diagnostics).summary(c),
        middlewares: [privatePermission],
      },
      {
        method: "POST",
        path: "/host-cache/revalidate",
        handler: (c) => new RevalidateHostCache(this.service).execute(c),
        middlewares: [authenticatedAdmin],
      },
      {
        method: "GET",
        path: "/blog-module/articles/:articleId/private-files",
        handler: (c) =>
          new BlogModuleArticleFindByIdPrivateFileFind(
            this.service.blogModuleArticleFindByIdPrivateFileFind,
          ).execute(c),
        middlewares: [authenticatedAdmin],
      },
      {
        method: "POST",
        path: "/blog-module/articles/:articleId/private-files",
        handler: (c) =>
          new BlogModuleArticleFindByIdPrivateFileCreate(
            this.service.blogModuleArticleFindByIdPrivateFileCreate,
          ).execute(c),
        middlewares: [
          authenticatedAdmin,
          new RequestBodyFitsUploadLimit().init(),
        ],
      },
      {
        method: "POST",
        path: "/blog-module/articles/:articleId/private-files/:fileId/roles/:roleId",
        handler: (c) =>
          new BlogModuleArticleFindByIdPrivateFileFindByIdRoleCreate(
            this.service.blogModuleArticleFindByIdPrivateFileFindByIdRoleCreate,
          ).execute(c),
        middlewares: [authenticatedAdmin],
      },
      {
        method: "DELETE",
        path: "/blog-module/articles/:articleId/private-files/:fileId/roles/:roleId",
        handler: (c) =>
          new BlogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDelete(
            this.service
              .blogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDelete,
          ).execute(c),
        middlewares: [authenticatedAdmin],
      },
      {
        method: "POST",
        path: "/:id/blog-module/articles",
        handler: (c) => new BlogModuleArticleCreate(this.service).execute(c),
        middlewares: [new RequestSubjectIdOwner().init({ requireJwt: true })],
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/orders/:ecommerceModuleOrderId/subscription-period/freeze",
        handler: (c) => new FreezeSubscriptionPeriod(this.service).execute(c),
        middlewares: [new RequestOperatorSecret().init()],
      },
      {
        method: "POST",
        path: "/:id/identities/:identityId/email-change/code",
        handler: (c) =>
          new IdentityChangeEmail(this.service).execute(c, "request"),
        middlewares: [customerSession, identityOwner],
      },
      {
        method: "POST",
        path: "/:id/identities/:identityId/email-change/verify",
        handler: (c) =>
          new IdentityChangeEmail(this.service).execute(c, "verify"),
        middlewares: [customerSession, identityOwner],
      },
      {
        method: "GET",
        path: "/:id/billing-module/balance",
        handler: (c) => new SubjectBalance(this.service).execute(c),
        middlewares: [new RequestSubjectIdOwner().init()],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles",
        handler: (c, next) =>
          new SocialModuleProfileFind(this.service).execute(c),
        middlewares: [new RequestSubjectIdOwner().init()],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/avatar",
        handler: (c, next) =>
          new SubjectProfileAvatarUpdate(this.service).execute(c, next),
        middlewares: [personalProfileOwner],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/avatar",
        handler: (c) => new SubjectProfileAvatarFind(this.service).execute(c),
        middlewares: [personalProfileOwner],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/profiles/:socialModuleProfileId",
        handler: (c, next) => new SubjectProfileUpdate(this.service).execute(c),
        middlewares: [personalProfileOwner],
      },
      {
        method: "GET",
        path: "/authentication/is-authorized",
        handler: this.authenticationIsAuthorized,
      },
      {
        method: "GET",
        path: "/authentication/me",
        handler: this.authenticationMe,
      },
      {
        method: "POST",
        path: "/authentication/logout",
        handler: this.authenticationLogout,
      },
      {
        method: "GET",
        path: "/authentication/init",
        handler: this.authenticationInit,
        middlewares: [
          new RequestRateLimit().init({
            name: "init",
            attemptsPerAddress: RBAC_RATE_LIMIT_SESSION_ATTEMPTS_PER_ADDRESS,
          }),
        ],
      },
      {
        method: "POST",
        path: "/authentication/email-and-password/registration/code",
        handler: this.authenticationEmailAndPasswordRegistrationCode,
        middlewares: [
          new RequestRateLimit().init({
            name: "email-and-password-registration-code",
            attemptsPerAddress: RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ADDRESS,
            attemptsPerAccount: RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ACCOUNT,
            accountField: "login",
          }),
        ],
      },
      {
        method: "POST",
        path: "/authentication/email-and-password/registration",
        handler: this.authenticationEmailAndPasswordRegistraion,
        middlewares: [
          new RequestRateLimit().init({
            name: "email-and-password-registration",
            attemptsPerAddress: RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ADDRESS,
            attemptsPerAccount: RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ACCOUNT,
            accountField: "login",
          }),
        ],
      },
      {
        method: "POST",
        path: "/authentication/ethereum-virtual-machine/nonce",
        handler: (c: Context, next: any) =>
          new AuthenticationEthereumVirtualMachineNonce(this.service).execute(
            c,
            next,
          ),
        middlewares: [
          new RequestRateLimit().init({
            name: "ethereum-virtual-machine-nonce",
            attemptsPerAddress: RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ADDRESS,
          }),
        ],
      },
      {
        method: "POST",
        path: "/authentication/ethereum-virtual-machine",
        handler: this.authenticationEthereumVirtualMachine,
        middlewares: [
          new RequestRateLimit().init({
            name: "ethereum-virtual-machine",
            attemptsPerAddress: RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ADDRESS,
          }),
        ],
      },
      {
        method: "POST",
        path: "/authentication/refresh",
        handler: this.authenticationRefresh,
        middlewares: [
          new RequestRateLimit().init({
            name: "refresh",
            attemptsPerAddress: RBAC_RATE_LIMIT_SESSION_ATTEMPTS_PER_ADDRESS,
          }),
        ],
      },
      {
        method: "POST",
        path: "/authentication/oauth/exchange",
        handler: this.authenticationOAuthExchange,
      },
      {
        method: "POST",
        path: "/authentication/oauth/:provider",
        handler: this.authenticationOAuthStart,
      },
      {
        method: "GET",
        path: "/authentication/oauth/:provider/callback",
        handler: this.authenticationOAuthCallback,
      },
      {
        method: "POST",
        path: "/authentication/email-and-password/authentication",
        handler: this.authenticationEmailAndPasswordAuthentication,
        middlewares: [
          new RequestRateLimit().init({
            name: "email-and-password-authentication",
            attemptsPerAddress: RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ADDRESS,
          }),
          new RequestPasswordAttempts().init(),
        ],
      },
      {
        method: "GET",
        path: "/:uuid/identities",
        handler: this.identitiesList,
        middlewares: [new RequestSubjectIdOwner().init()],
      },
      {
        method: "POST",
        path: "/check",
        middlewares: [new RequestOperatorSecret().init()],
        handler: this.check,
      },
      {
        method: "POST",
        path: "/delete-anonymous",
        handler: this.deleteAnonymous,
      },
      {
        method: "POST",
        path: "/:id/check",
        handler: this.findByIdCheck,
      },
      {
        method: "POST",
        path: "/telegram/bootstrap",
        handler: this.telegramBootstrap,
        middlewares: [new RequestOperatorSecret().init()],
      },
      {
        method: "POST",
        path: "/telegram/storefront",
        handler: (c: Context) =>
          new TelegramStorefront(this.service).execute(c),
        middlewares: [new RequestOperatorSecret().init()],
      },
      {
        method: "POST",
        path: customerWorkTelegramCheckoutPath,
        handler: (c: Context) =>
          new CustomerWork(this.service).telegramCheckout(c),
        middlewares: [new RequestOperatorSecret().init()],
      },
      {
        method: "POST",
        path: "/:id/telegram/sync-membership",
        handler: this.telegramSyncMembership,
      },
      {
        method: "POST",
        path: "/authentication/email-and-password/forgot-password",
        handler: this.authenticationEmailAndPasswordForgotPassword,
        middlewares: [
          new RequestRateLimit().init({
            name: "email-and-password-forgot-password",
            attemptsPerAddress: RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ADDRESS,
            attemptsPerAccount: RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ACCOUNT,
            accountField: "email",
          }),
        ],
      },
      {
        method: "POST",
        path: "/authentication/email-and-password/reset-password",
        handler: this.authenticationEmailAndPasswordResetPassword,
        middlewares: [
          new RequestRateLimit().init({
            name: "email-and-password-reset-password",
            attemptsPerAddress: RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ADDRESS,
          }),
        ],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles",
        handler: this.socialModuleProfileFindByIdChatFindByIdProfileFind,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          authenticatedProfileOwner,
          chatParticipant,
          customerChat.init(false),
        ],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/skills/available",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillAvailable,
        middlewares: [
          authenticatedProfileOwner,
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
          customerChat.init(false),
        ],
      },
      {
        method: "POST",
        path: "/:uuid/notify",
        handler: this.notify,
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/orders",
        handler: this.ecommerceModuleOrderCreate,
        middlewares: [new RequestSubjectIdOwner().init({ requireJwt: true })],
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/products/:productId/checkout",
        handler: this.ecommerceModuleProductIdCheckout,
        middlewares: [new RequestSubjectIdOwner().init({ requireJwt: true })],
      },
      {
        method: "POST",
        path: "/:uuid/ecommerce-module/products/:productId/enforce",
        handler: this.ecommerceModuleProductsEnforce,
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/orders/quantity",
        handler: this.ecommerceModuleOrderQuantity,
        middlewares: [new RequestSubjectIdOwner().init({ requireJwt: true })],
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/orders/total",
        handler: this.ecommerceModuleOrderTotal,
        middlewares: [new RequestSubjectIdOwner().init({ requireJwt: true })],
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/orders-to-products",
        handler: this.ecommerceModuleOrdersToProductsList,
        middlewares: [new RequestSubjectIdOwner().init({ requireJwt: true })],
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/orders",
        handler: this.ecommerceModuleOrderList,
        middlewares: [new RequestSubjectIdOwner().init({ requireJwt: true })],
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/orders/checkout",
        handler: this.ecommerceModuleOrderCheckout,
        middlewares: [new RequestSubjectIdOwner().init({ requireJwt: true })],
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/orders/:orderId/repeat",
        handler: this.ecommerceModuleOrderRepeat,
        middlewares: [
          new RequestSubjectIdOwner().init({ requireJwt: true }),
          new RequestSubjectOwnsEcommerceModuleOrder(this.service).init(),
        ],
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/orders/:orderId/selection",
        handler: this.ecommerceModuleOrderSelection,
        middlewares: [
          new RequestSubjectIdOwner().init({ requireJwt: true }),
          new RequestSubjectOwnsEcommerceModuleOrder(this.service).init(),
        ],
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/orders/:orderId/quantity",
        handler: this.ecommerceModuleOrderIdQuantity,
        middlewares: [
          new RequestSubjectIdOwner().init({ requireJwt: true }),
          new RequestSubjectOwnsEcommerceModuleOrder(this.service).init(),
        ],
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/orders/:orderId/total",
        handler: this.ecommerceModuleOrderIdTotal,
        middlewares: [
          new RequestSubjectIdOwner().init({ requireJwt: true }),
          new RequestSubjectOwnsEcommerceModuleOrder(this.service).init(),
        ],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/skills/:socialModuleSkillId",
        handler:
          this.socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillLink,
        middlewares: [
          authenticatedProfileOwner,
          new RequestSubjectCanManageChatAgentProfile(this.service).init({
            requireLinkedSkill: false,
          }),
          customerChat.init(true),
        ],
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/orders/:orderId",
        handler: this.ecommerceModuleOrderIdUpdate,
        middlewares: [
          new RequestSubjectIdOwner().init({ requireJwt: true }),
          new RequestSubjectOwnsEcommerceModuleOrder(this.service).init(),
        ],
      },
      {
        method: "DELETE",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/skills/:socialModuleSkillId",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUnlink,
        middlewares: [
          authenticatedProfileOwner,
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
          customerChat.init(true),
        ],
      },
      {
        method: "DELETE",
        path: "/:id/ecommerce-module/orders/:orderId",
        handler: this.ecommerceModuleOrderIdDelete,
        middlewares: [
          new RequestSubjectIdOwner().init({ requireJwt: true }),
          new RequestSubjectOwnsEcommerceModuleOrder(this.service).init(),
        ],
      },
      {
        method: "PATCH",
        path: "/:uuid/identities/:identityUuid",
        handler: this.identitiesUpdate,
        middlewares: [customerSession, identityOwner],
      },
      {
        method: "POST",
        path: "/:uuid/identities",
        handler: this.identitiesCreate,
        middlewares: [customerSession],
      },
      {
        method: "POST",
        path: "/:id/crm-module/form/:crmModuleFormId/request",
        handler: this.crmModuleFormRequestCreate,
        middlewares: [customerSession],
      },
      {
        method: "DELETE",
        path: "/:uuid/identities/:identityUuid",
        handler: this.identitiesDelete,
        middlewares: [customerSession, identityOwner],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats",
        handler: this.socialModuleProfileFindByIdChatFind,
        middlewares: [profileOwner.init()],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId",
        handler: this.socialModuleProfileFindByIdChatFindById,
        middlewares: [chatProfileOwner, customerChat.init(false, "detail")],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/cover",
        handler: this.socialModuleChatCoverContent,
        middlewares: [chatProfileOwner, customerChat.init(false)],
      },
      {
        method: "POST",
        path: "/:id/social-module/chats",
        handler: this.socialModuleChatCreate,
        middlewares: [chatSubjectOwner],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/chats/:socialModuleChatId",
        handler: this.socialModuleChatFindByIdUpdate,
        middlewares: [chatSubjectOwner, customerChat.init(true, "update-chat")],
      },
      {
        method: "GET",
        path: "/:id/social-module/chats/:socialModuleChatId/threads",
        handler: this.socialModuleChatFindByIdThreadFind,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          chatParticipant,
          customerChat.init(false, "threads"),
        ],
      },
      {
        method: "POST",
        path: "/:id/social-module/chats/:socialModuleChatId/threads",
        handler: this.socialModuleChatFindByIdThreadCreate,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          chatParticipant,
          customerChat.init(true, "create-thread"),
        ],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/chats/:socialModuleChatId/threads/:socialModuleThreadId",
        handler: this.socialModuleChatFindByIdThreadUpdate,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          chatParticipant,
          chatThread,
          customerChat.init(true, "update-thread"),
        ],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/presence",
        handler: (c: Context) => new ChatPresence(this.service).execute(c),
        middlewares: [
          authenticatedProfileOwner,
          chatMemberProfile,
          chatThread,
          customerChat.init(false),
        ],
      },
      {
        method: "POST",
        path: typingPath,
        handler: (c: Context) => new ChatTyping(this.service).execute(c),
        middlewares: [
          authenticatedProfileOwner,
          chatMemberProfile,
          chatThread,
          customerChat.init(false),
        ],
      },
      {
        method: "POST",
        path: threadReadPath,
        handler: (c: Context) =>
          new SocialModuleChatFindByIdThreadMarkRead(this.service).execute(c),
        middlewares: [
          new RequestSubjectIdOwner().init({
            requireJwt: true,
            activeSubjectId: (token) =>
              this.service.isAuthorizedService.getSubjectId(token),
          }),
          chatParticipant,
          chatThread,
          customerChat.init(false),
        ],
      },
      {
        method: "DELETE",
        path: "/:id/social-module/chats/:socialModuleChatId/threads/:socialModuleThreadId",
        handler: this.socialModuleChatFindByIdThreadDelete,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          chatParticipant,
          chatThread,
          customerChat.init(true, "delete-thread"),
        ],
      },
      {
        method: "POST",
        path: "/:id/social-module/chats/:socialModuleChatId/profiles",
        handler: this.socialModuleChatFindByIdProfileCreate,
        middlewares: [chatSubjectOwner, customerChat.init(true, "members")],
      },
      {
        method: "GET",
        path: "/:id/social-module/chats/:socialModuleChatId/profiles/search",
        handler: this.socialModuleChatFindByIdProfileSearch,
        middlewares: [chatSubjectOwner, customerChat.init(false, "members")],
      },
      {
        method: "GET",
        path: "/:id/social-module/chats/:socialModuleChatId/agent-subjects/search",
        handler: this.socialModuleChatFindByIdAgentSubjectSearch,
        middlewares: [
          chatSubjectOwner,
          chatParticipant,
          customerChat.init(false, "members"),
        ],
      },
      {
        method: "DELETE",
        path: "/:id/social-module/chats/:socialModuleChatId/profiles/:socialModuleProfileId",
        handler: this.socialModuleChatFindByIdProfileDelete,
        middlewares: [chatSubjectOwner, customerChat.init(true, "members")],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/messages",
        handler: this.socialModuleProfileFindByIdChatFindByIdMessageFind,
        middlewares: [chatProfileOwner, customerChat.init(false)],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/messages",
        handler: this.socialModuleProfileFindByIdChatFindByIdMessageCreate,
        middlewares: [chatProfileOwner, customerChat.init(false)],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/messages",
        handler:
          this.socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageFind,
        middlewares: [chatProfileOwner, chatThread, customerChat.init(false)],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/messages",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate,
        middlewares: [chatProfileOwner, chatThread, customerChat.init(false)],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/skills/:socialModuleSkillId/run",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdThreadFindByIdSkillFindByIdRun,
        middlewares: [chatProfileOwner, chatThread, customerChat.init(true)],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/messages/:socialModuleMessageId",
        handler: this.socialModuleProfileFindByIdChatFindByIdMessageUpdate,
        middlewares: [chatProfileOwner, customerChat.init(true)],
      },
      {
        method: "DELETE",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/messages/:socialModuleMessageId",
        handler: this.socialModuleProfileFindByIdChatFindByIdMessageDelete,
        middlewares: [chatProfileOwner, customerChat.init(true)],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/actions",
        handler: this.socialModuleProfileFindByIdChatFindByIdActionFind,
        middlewares: [chatProfileOwner, customerChat.init(false, "actions")],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/actions",
        handler: this.socialModuleProfileFindByIdChatFindByIdActionCreate,
        middlewares: [
          chatProfileOwner,
          chatMemberProfile,
          customerChat.init(true),
        ],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/openrouter/models",
        handler:
          this.socialModuleProfileFindByIdChatFindByIdOpenrouterModelFind,
        middlewares: [chatProfileOwner, customerChat.init(false)],
      },
      {
        method: "GET",
        path: modelFavoritesPath,
        handler:
          this.socialModuleProfileFindByIdChatFindByIdOpenrouterModelFavorites,
        middlewares: [
          authenticatedProfileOwner,
          chatMemberProfile,
          customerChat.init(false),
        ],
      },
      {
        method: "PATCH",
        path: modelFavoritesPath,
        handler:
          this.socialModuleProfileFindByIdChatFindByIdOpenrouterModelFavorites,
        middlewares: [
          authenticatedProfileOwner,
          chatMemberProfile,
          customerChat.init(false),
        ],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId",
        handler:
          this.socialModuleProfileFindByIdChatFindByIdProfileFindByIdUpdate,
        middlewares: [
          authenticatedProfileOwner,
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
          customerChat.init(true),
        ],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/avatar",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdAvatarUpdate,
        middlewares: [
          authenticatedProfileOwner,
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
          customerChat.init(true),
        ],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/skills",
        handler:
          this.socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillFind,
        middlewares: [
          authenticatedProfileOwner,
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
          customerChat.init(false),
        ],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/skills",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillCreate,
        middlewares: [
          authenticatedProfileOwner,
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
          customerChat.init(true),
        ],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/skills/:socialModuleSkillId",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUpdate,
        middlewares: [
          authenticatedProfileOwner,
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
          customerChat.init(true),
        ],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/knowledge/sources",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFind,
        middlewares: [
          authenticatedProfileOwner,
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
          customerChat.init(false),
        ],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/knowledge/sources",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceCreate,
        middlewares: [
          authenticatedProfileOwner,
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
          customerChat.init(true),
        ],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdUpdate,
        middlewares: [
          authenticatedProfileOwner,
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
          customerChat.init(true),
        ],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId/reindex",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdReindex,
        middlewares: [
          authenticatedProfileOwner,
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
          customerChat.init(true),
        ],
      },
      {
        method: "DELETE",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdDelete,
        middlewares: [
          authenticatedProfileOwner,
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
          customerChat.init(true),
        ],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId/files",
        handler: (c) => new KnowledgeSourceFiles(this.service).execute(c),
        middlewares: [
          authenticatedProfileOwner,
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
          customerChat.init(false),
        ],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId/files",
        handler: (c) => new KnowledgeSourceFiles(this.service).execute(c),
        middlewares: [
          authenticatedProfileOwner,
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
          customerChat.init(true),
        ],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/mcp/servers",
        handler: this.socialModuleProfileFindByIdMcpServerFind,
        middlewares: [profileOwner.init()],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources/personal",
        handler: (c: Context) =>
          new PersonalKnowledgeSources(this.service).execute(c),
        middlewares: [personalProfileOwner],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources/personal",
        handler: (c: Context) =>
          new PersonalKnowledgeSources(this.service).execute(c),
        middlewares: [personalProfileOwner],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources/personal/:knowledgeModuleSourceId",
        handler: (c: Context) =>
          new PersonalKnowledgeSources(this.service).execute(c),
        middlewares: [personalProfileOwner],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources",
        handler: this.socialModuleProfileFindByIdKnowledgeSourceFind,
        middlewares: [personalProfileOwner],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources",
        handler: this.socialModuleProfileFindByIdKnowledgeSourceCreate,
        middlewares: [personalProfileOwner],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId",
        handler: this.socialModuleProfileFindByIdKnowledgeSourceFindByIdUpdate,
        middlewares: [personalProfileOwner],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId/reindex",
        handler: this.socialModuleProfileFindByIdKnowledgeSourceFindByIdReindex,
        middlewares: [personalProfileOwner],
      },
      {
        method: "DELETE",
        path: "/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId",
        handler: this.socialModuleProfileFindByIdKnowledgeSourceFindByIdDelete,
        middlewares: [personalProfileOwner],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats",
        handler: this.socialModuleProfileFindByIdChatCreate,
        middlewares: [personalProfileOwner],
      },
      {
        method: "DELETE",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId",
        handler: this.socialModuleProfileFindByIdChatFindByIdDelete,
        middlewares: [chatProfileOwner, customerChat.init(true, "delete-chat")],
      },
    ];
    this.bindHttpRoutes([
      ...routes.map((route) => {
        // A callback can create a session on GET. Budget each OAuth step by
        // its registered template so changing provider or code cannot reset it.
        if (route.path.startsWith("/authentication/oauth/")) {
          return {
            ...route,
            middlewares: [
              new RequestRateLimit().init({
                name: route.method + ":" + route.path,
                attemptsPerAddress:
                  RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ADDRESS,
              }),
              ...(route.middlewares ?? []),
            ],
          };
        }
        return route;
      }),
      ...this.httpRoutes,
    ]);
  }

  async authenticationMe(c: Context, next: any): Promise<Response> {
    return new AuthenticationMe(this.service).execute(c, next);
  }

  async crmModuleFormRequestCreate(c: Context, next: any): Promise<Response> {
    return new CrmModuleFromRequestCreate(this.service).execute(c, next);
  }

  async authenticationIsAuthorized(c: Context, next: any): Promise<Response> {
    return new AuthenticationIsAuthorized(this.service).execute(c, next);
  }

  async identitiesList(c: Context, next: any): Promise<Response> {
    return new IdentitiesList(this.service).execute(c, next);
  }

  async authenticationLogout(c: Context, next: any): Promise<Response> {
    return new AuthenticationLogout(this.service).execute(c, next);
  }

  async authenticationEthereumVirtualMachine(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new AuthenticationEthereumVirtualMachine(this.service).execute(
      c,
      next,
    );
  }

  async authenticationEmailAndPasswordForgotPassword(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new AuthenticationEmailAndPasswordForgotPassword(
      this.service,
    ).execute(c, next);
  }

  async authenticationEmailAndPasswordResetPassword(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new AuthenticationEmailAndPasswordResetPassword(
      this.service,
    ).execute(c, next);
  }

  async authenticationEmailAndPasswordRegistrationCode(
    c: Context,
  ): Promise<Response> {
    return new AuthenticationEmailAndPasswordRegistraion(
      this.service,
    ).requestCode(c);
  }

  async authenticationEmailAndPasswordRegistraion(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new AuthenticationEmailAndPasswordRegistraion(this.service).execute(
      c,
      next,
    );
  }

  async authenticationInit(c: Context, next: any): Promise<Response> {
    return new AuthenticationInit(this.service).execute(c, next);
  }

  async authenticationEmailAndPasswordAuthentication(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new AuthenticationEmailAndPasswordAuthentication(
      this.service,
    ).execute(c, next);
  }

  async authenticationRefresh(c: Context, next: any): Promise<Response> {
    return new AuthenticationRefresh(this.service).execute(c, next);
  }

  async authenticationOAuthStart(c: Context, next: any): Promise<Response> {
    return new AuthenticationOAuthStart(this.service).execute(c, next);
  }

  async authenticationOAuthCallback(c: Context, next: any): Promise<Response> {
    return new AuthenticationOAuthCallback(this.service).execute(c, next);
  }

  async authenticationOAuthExchange(c: Context, next: any): Promise<Response> {
    return new AuthenticationOAuthExchange(this.service).execute(c, next);
  }

  async notify(c: Context, next: any): Promise<Response> {
    return new Notify(this.service).execute(c, next);
  }

  async check(c: Context, next: any): Promise<Response> {
    return new Check(this.service).execute(c, next);
  }

  async deleteAnonymous(c: Context, next: any): Promise<Response> {
    return new DeleteAnonymous(this.service).execute(c, next);
  }

  async findByIdCheck(c: Context, next: any): Promise<Response> {
    return new FindByIdCheck(this.service).execute(c, next);
  }

  async telegramBootstrap(c: Context): Promise<Response> {
    return new TelegramBootstrap(this.service).execute(c);
  }

  async telegramSyncMembership(c: Context): Promise<Response> {
    return new TelegramSyncMembership(this.service).execute(c);
  }

  async identitiesUpdate(c: Context, next: any): Promise<Response> {
    return new IdentitiesUpdate(this.service).execute(c, next);
  }

  async identitiesCreate(c: Context, next: any): Promise<Response> {
    return new IdentitiesCreate(this.service).execute(c, next);
  }

  async identitiesDelete(c: Context, next: any): Promise<Response> {
    return new IdentitiesDelete(this.service).execute(c, next);
  }

  async ecommerceModuleOrderCreate(c: Context, next: any): Promise<Response> {
    return new EcommerceModuleOrderCreate(this.service).execute(c, next);
  }

  async ecommerceModuleOrderRepeat(
    c: Context,
    next: unknown,
  ): Promise<Response> {
    return new EcommerceModuleOrderRepeat(this.service).execute(c, next);
  }

  async ecommerceModuleOrderSelection(
    c: Context,
    next: unknown,
  ): Promise<Response> {
    return new EcommerceModuleOrderSelection(this.service).execute(c, next);
  }

  async ecommerceModuleOrderIdUpdate(c: Context, next: any): Promise<Response> {
    return new EcommerceModuleOrderIdUpdate(this.service).execute(c, next);
  }

  async ecommerceModuleOrderIdDelete(c: Context, next: any): Promise<Response> {
    return new EcommerceModuleOrderIdDelete(this.service).execute(c, next);
  }

  async ecommerceModuleProductIdCheckout(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new EcommerceModuleProductIdCheckout(this.service).execute(c, next);
  }

  async ecommerceModuleProductsEnforce(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new EcommerceModuleProductsEnforce(this.service).execute(c, next);
  }

  async ecommerceModuleOrderQuantity(c: Context, next: any): Promise<Response> {
    return new EcommerceModuleOrderQuantity(this.service).execute(c, next);
  }

  async ecommerceModuleOrderTotal(c: Context, next: any): Promise<Response> {
    return new EcommerceModuleOrderTotal(this.service).execute(c, next);
  }

  async ecommerceModuleOrdersToProductsList(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new EcommerceModuleOrdersToProductsList(this.service).execute(
      c,
      next,
    );
  }

  async ecommerceModuleOrderIdQuantity(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new EcommerceModuleOrderIdQuantity(this.service).execute(c, next);
  }

  async ecommerceModuleOrderIdTotal(c: Context, next: any): Promise<Response> {
    return new EcommerceModuleOrderIdTotal(this.service).execute(c, next);
  }

  async ecommerceModuleOrderCheckout(c: Context, next: any): Promise<Response> {
    return new EcommerceModuleOrderCheckout(this.service).execute(c, next);
  }

  async ecommerceModuleOrderList(c: Context, next: any): Promise<Response> {
    return new EcommerceModuleOrderList(this.service).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFind(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFind(this.service).execute(
      c,
      next,
    );
  }

  async socialModuleProfileFindByIdChatFindById(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindById(this.service).execute(
      c,
      next,
    );
  }

  async socialModuleChatCoverContent(c: Context, next: any): Promise<Response> {
    return new SocialModuleChatCoverContent(this.service).execute(c, next);
  }

  async socialModuleChatCreate(c: Context, next: any): Promise<Response> {
    return new SocialModuleChatCreate(this.service).execute(c, next);
  }

  async socialModuleChatFindByIdUpdate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleChatFindByIdUpdate(this.service).execute(c, next);
  }

  async socialModuleChatFindByIdThreadFind(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleChatFindByIdThreadFind(this.service).execute(
      c,
      next,
    );
  }

  async socialModuleChatFindByIdThreadCreate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleChatFindByIdThreadCreate(this.service).execute(
      c,
      next,
    );
  }

  async socialModuleChatFindByIdThreadUpdate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleChatFindByIdThreadUpdate(this.service).execute(
      c,
      next,
    );
  }

  async socialModuleChatFindByIdThreadDelete(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleChatFindByIdThreadDelete(this.service).execute(
      c,
      next,
    );
  }

  async socialModuleChatFindByIdProfileCreate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleChatFindByIdProfileCreate(this.service).execute(
      c,
      next,
    );
  }

  async socialModuleChatFindByIdProfileSearch(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleChatFindByIdProfileSearch(this.service).execute(
      c,
      next,
    );
  }

  async socialModuleChatFindByIdAgentSubjectSearch(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleChatFindByIdAgentSubjectSearch(this.service).execute(
      c,
      next,
    );
  }

  async socialModuleChatFindByIdProfileDelete(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleChatFindByIdProfileDelete(this.service).execute(
      c,
      next,
    );
  }

  async socialModuleProfileFindByIdChatFindByIdMessageFind(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdMessageFind(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdMessageCreate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdMessageCreate(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageFind(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdMessageFind(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdMessageCreate(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdThreadFindByIdSkillFindByIdRun(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdThreadFindByIdSkillFindByIdRun(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdMessageUpdate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdMessageUpdate(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdMessageDelete(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdMessageDelete(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdOpenrouterModelFind(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdOpenrouterModelFind(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdOpenrouterModelFavorites(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdOpenrouterModelFavorites(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdProfileFindByIdUpdate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdProfileFindByIdUpdate(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdProfileFind(
    c: Context,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdProfileFind(
      this.service,
    ).execute(c);
  }

  async socialModuleProfileFindByIdChatFindByIdProfileFindByIdAvatarUpdate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdProfileFindByIdAvatarUpdate(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillFind(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillFind(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillCreate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillCreate(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUpdate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUpdate(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillAvailable(
    c: Context,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillAvailable(
      this.service,
    ).execute(c);
  }

  async socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillLink(
    c: Context,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillLink(
      this.service,
    ).execute(c);
  }

  async socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUnlink(
    c: Context,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUnlink(
      this.service,
    ).execute(c);
  }

  async socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFind(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFind(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceCreate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceCreate(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdUpdate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdUpdate(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdReindex(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdReindex(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdDelete(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdDelete(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdKnowledgeSourceFind(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdKnowledgeSourceFind(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdMcpServerFind(
    c: Context,
    next: unknown,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdMcpServerFind(this.service).execute(
      c,
      next,
    );
  }

  async socialModuleProfileFindByIdKnowledgeSourceCreate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdKnowledgeSourceCreate(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdKnowledgeSourceFindByIdUpdate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdKnowledgeSourceFindByIdUpdate(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdKnowledgeSourceFindByIdReindex(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdKnowledgeSourceFindByIdReindex(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdKnowledgeSourceFindByIdDelete(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdKnowledgeSourceFindByIdDelete(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatCreate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatCreate(this.service).execute(
      c,
      next,
    );
  }

  async socialModuleProfileFindByIdChatFindByIdDelete(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdDelete(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdActionCreate(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdActionCreate(
      this.service,
    ).execute(c, next);
  }

  async socialModuleProfileFindByIdChatFindByIdActionFind(
    c: Context,
    next: any,
  ): Promise<Response> {
    return new SocialModuleProfileFindByIdChatFindByIdActionFind(
      this.service,
    ).execute(c, next);
  }
}
