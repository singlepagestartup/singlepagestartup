import * as authorPublications from "./blog-module/publications";
import { api as executionApi } from "@sps/rbac/models/execution/sdk/server";
import {
  customerWorkTelegramCheckout,
  customerWork,
  customerWorkAvailability,
  customerWorkForOrder,
  customerWorkForThread,
  customerWorkAttachment,
  changeCustomerWork,
} from "./ecommerce-module/customer-work";
import {
  storefrontConversations,
  changeStorefrontConversation,
} from "./ecommerce-module/storefront";
import { socialModuleProfileChatCoverContent } from "./social-module/profile/find-by-id/chat/find-by-id/cover";
import {
  protectedFileContent,
  protectedFileContentHeaders,
} from "./protected-file";
import { privateMediaResponse } from "./private-media";
export { privateMediaTarget, type TPrivateMediaTarget } from "./private-media";
import { orderWork } from "./ecommerce-module/order/work";
import { crmWorkspace } from "./crm-module/workspace";
import { walletAccounts, walletCommand } from "./wallet-accounts";
import {
  providerConnections,
  providerAssociationSettings,
  changeProviderConnection,
  type IProps as IProviderConnectionsProps,
  type ISubjectProps as ISubjectProviderConnectionProps,
  type IChangeProps as IChangeProviderConnectionProps,
} from "./provider-connections";
import {
  action as ecommerceModuleOrderPaymentProvider,
  type IProps as IOrderPaymentProviderProps,
  type IResult as IOrderPaymentProviderResult,
} from "./ecommerce-module/order/payment-intent/provider";
import {
  action as ecommerceModuleOrderPaymentCheck,
  type IProps as IOrderPaymentCheckProps,
  type IResult as IOrderPaymentCheckResult,
} from "./ecommerce-module/order/payment-intent/check";
import {
  action as ecommerceModuleOrderPaymentWebhook,
  type IProps as IOrderPaymentWebhookProps,
  type IResult as IOrderPaymentWebhookResult,
} from "./ecommerce-module/order/payment-intent/provider-webhook";
import {
  storeCatalogDirectories,
  storeProducts,
  mutation as ecommerceModuleCatalogMutation,
  type IMutationProps as IEcommerceModuleCatalogMutationProps,
  type IMutationResult as IEcommerceModuleCatalogMutationResult,
  context as ecommerceModuleCatalogContext,
  type IContextProps as IEcommerceModuleCatalogContextProps,
  type IContextResult as IEcommerceModuleCatalogContextResult,
  offerCreate as ecommerceModuleOfferCreate,
  attributeSet as ecommerceModuleCatalogAttributeSet,
  type IOfferCreateProps as IEcommerceModuleOfferCreateProps,
  type IAttributeSetProps as IEcommerceModuleCatalogAttributeSetProps,
  type IOfferCreateResult as IEcommerceModuleOfferCreateResult,
  type IAttributeSetResult as IEcommerceModuleCatalogAttributeSetResult,
} from "./ecommerce-module/catalog";
import {
  blogArticlePrivateFiles,
  blogArticlePrivateFileChange,
  type IProps as IBlogArticlePrivateFilesProps,
  type IChangeProps as IBlogArticlePrivateFileChangeProps,
} from "./blog-module/article/private-files";
import type { IArticlePrivateFiles } from "@sps/rbac/models/subject/sdk/model/src/lib/blog-article-private-files";
import {
  action as blogModuleArticleCreate,
  type IProps as IBlogModuleArticleCreateProps,
  type IResult as IBlogModuleArticleCreateResult,
} from "./blog-module/article/create";
import {
  action as ecommerceModuleOrderFreezeSubscriptionPeriod,
  type IProps as IEcommerceModuleOrderFreezeSubscriptionPeriodProps,
  type IResult as IEcommerceModuleOrderFreezeSubscriptionPeriodResult,
} from "./ecommerce-module/order/freeze-subscription-period";
import {
  action as socialModuleProfileFindByIdAvatarFind,
  type IProps as ISocialModuleProfileFindByIdAvatarFindProps,
  type IResult as ISocialModuleProfileFindByIdAvatarFindResult,
} from "./social-module/profile/find-by-id/avatar/find";
import {
  request as identityChangeEmailRequest,
  verify as identityChangeEmailVerify,
  type IRequestProps as IIdentityChangeEmailRequestProps,
  type IVerifyProps as IIdentityChangeEmailVerifyProps,
  type IRequestResult as IIdentityChangeEmailRequestResult,
  type IVerifyResult as IIdentityChangeEmailVerifyResult,
} from "./identity/change-email";
import {
  action as socialModuleProfileFindByIdAvatarUpdate,
  type IProps as ISocialModuleProfileFindByIdAvatarUpdateProps,
  type IResult as ISocialModuleProfileFindByIdAvatarUpdateResult,
} from "./social-module/profile/find-by-id/avatar/update";
import {
  action as socialModuleProfileFindByIdUpdate,
  type IProps as ISocialModuleProfileFindByIdUpdateProps,
  type IResult as ISocialModuleProfileFindByIdUpdateResult,
} from "./social-module/profile/find-by-id/update";
import {
  action as billingModuleBalance,
  type IProps as IBillingModuleBalanceProps,
  type IResult as IBillingModuleBalanceResult,
} from "./billing-module/balance";
import {
  action as socialModuleProfileFind,
  type IProps as ISocialModuleProfileFindProps,
  type IResult as ISocialModuleProfileFindResult,
} from "./social-module/profile/find";
import {
  action as socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesUpdate,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesUpdateProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesUpdateResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find-by-id/files/update";
import {
  action as socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesFind,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesFindProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesFindResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find-by-id/files/find";
import { factory } from "@sps/shared-frontend-server-api";
import {
  serverHost,
  route,
  IModel,
  query,
  options,
} from "@sps/rbac/models/subject/sdk/model";

import {
  action as notify,
  type IProps as INotifyProps,
  type IResult as INotifyResult,
} from "./notify";
import {
  action as check,
  type IProps as ICheckProps,
  type IResult as ICheckResult,
} from "./check";
import {
  action as deleteAnonymous,
  type IProps as IDeleteAnonymousProps,
  type IResult as IDeleteAnonymousResult,
} from "./delete-anonymous";
import { telegramStorefront } from "./telegram/storefront";
import {
  action as telegramBootstrap,
  type IProps as ITelegramBootstrapProps,
  type IResult as ITelegramBootstrapResult,
} from "./telegram/bootstrap";
import {
  action as telegramSyncMembership,
  type IProps as ITelegramSyncMembershipProps,
  type IResult as ITelegramSyncMembershipResult,
} from "./telegram/sync-membership";

import {
  action as ecommerceModuleProductCheckout,
  type IProps as IEcommerceModuleProductCheckoutProps,
  type IResult as IEcommerceModuleProductCheckoutResult,
} from "./ecommerce-module/product/checkout";
import {
  action as ecommerceModuleOrderSelection,
  type IProps as IEcommerceModuleOrderSelectionProps,
  type IResult as IEcommerceModuleOrderSelectionResult,
} from "./ecommerce-module/order/selection";
import {
  action as ecommerceModuleOrderRepeat,
  type IProps as IEcommerceModuleOrderRepeatProps,
  type IResult as IEcommerceModuleOrderRepeatResult,
} from "./ecommerce-module/order/repeat";
import {
  action as ecommerceModuleOrderSupport,
  type IProps as IEcommerceModuleOrderSupportProps,
  type IResult as IEcommerceModuleOrderSupportResult,
} from "./ecommerce-module/order/support";
import {
  action as ecommerceModuleOrderCreate,
  type IProps as IEcommerceModuleOrderCreateProps,
  type IResult as IEcommerceModuleOrderCreateResult,
} from "./ecommerce-module/order/create";
import {
  action as ecommerceModuleOrderUpdate,
  type IProps as IEcommerceModuleOrderUpdateProps,
  type IResult as IEcommerceModuleOrderUpdateResult,
} from "./ecommerce-module/order/id/update";
import {
  action as ecommerceModuleOrderDelete,
  type IProps as IEcommerceModuleOrderDeleteProps,
  type IResult as IEcommerceModuleOrderDeleteResult,
} from "./ecommerce-module/order/id/delete";
import {
  action as ecommerceModuleOrderIdCheckout,
  type IProps as IEcommerceModuleOrderIdCheckoutProps,
  type IResult as IEcommerceModuleOrderIdCheckoutResult,
} from "./ecommerce-module/order/id/checkout";
import {
  action as ecommerceModuleOrderTotal,
  type IProps as IEcommerceModuleOrderTotalProps,
  type IResult as IEcommerceModuleOrderTotalResult,
} from "./ecommerce-module/order/total";
import {
  action as ecommerceModuleOrderQuantity,
  type IProps as IEcommerceModuleOrderQuantityProps,
  type IResult as IEcommerceModuleOrderQuantityResult,
} from "./ecommerce-module/order/quantity";
import {
  action as ecommerceModuleOrderCheckout,
  type IProps as IEcommerceModuleOrderCheckoutProps,
  type IResult as IEcommerceModuleOrderCheckoutResult,
} from "./ecommerce-module/order/checkout";
import {
  action as ecommerceModuleOrderList,
  type IProps as IEcommerceModuleOrderListProps,
  type IResult as IEcommerceModuleOrderListResult,
} from "./ecommerce-module/order/list";
import {
  action as ecommerceModuleOrdersToProductsList,
  type IProps as IEcommerceModuleOrdersToProductsListProps,
  type IResult as IEcommerceModuleOrdersToProductsListResult,
} from "./ecommerce-module/orders-to-products/list";

import {
  action as identityFind,
  type IProps as IIdentityFindProps,
  type IResult as IIdentityFindResult,
} from "./identity/find";
import {
  action as identityUpdate,
  type IProps as IIdentityUpdateProps,
  type IResult as IIdentityUpdateResult,
} from "./identity/update";
import {
  action as identityCreate,
  type IProps as IIdentityCreateProps,
  type IResult as IIdentityCreateResult,
} from "./identity/create";
import {
  action as identityDelete,
  type IProps as IIdentityDeleteProps,
  type IResult as IIdentityDeleteResult,
} from "./identity/delete";

import {
  action as authenticationMe,
  type IProps as IAuthenticationMeProps,
  type IResult as IAuthenticationMeResult,
} from "./authentication/me";
import {
  action as authenticationLogout,
  type IProps as IAuthenticationLogoutProps,
  type IResult as IAuthenticationLogoutResult,
} from "./authentication/logout";
import {
  action as authenticationRefresh,
  type IProps as IAuthenticationRefreshProps,
  type IResult as IAuthenticationRefreshResult,
} from "./authentication/refresh";
import {
  action as authenticationIsAuthorized,
  type IProps as IAuthenticationIsAuthorizedProps,
  type IResult as IAuthenticationIsAuthorizedResult,
} from "./authentication/is-authorized";
import {
  action as authenticationEmailAndPasswordForgotPassword,
  type IProps as IAuthenticationEmailAndPasswordForgotPasswordProps,
  type IResult as IAuthenticationEmailAndPasswordForgotPasswordResult,
} from "./authentication/email-and-password/forgot-password";
import {
  action as authenticationEmailAndPasswordResetPassword,
  type IProps as IAuthenticationEmailAndPasswordResetPasswordProps,
  type IResult as IAuthenticationEmailAndPasswordResetPasswordResult,
} from "./authentication/email-and-password/reset-password";
import {
  action as authenticationInit,
  type IProps as IAuthenticationInitProps,
  type IResult as IAuthenticationInitResult,
} from "./authentication/init";
import {
  action as authenticationEthereumVirtualMachine,
  type IProps as IAuthenticationEthereumVirtualMachineProps,
  type IResult as IAuthenticationEthereumVirtualMachineResult,
} from "./authentication/ethereum-virtual-machine";
import {
  action as authenticationEthereumVirtualMachineNonce,
  type IProps as IAuthenticationEthereumVirtualMachineNonceProps,
  type IResult as IAuthenticationEthereumVirtualMachineNonceResult,
} from "./authentication/ethereum-virtual-machine/nonce";
import {
  action as authenticationEmailAndPasswordAuthentication,
  type IProps as IAuthenticationEmailAndPasswordAuthenticationProps,
  type IResult as IAuthenticationEmailAndPasswordAuthenticationResult,
} from "./authentication/email-and-password/authentication";
import {
  action as authenticationEmailAndPasswordRegistration,
  requestCode as authenticationEmailAndPasswordRegistrationCode,
  type IProps as IAuthenticationEmailAndPasswordRegistrationProps,
  type ICodeProps as IAuthenticationEmailAndPasswordRegistrationCodeProps,
  type IResult as IAuthenticationEmailAndPasswordRegistrationResult,
  type ICodeResult as IAuthenticationEmailAndPasswordRegistrationCodeResult,
} from "./authentication/email-and-password/registration";
import {
  action as authenticationOAuthStart,
  type IProps as IAuthenticationOAuthStartProps,
  type IResult as IAuthenticationOAuthStartResult,
} from "./authentication/oauth/start";
import {
  action as authenticationOAuthCallback,
  type IProps as IAuthenticationOAuthCallbackProps,
  type IResult as IAuthenticationOAuthCallbackResult,
} from "./authentication/oauth/callback";
import {
  action as authenticationOAuthExchange,
  type IProps as IAuthenticationOAuthExchangeProps,
  type IResult as IAuthenticationOAuthExchangeResult,
} from "./authentication/oauth/exchange";

import {
  action as crmModuleFromRequestCreate,
  type IProps as ICrmModuleFromRequestCreateProps,
  type IResult as ICrmModuleFromRequestCreateResult,
} from "./crm-module/form/request/create";

import {
  action as socialModuleProfileFindByIdChatFind,
  type IProps as ISocialModuleProfileFindByIdChatFindProps,
  type IResult as ISocialModuleProfileFindByIdChatFindResult,
} from "./social-module/profile/find-by-id/chat/find";
import {
  action as socialModuleProfileFindByIdChatCreate,
  type IProps as ISocialModuleProfileFindByIdChatCreateProps,
  type IResult as ISocialModuleProfileFindByIdChatCreateResult,
} from "./social-module/profile/find-by-id/chat/create";
import {
  action as socialModuleProfileFindByIdChatFindById,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/find-by-id";
import {
  action as socialModuleProfileFindByIdChatFindByIdMessageFind,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdMessageFindProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdMessageFindResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/message/find";
import {
  action as socialModuleProfileFindByIdChatFindByIdMessageCreate,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdMessageCreateProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdMessageCreateResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/message/create";
import {
  action as socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageFind,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageFindProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageFindResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/thread/find-by-id/message/find";
import {
  action as socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreateProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreateResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/thread/find-by-id/message/create";
import {
  action as socialModuleProfileFindByIdChatFindByIdMessageDelete,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdMessageDeleteProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdMessageDeleteResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/message/delete";
import {
  action as socialModuleProfileFindByIdChatFindByIdMessageUpdate,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdMessageUpdateProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdMessageUpdateResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/message/update";
import {
  action as socialModuleProfileFindByIdChatFindByIdOpenrouterModelFind,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFindProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFindResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/openrouter/models";
import {
  find as socialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteFind,
  update as socialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteUpdate,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteFindProps,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteUpdateProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteFindResult,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteUpdateResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/openrouter/model-favorites";
import {
  action as socialModuleProfileFindByIdChatFindByIdProfileFind,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProfileFindProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdProfileFindResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/profile/find";
import {
  action as socialModuleProfileFindByIdChatFindByIdProfileFindByIdUpdate,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdUpdateProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdUpdateResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/update";
import {
  action as socialModuleProfileFindByIdChatFindByIdProfileFindByIdAvatarUpdate,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdAvatarUpdateProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdAvatarUpdateResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/avatar/update";
import {
  action as socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillFind,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillFindProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillFindResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/find";
import {
  action as socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillCreate,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillCreateProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillCreateResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/create";
import {
  action as socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUpdate,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUpdateProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUpdateResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/update";
import {
  action as socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillAvailable,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillAvailableProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillAvailableResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/available";
import {
  action as socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillLink,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillLinkProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillLinkResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/link";
import {
  action as socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUnlink,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUnlinkProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUnlinkResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/skill/unlink";
import {
  action as socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFind,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find";
import {
  action as socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceCreate,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceCreateProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceCreateResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/create";
import {
  action as socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdUpdate,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdUpdateProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdUpdateResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find-by-id/update";
import {
  action as socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdReindex,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdReindexProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdReindexResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find-by-id/reindex";
import {
  action as socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdDelete,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdDeleteProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdDeleteResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/profile/find-by-id/knowledge/source/find-by-id/delete";
import {
  action as socialModuleProfileFindByIdKnowledgeSourceFind,
  type IProps as ISocialModuleProfileFindByIdKnowledgeSourceFindProps,
  type IResult as ISocialModuleProfileFindByIdKnowledgeSourceFindResult,
} from "./social-module/profile/find-by-id/knowledge/source/find";
import {
  action as socialModuleProfileFindByIdMcpServerFind,
  type IProps as ISocialModuleProfileFindByIdMcpServerFindProps,
  type IResult as ISocialModuleProfileFindByIdMcpServerFindResult,
} from "./social-module/profile/find-by-id/mcp/server/find";
import {
  action as socialModuleProfileFindByIdKnowledgeSourceCreate,
  type IProps as ISocialModuleProfileFindByIdKnowledgeSourceCreateProps,
  type IResult as ISocialModuleProfileFindByIdKnowledgeSourceCreateResult,
} from "./social-module/profile/find-by-id/knowledge/source/create";
import {
  action as socialModuleProfileFindByIdKnowledgeSourceFindByIdUpdate,
  type IProps as ISocialModuleProfileFindByIdKnowledgeSourceFindByIdUpdateProps,
  type IResult as ISocialModuleProfileFindByIdKnowledgeSourceFindByIdUpdateResult,
} from "./social-module/profile/find-by-id/knowledge/source/find-by-id/update";
import {
  action as socialModuleProfileFindByIdKnowledgeSourceFindByIdReindex,
  type IProps as ISocialModuleProfileFindByIdKnowledgeSourceFindByIdReindexProps,
  type IResult as ISocialModuleProfileFindByIdKnowledgeSourceFindByIdReindexResult,
} from "./social-module/profile/find-by-id/knowledge/source/find-by-id/reindex";
import {
  action as socialModuleProfileFindByIdKnowledgeSourceFindByIdDelete,
  type IProps as ISocialModuleProfileFindByIdKnowledgeSourceFindByIdDeleteProps,
  type IResult as ISocialModuleProfileFindByIdKnowledgeSourceFindByIdDeleteResult,
} from "./social-module/profile/find-by-id/knowledge/source/find-by-id/delete";
import {
  action as socialModuleProfileFindByIdChatFindByIdDelete,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdDeleteProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdDeleteResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/delete";
import {
  action as socialModuleProfileFindByIdChatFindByIdActionCreate,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdActionCreateProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdActionCreateResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/action/create";
import {
  action as socialModuleProfileFindByIdChatFindByIdActionFind,
  type IProps as ISocialModuleProfileFindByIdChatFindByIdActionFindProps,
  type IResult as ISocialModuleProfileFindByIdChatFindByIdActionFindResult,
} from "./social-module/profile/find-by-id/chat/find-by-id/action/find";
import {
  action as socialModuleChatCreate,
  type IProps as ISocialModuleChatCreateProps,
  type IResult as ISocialModuleChatCreateResult,
} from "./social-module/chat/create";
import {
  action as socialModuleChatFindByIdUpdate,
  type IProps as ISocialModuleChatFindByIdUpdateProps,
  type IResult as ISocialModuleChatFindByIdUpdateResult,
} from "./social-module/chat/find-by-id/update";
import {
  action as socialModuleChatFindByIdThreadFind,
  type IProps as ISocialModuleChatFindByIdThreadFindProps,
  type IResult as ISocialModuleChatFindByIdThreadFindResult,
} from "./social-module/chat/find-by-id/thread/find";
import {
  action as socialModuleChatFindByIdThreadCreate,
  type IProps as ISocialModuleChatFindByIdThreadCreateProps,
  type IResult as ISocialModuleChatFindByIdThreadCreateResult,
} from "./social-module/chat/find-by-id/thread/create";
import {
  action as socialModuleChatFindByIdThreadUpdate,
  type IProps as ISocialModuleChatFindByIdThreadUpdateProps,
  type IResult as ISocialModuleChatFindByIdThreadUpdateResult,
} from "./social-module/chat/find-by-id/thread/update";
import {
  action as socialModuleChatFindByIdThreadPresence,
  type IProps as ISocialModuleChatFindByIdThreadPresenceProps,
  type IResult as ISocialModuleChatFindByIdThreadPresenceResult,
} from "./social-module/chat/find-by-id/thread/presence";
import {
  action as socialModuleChatFindByIdThreadTyping,
  type IProps as ISocialModuleChatFindByIdThreadTypingProps,
  type IResult as ISocialModuleChatFindByIdThreadTypingResult,
} from "./social-module/chat/find-by-id/thread/typing";
import {
  action as socialModuleChatFindByIdThreadMarkRead,
  type IProps as ISocialModuleChatFindByIdThreadMarkReadProps,
  type IResult as ISocialModuleChatFindByIdThreadMarkReadResult,
} from "./social-module/chat/find-by-id/thread/mark-read";
import {
  action as socialModuleChatFindByIdThreadDelete,
  type IProps as ISocialModuleChatFindByIdThreadDeleteProps,
  type IResult as ISocialModuleChatFindByIdThreadDeleteResult,
} from "./social-module/chat/find-by-id/thread/delete";
import {
  action as socialModuleChatFindByIdProfileCreate,
  type IProps as ISocialModuleChatFindByIdProfileCreateProps,
  type IResult as ISocialModuleChatFindByIdProfileCreateResult,
} from "./social-module/chat/find-by-id/profile/create";
import {
  action as socialModuleChatFindByIdProfileSearch,
  type IProps as ISocialModuleChatFindByIdProfileSearchProps,
  type IResult as ISocialModuleChatFindByIdProfileSearchResult,
} from "./social-module/chat/find-by-id/profile/search";
import {
  action as socialModuleChatFindByIdAgentSubjectSearch,
  type IProps as ISocialModuleChatFindByIdAgentSubjectSearchProps,
  type IResult as ISocialModuleChatFindByIdAgentSubjectSearchResult,
} from "./social-module/chat/find-by-id/agent-subject/search";
import {
  action as socialModuleChatFindByIdProfileDelete,
  type IProps as ISocialModuleChatFindByIdProfileDeleteProps,
  type IResult as ISocialModuleChatFindByIdProfileDeleteResult,
} from "./social-module/chat/find-by-id/profile/delete";

import {
  action as createPublicReadPermission,
  type IProps as ICreatePublicReadPermissionProps,
  type IResult as ICreatePublicReadPermissionResult,
} from "./permissions";
import {
  action as permissionDefaults,
  type IResult as IPermissionDefaultsResult,
  type IProps as IPermissionDefaultsProps,
} from "./permission-defaults";
import {
  diagnosticEvent,
  diagnosticEvents,
  diagnosticSummary,
} from "./diagnostics";
import type {
  IDiagnosticDetail,
  IDiagnosticPage,
  IDiagnosticQuery,
  IDiagnosticSummary,
} from "@sps/rbac/models/subject/sdk/model";
import {
  action as hostCacheRevalidate,
  type IProps as IHostCacheRevalidateProps,
  type IResult as IHostCacheRevalidateResult,
} from "./host-cache/revalidate";

export type IProps = {
  ICreatePublicReadPermissionProps: ICreatePublicReadPermissionProps;
  IProviderConnectionsProps: IProviderConnectionsProps;
  ISubjectProviderConnectionProps: ISubjectProviderConnectionProps;
  IChangeProviderConnectionProps: IChangeProviderConnectionProps;
  IOrderPaymentProviderProps: IOrderPaymentProviderProps;
  IOrderPaymentCheckProps: IOrderPaymentCheckProps;
  IOrderPaymentWebhookProps: IOrderPaymentWebhookProps;
  IEcommerceModuleCatalogMutationProps: IEcommerceModuleCatalogMutationProps;
  IEcommerceModuleCatalogContextProps: IEcommerceModuleCatalogContextProps;
  IEcommerceModuleOfferCreateProps: IEcommerceModuleOfferCreateProps;
  IEcommerceModuleCatalogAttributeSetProps: IEcommerceModuleCatalogAttributeSetProps;
  IPermissionDefaultsProps: IPermissionDefaultsProps;
  IDiagnosticEventsProps: IDiagnosticQuery;
  IDiagnosticSummaryProps: IDiagnosticQuery;
  IDiagnosticEventProps: string;
  IHostCacheRevalidateProps: IHostCacheRevalidateProps;
  IBlogArticlePrivateFilesProps: IBlogArticlePrivateFilesProps;
  IBlogArticlePrivateFileChangeProps: IBlogArticlePrivateFileChangeProps;
  IBlogModuleArticleCreateProps: IBlogModuleArticleCreateProps;
  IEcommerceModuleOrderFreezeSubscriptionPeriodProps: IEcommerceModuleOrderFreezeSubscriptionPeriodProps;
  IBillingModuleBalanceProps: IBillingModuleBalanceProps;
  IIdentityChangeEmailRequestProps: IIdentityChangeEmailRequestProps;
  IIdentityChangeEmailVerifyProps: IIdentityChangeEmailVerifyProps;
  ISocialModuleProfileFindByIdAvatarFindProps: ISocialModuleProfileFindByIdAvatarFindProps;
  ISocialModuleProfileFindByIdAvatarUpdateProps: ISocialModuleProfileFindByIdAvatarUpdateProps;
  ISocialModuleProfileFindByIdUpdateProps: ISocialModuleProfileFindByIdUpdateProps;
  ISocialModuleProfileFindProps: ISocialModuleProfileFindProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesUpdateProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesUpdateProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesFindProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesFindProps;
  INotifyProps: INotifyProps;
  ICheckProps: ICheckProps;
  IDeleteAnonymousProps: IDeleteAnonymousProps;
  ITelegramBootstrapProps: ITelegramBootstrapProps;
  ITelegramSyncMembershipProps: ITelegramSyncMembershipProps;

  IEcommerceModuleProductCheckoutProps: IEcommerceModuleProductCheckoutProps;
  IEcommerceModuleOrderCreateProps: IEcommerceModuleOrderCreateProps;
  IEcommerceModuleOrderSelectionProps: IEcommerceModuleOrderSelectionProps;
  IEcommerceModuleOrderRepeatProps: IEcommerceModuleOrderRepeatProps;
  IEcommerceModuleOrderSupportProps: IEcommerceModuleOrderSupportProps;
  IEcommerceModuleOrderUpdateProps: IEcommerceModuleOrderUpdateProps;
  IEcommerceModuleOrderDeleteProps: IEcommerceModuleOrderDeleteProps;
  IEcommerceModuleOrderCheckoutProps: IEcommerceModuleOrderCheckoutProps;
  IEcommerceModuleOrderTotalProps: IEcommerceModuleOrderTotalProps;
  IEcommerceModuleOrderQuantityProps: IEcommerceModuleOrderQuantityProps;
  IEcommerceModuleOrderIdCheckoutProps: IEcommerceModuleOrderIdCheckoutProps;
  IEcommerceModuleOrderListProps: IEcommerceModuleOrderListProps;
  IEcommerceModuleOrdersToProductsListProps: IEcommerceModuleOrdersToProductsListProps;

  IIdentityFindProps: IIdentityFindProps;
  IIdentityUpdateProps: IIdentityUpdateProps;
  IIdentityCreateProps: IIdentityCreateProps;
  IIdentityDeleteProps: IIdentityDeleteProps;

  IAuthenticationMeProps: IAuthenticationMeProps;
  IAuthenticationInitProps: IAuthenticationInitProps;
  IAuthenticationEthereumVirtualMachineProps: IAuthenticationEthereumVirtualMachineProps;
  IAuthenticationEthereumVirtualMachineNonceProps: IAuthenticationEthereumVirtualMachineNonceProps;
  IAuthenticationEmailAndPasswordAuthenticationProps: IAuthenticationEmailAndPasswordAuthenticationProps;
  IAuthenticationEmailAndPasswordRegistrationProps: IAuthenticationEmailAndPasswordRegistrationProps;
  IAuthenticationEmailAndPasswordRegistrationCodeProps: IAuthenticationEmailAndPasswordRegistrationCodeProps;
  IAuthenticationEmailAndPasswordForgotPasswordProps: IAuthenticationEmailAndPasswordForgotPasswordProps;
  IAuthenticationEmailAndPasswordResetPasswordProps: IAuthenticationEmailAndPasswordResetPasswordProps;
  IAuthenticationLogoutProps: IAuthenticationLogoutProps;
  IAuthenticationRefreshProps: IAuthenticationRefreshProps;
  IAuthenticationIsAuthorizedProps: IAuthenticationIsAuthorizedProps;
  IAuthenticationOAuthStartProps: IAuthenticationOAuthStartProps;
  IAuthenticationOAuthCallbackProps: IAuthenticationOAuthCallbackProps;
  IAuthenticationOAuthExchangeProps: IAuthenticationOAuthExchangeProps;

  ICrmModuleFromRequestCreateProps: ICrmModuleFromRequestCreateProps;

  ISocialModuleProfileFindByIdChatFindProps: ISocialModuleProfileFindByIdChatFindProps;
  ISocialModuleProfileFindByIdChatCreateProps: ISocialModuleProfileFindByIdChatCreateProps;
  ISocialModuleProfileFindByIdChatFindByIdProps: ISocialModuleProfileFindByIdChatFindByIdProps;
  ISocialModuleProfileFindByIdChatFindByIdMessageFindProps: ISocialModuleProfileFindByIdChatFindByIdMessageFindProps;
  ISocialModuleProfileFindByIdChatFindByIdMessageCreateProps: ISocialModuleProfileFindByIdChatFindByIdMessageCreateProps;
  ISocialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageFindProps: ISocialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageFindProps;
  ISocialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreateProps: ISocialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreateProps;
  ISocialModuleProfileFindByIdChatFindByIdMessageDeleteProps: ISocialModuleProfileFindByIdChatFindByIdMessageDeleteProps;
  ISocialModuleProfileFindByIdChatFindByIdMessageUpdateProps: ISocialModuleProfileFindByIdChatFindByIdMessageUpdateProps;
  ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFindProps: ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFindProps;
  ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteFindProps: ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteFindProps;
  ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteUpdateProps: ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteUpdateProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdUpdateProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdUpdateProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdAvatarUpdateProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdAvatarUpdateProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillFindProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillFindProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillCreateProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillCreateProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUpdateProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUpdateProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillAvailableProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillAvailableProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillLinkProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillLinkProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUnlinkProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUnlinkProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceCreateProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceCreateProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdUpdateProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdUpdateProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdReindexProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdReindexProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdDeleteProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdDeleteProps;
  ISocialModuleProfileFindByIdKnowledgeSourceFindProps: ISocialModuleProfileFindByIdKnowledgeSourceFindProps;
  ISocialModuleProfileFindByIdMcpServerFindProps: ISocialModuleProfileFindByIdMcpServerFindProps;
  ISocialModuleProfileFindByIdKnowledgeSourceCreateProps: ISocialModuleProfileFindByIdKnowledgeSourceCreateProps;
  ISocialModuleProfileFindByIdKnowledgeSourceFindByIdUpdateProps: ISocialModuleProfileFindByIdKnowledgeSourceFindByIdUpdateProps;
  ISocialModuleProfileFindByIdKnowledgeSourceFindByIdReindexProps: ISocialModuleProfileFindByIdKnowledgeSourceFindByIdReindexProps;
  ISocialModuleProfileFindByIdKnowledgeSourceFindByIdDeleteProps: ISocialModuleProfileFindByIdKnowledgeSourceFindByIdDeleteProps;
  ISocialModuleProfileFindByIdChatFindByIdDeleteProps: ISocialModuleProfileFindByIdChatFindByIdDeleteProps;
  ISocialModuleProfileFindByIdChatFindByIdActionCreateProps: ISocialModuleProfileFindByIdChatFindByIdActionCreateProps;
  ISocialModuleProfileFindByIdChatFindByIdActionFindProps: ISocialModuleProfileFindByIdChatFindByIdActionFindProps;
  ISocialModuleChatCreateProps: ISocialModuleChatCreateProps;
  ISocialModuleChatFindByIdUpdateProps: ISocialModuleChatFindByIdUpdateProps;
  ISocialModuleChatFindByIdThreadFindProps: ISocialModuleChatFindByIdThreadFindProps;
  ISocialModuleChatFindByIdThreadCreateProps: ISocialModuleChatFindByIdThreadCreateProps;
  ISocialModuleChatFindByIdThreadUpdateProps: ISocialModuleChatFindByIdThreadUpdateProps;
  ISocialModuleChatFindByIdThreadDeleteProps: ISocialModuleChatFindByIdThreadDeleteProps;
  ISocialModuleChatFindByIdThreadMarkReadProps: ISocialModuleChatFindByIdThreadMarkReadProps;
  ISocialModuleChatFindByIdThreadPresenceProps: ISocialModuleChatFindByIdThreadPresenceProps;
  ISocialModuleChatFindByIdThreadTypingProps: ISocialModuleChatFindByIdThreadTypingProps;
  ISocialModuleChatFindByIdProfileCreateProps: ISocialModuleChatFindByIdProfileCreateProps;
  ISocialModuleChatFindByIdProfileSearchProps: ISocialModuleChatFindByIdProfileSearchProps;
  ISocialModuleChatFindByIdAgentSubjectSearchProps: ISocialModuleChatFindByIdAgentSubjectSearchProps;
  ISocialModuleChatFindByIdProfileDeleteProps: ISocialModuleChatFindByIdProfileDeleteProps;
};

export type IResult = {
  IProviderConnectionsResult: import("./provider-connections").IResult;
  IChangeProviderConnectionResult: import("./provider-connections").IChangeResult;
  IOrderPaymentProviderResult: IOrderPaymentProviderResult;
  IOrderPaymentCheckResult: IOrderPaymentCheckResult;
  IOrderPaymentWebhookResult: IOrderPaymentWebhookResult;
  IEcommerceModuleCatalogMutationResult: IEcommerceModuleCatalogMutationResult;
  IEcommerceModuleCatalogContextResult: IEcommerceModuleCatalogContextResult;
  IEcommerceModuleOfferCreateResult: IEcommerceModuleOfferCreateResult;
  IEcommerceModuleCatalogAttributeSetResult: IEcommerceModuleCatalogAttributeSetResult;
  ICreatePublicReadPermissionResult: ICreatePublicReadPermissionResult;
  IPermissionDefaultsResult: IPermissionDefaultsResult;
  IDiagnosticEventsResult: IDiagnosticPage;
  IDiagnosticSummaryResult: IDiagnosticSummary;
  IDiagnosticEventResult: IDiagnosticDetail;
  IHostCacheRevalidateResult: IHostCacheRevalidateResult;
  IBlogArticlePrivateFilesResult: IArticlePrivateFiles;
  IBlogArticlePrivateFileChangeResult: IArticlePrivateFiles;
  IBlogModuleArticleCreateResult: IBlogModuleArticleCreateResult;
  IEcommerceModuleOrderFreezeSubscriptionPeriodResult: IEcommerceModuleOrderFreezeSubscriptionPeriodResult;
  IBillingModuleBalanceResult: IBillingModuleBalanceResult;
  IIdentityChangeEmailRequestResult: IIdentityChangeEmailRequestResult;
  IIdentityChangeEmailVerifyResult: IIdentityChangeEmailVerifyResult;
  ISocialModuleProfileFindByIdAvatarFindResult: ISocialModuleProfileFindByIdAvatarFindResult;
  ISocialModuleProfileFindByIdAvatarUpdateResult: ISocialModuleProfileFindByIdAvatarUpdateResult;
  ISocialModuleProfileFindByIdUpdateResult: ISocialModuleProfileFindByIdUpdateResult;
  ISocialModuleProfileFindResult: ISocialModuleProfileFindResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesUpdateResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesUpdateResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesFindResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesFindResult;
  INotifyResult: INotifyResult;
  ICheckResult: ICheckResult;
  IDeleteAnonymousResult: IDeleteAnonymousResult;
  ITelegramBootstrapResult: ITelegramBootstrapResult;
  ITelegramSyncMembershipResult: ITelegramSyncMembershipResult;

  IEcommerceModuleProductCheckoutResult: IEcommerceModuleProductCheckoutResult;
  IEcommerceModuleOrderCreateResult: IEcommerceModuleOrderCreateResult;
  IEcommerceModuleOrderSelectionResult: IEcommerceModuleOrderSelectionResult;
  IEcommerceModuleOrderRepeatResult: IEcommerceModuleOrderRepeatResult;
  IEcommerceModuleOrderSupportResult: IEcommerceModuleOrderSupportResult;
  IEcommerceModuleOrderUpdateResult: IEcommerceModuleOrderUpdateResult;
  IEcommerceModuleOrderDeleteResult: IEcommerceModuleOrderDeleteResult;
  IEcommerceModuleOrderCheckoutResult: IEcommerceModuleOrderCheckoutResult;
  IEcommerceModuleOrderTotalResult: IEcommerceModuleOrderTotalResult;
  IEcommerceModuleOrderQuantityResult: IEcommerceModuleOrderQuantityResult;
  IEcommerceModuleOrderIdCheckoutResult: IEcommerceModuleOrderIdCheckoutResult;
  IEcommerceModuleOrderListResult: IEcommerceModuleOrderListResult;
  IEcommerceModuleOrdersToProductsListResult: IEcommerceModuleOrdersToProductsListResult;

  IIdentityFindResult: IIdentityFindResult;
  IIdentityUpdateResult: IIdentityUpdateResult;
  IIdentityCreateResult: IIdentityCreateResult;
  IIdentityDeleteResult: IIdentityDeleteResult;

  IAuthenticationMeResult: IAuthenticationMeResult;
  IAuthenticationInitResult: IAuthenticationInitResult;
  IAuthenticationEthereumVirtualMachineResult: IAuthenticationEthereumVirtualMachineResult;
  IAuthenticationEthereumVirtualMachineNonceResult: IAuthenticationEthereumVirtualMachineNonceResult;
  IAuthenticationEmailAndPasswordAuthenticationResult: IAuthenticationEmailAndPasswordAuthenticationResult;
  IAuthenticationEmailAndPasswordRegistrationResult: IAuthenticationEmailAndPasswordRegistrationResult;
  IAuthenticationEmailAndPasswordRegistrationCodeResult: IAuthenticationEmailAndPasswordRegistrationCodeResult;
  IAuthenticationEmailAndPasswordForgotPasswordResult: IAuthenticationEmailAndPasswordForgotPasswordResult;
  IAuthenticationEmailAndPasswordResetPasswordResult: IAuthenticationEmailAndPasswordResetPasswordResult;
  IAuthenticationLogoutResult: IAuthenticationLogoutResult;
  IAuthenticationRefreshResult: IAuthenticationRefreshResult;
  IAuthenticationIsAuthorizedResult: IAuthenticationIsAuthorizedResult;
  IAuthenticationOAuthStartResult: IAuthenticationOAuthStartResult;
  IAuthenticationOAuthCallbackResult: IAuthenticationOAuthCallbackResult;
  IAuthenticationOAuthExchangeResult: IAuthenticationOAuthExchangeResult;

  ICrmModuleFromRequestCreateResult: ICrmModuleFromRequestCreateResult;

  ISocialModuleProfileFindByIdChatFindResult: ISocialModuleProfileFindByIdChatFindResult;
  ISocialModuleProfileFindByIdChatCreateResult: ISocialModuleProfileFindByIdChatCreateResult;
  ISocialModuleProfileFindByIdChatFindByIdResult: ISocialModuleProfileFindByIdChatFindByIdResult;
  ISocialModuleProfileFindByIdChatFindByIdMessageFindResult: ISocialModuleProfileFindByIdChatFindByIdMessageFindResult;
  ISocialModuleProfileFindByIdChatFindByIdMessageCreateResult: ISocialModuleProfileFindByIdChatFindByIdMessageCreateResult;
  ISocialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageFindResult: ISocialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageFindResult;
  ISocialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreateResult: ISocialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreateResult;
  ISocialModuleProfileFindByIdChatFindByIdMessageDeleteResult: ISocialModuleProfileFindByIdChatFindByIdMessageDeleteResult;
  ISocialModuleProfileFindByIdChatFindByIdMessageUpdateResult: ISocialModuleProfileFindByIdChatFindByIdMessageUpdateResult;
  ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFindResult: ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFindResult;
  ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteFindResult: ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteFindResult;
  ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteUpdateResult: ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteUpdateResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdUpdateResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdUpdateResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdAvatarUpdateResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdAvatarUpdateResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillFindResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillFindResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillCreateResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillCreateResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUpdateResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUpdateResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillAvailableResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillAvailableResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillLinkResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillLinkResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUnlinkResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUnlinkResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceCreateResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceCreateResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdUpdateResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdUpdateResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdReindexResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdReindexResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdDeleteResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdDeleteResult;
  ISocialModuleProfileFindByIdKnowledgeSourceFindResult: ISocialModuleProfileFindByIdKnowledgeSourceFindResult;
  ISocialModuleProfileFindByIdMcpServerFindResult: ISocialModuleProfileFindByIdMcpServerFindResult;
  ISocialModuleProfileFindByIdKnowledgeSourceCreateResult: ISocialModuleProfileFindByIdKnowledgeSourceCreateResult;
  ISocialModuleProfileFindByIdKnowledgeSourceFindByIdUpdateResult: ISocialModuleProfileFindByIdKnowledgeSourceFindByIdUpdateResult;
  ISocialModuleProfileFindByIdKnowledgeSourceFindByIdReindexResult: ISocialModuleProfileFindByIdKnowledgeSourceFindByIdReindexResult;
  ISocialModuleProfileFindByIdKnowledgeSourceFindByIdDeleteResult: ISocialModuleProfileFindByIdKnowledgeSourceFindByIdDeleteResult;
  ISocialModuleProfileFindByIdChatFindByIdDeleteResult: ISocialModuleProfileFindByIdChatFindByIdDeleteResult;
  ISocialModuleProfileFindByIdChatFindByIdActionCreateResult: ISocialModuleProfileFindByIdChatFindByIdActionCreateResult;
  ISocialModuleProfileFindByIdChatFindByIdActionFindResult: ISocialModuleProfileFindByIdChatFindByIdActionFindResult;
  ISocialModuleChatCreateResult: ISocialModuleChatCreateResult;
  ISocialModuleChatFindByIdUpdateResult: ISocialModuleChatFindByIdUpdateResult;
  ISocialModuleChatFindByIdThreadFindResult: ISocialModuleChatFindByIdThreadFindResult;
  ISocialModuleChatFindByIdThreadCreateResult: ISocialModuleChatFindByIdThreadCreateResult;
  ISocialModuleChatFindByIdThreadUpdateResult: ISocialModuleChatFindByIdThreadUpdateResult;
  ISocialModuleChatFindByIdThreadDeleteResult: ISocialModuleChatFindByIdThreadDeleteResult;
  ISocialModuleChatFindByIdThreadMarkReadResult: ISocialModuleChatFindByIdThreadMarkReadResult;
  ISocialModuleChatFindByIdThreadPresenceResult: ISocialModuleChatFindByIdThreadPresenceResult;
  ISocialModuleChatFindByIdThreadTypingResult: ISocialModuleChatFindByIdThreadTypingResult;
  ISocialModuleChatFindByIdProfileCreateResult: ISocialModuleChatFindByIdProfileCreateResult;
  ISocialModuleChatFindByIdProfileSearchResult: ISocialModuleChatFindByIdProfileSearchResult;
  ISocialModuleChatFindByIdAgentSubjectSearchResult: ISocialModuleChatFindByIdAgentSubjectSearchResult;
  ISocialModuleChatFindByIdProfileDeleteResult: ISocialModuleChatFindByIdProfileDeleteResult;
};

export const api = {
  ...authorPublications,
  customerWorkTelegramCheckout,
  customerWork,
  customerWorkAvailability,
  customerWorkForOrder,
  customerWorkForThread,
  customerWorkAttachment,
  changeCustomerWork,
  storefrontConversations,
  changeStorefrontConversation,
  orderWork,
  protectedFileContent,
  protectedFileContentHeaders,
  privateMediaResponse,
  queueWorkKnowledgeIndex: executionApi.queueKnowledgeIndex,
  socialModuleProfileChatCoverContent,
  crmWorkspace,
  providerConnections,
  providerAssociationSettings,
  changeProviderConnection,
  walletAccounts,
  walletCommand,
  ecommerceModuleOrderPaymentProvider,
  ecommerceModuleOrderPaymentCheck,
  ecommerceModuleOrderPaymentWebhook,
  storeCatalogDirectories,
  storeProducts,
  ecommerceModuleCatalogMutation,
  ecommerceModuleCatalogContext,
  ecommerceModuleOfferCreate,
  ecommerceModuleCatalogAttributeSet,
  createPublicReadPermission,
  permissionDefaults,
  diagnosticEvent,
  diagnosticEvents,
  diagnosticSummary,
  hostCacheRevalidate,
  blogArticlePrivateFiles,
  blogArticlePrivateFileChange,
  blogModuleArticleCreate,
  ecommerceModuleOrderFreezeSubscriptionPeriod,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesUpdate,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesFind,
  ...factory<IModel>({
    route,
    host: serverHost,
    options,
    params: query,
  }),

  notify,
  check,
  deleteAnonymous,
  telegramStorefront,
  telegramBootstrap,
  telegramSyncMembership,

  ecommerceModuleProductCheckout,
  ecommerceModuleOrderCreate,
  ecommerceModuleOrderSelection,
  ecommerceModuleOrderRepeat,
  ecommerceModuleOrderSupport,
  ecommerceModuleOrderUpdate,
  ecommerceModuleOrderDelete,
  ecommerceModuleOrderCheckout,
  ecommerceModuleOrderTotal,
  ecommerceModuleOrderQuantity,
  ecommerceModuleOrderIdCheckout,
  ecommerceModuleOrderList,
  ecommerceModuleOrdersToProductsList,

  identityFind,
  identityUpdate,
  identityCreate,
  identityDelete,

  authenticationMe,
  authenticationInit,
  authenticationEthereumVirtualMachine,
  authenticationEthereumVirtualMachineNonce,
  authenticationEmailAndPasswordAuthentication,
  authenticationEmailAndPasswordRegistration,
  authenticationEmailAndPasswordRegistrationCode,
  authenticationEmailAndPasswordForgotPassword,
  authenticationEmailAndPasswordResetPassword,
  authenticationLogout,
  authenticationRefresh,
  authenticationIsAuthorized,
  authenticationOAuthStart,
  authenticationOAuthCallback,
  authenticationOAuthExchange,

  crmModuleFromRequestCreate,

  socialModuleProfileFindByIdChatFind,
  socialModuleProfileFindByIdChatCreate,
  socialModuleProfileFindByIdChatFindById,
  socialModuleProfileFindByIdChatFindByIdMessageFind,
  socialModuleProfileFindByIdChatFindByIdMessageCreate,
  socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageFind,
  socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate,
  socialModuleProfileFindByIdChatFindByIdMessageDelete,
  socialModuleProfileFindByIdChatFindByIdMessageUpdate,
  socialModuleProfileFindByIdChatFindByIdOpenrouterModelFind,
  socialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteFind,
  socialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteUpdate,
  socialModuleProfileFindByIdChatFindByIdProfileFind,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdUpdate,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdAvatarUpdate,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillFind,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillCreate,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUpdate,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillAvailable,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillLink,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUnlink,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFind,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceCreate,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdUpdate,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdReindex,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdDelete,
  socialModuleProfileFindByIdKnowledgeSourceFind,
  socialModuleProfileFindByIdMcpServerFind,
  socialModuleProfileFindByIdKnowledgeSourceCreate,
  socialModuleProfileFindByIdKnowledgeSourceFindByIdUpdate,
  socialModuleProfileFindByIdKnowledgeSourceFindByIdReindex,
  socialModuleProfileFindByIdKnowledgeSourceFindByIdDelete,
  socialModuleProfileFindByIdChatFindByIdDelete,
  socialModuleProfileFindByIdChatFindByIdActionCreate,
  socialModuleProfileFindByIdChatFindByIdActionFind,
  billingModuleBalance,
  socialModuleProfileFind,
  identityChangeEmailRequest,
  identityChangeEmailVerify,
  socialModuleProfileFindByIdUpdate,
  socialModuleProfileFindByIdAvatarFind,
  socialModuleProfileFindByIdAvatarUpdate,
  socialModuleChatCreate,
  socialModuleChatFindByIdUpdate,
  socialModuleChatFindByIdThreadFind,
  socialModuleChatFindByIdThreadCreate,
  socialModuleChatFindByIdThreadUpdate,
  socialModuleChatFindByIdThreadDelete,
  socialModuleChatFindByIdThreadMarkRead,
  socialModuleChatFindByIdThreadPresence,
  socialModuleChatFindByIdThreadTyping,
  socialModuleChatFindByIdProfileCreate,
  socialModuleChatFindByIdProfileSearch,
  socialModuleChatFindByIdAgentSubjectSearch,
  socialModuleChatFindByIdProfileDelete,
};
