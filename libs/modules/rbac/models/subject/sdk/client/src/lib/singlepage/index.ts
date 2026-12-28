"use client";
import * as authorPublications from "./blog-module/publications";
import {
  customerWork,
  customerWorkAvailability,
  customerWorkForOrder,
  customerWorkForThread,
  customerWorkAttachment,
  askCustomerWork,
  addCustomerWork,
  openCustomerCartDiscussion,
  enterCustomerOrderDiscussion,
  beginCustomerCheckout,
  answerCustomerCheckout,
  confirmCustomerCart,
  sendCustomerWorkMessage,
  requestCustomerHandoff,
  approveCustomerBudget,
  rememberCustomerWork,
  forgetCustomerWork,
  updateCustomerWorkNote,
} from "./ecommerce-module/customer-work";
import {
  storefrontConversations,
  storefrontDialog,
  storefrontOpenConsultation,
  storefrontOrderProduct,
  storefrontOrderRecommendation,
  storefrontDialogOrder,
  storefrontResume,
  storefrontExit,
} from "./ecommerce-module/storefront";
import { socialModuleProfileChatCoverContent } from "./social-module/profile/find-by-id/chat/find-by-id/cover";
import {
  protectedFileContent,
  protectedFileContentHeaders,
} from "./protected-file";
import { privateMediaDownload, privateMediaMetadata } from "./private-media";
export { privateMediaPath, type TPrivateMediaTarget } from "./private-media";
import { queueWorkKnowledgeIndex } from "./work-knowledge-index";
import { orderWork } from "./ecommerce-module/order/work";
import {
  action as ecommerceModuleStoreFind,
  type IProps as IEcommerceModuleStoreFindProps,
  type IResult as IEcommerceModuleStoreFindResult,
} from "./ecommerce-module/store/find";
import {
  action as ecommerceModuleStoreFindById,
  type IProps as IEcommerceModuleStoreFindByIdProps,
  type IResult as IEcommerceModuleStoreFindByIdResult,
} from "./ecommerce-module/store/find-by-id";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleTaskOptions,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleTaskOptionsProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleTaskOptionsResult,
} from "./ecommerce-module/store/id/crm-module/task-options";
import {
  action as ecommerceModuleStoreFindByIdOverview,
  type IProps as IEcommerceModuleStoreFindByIdOverviewProps,
  type IResult as IEcommerceModuleStoreFindByIdOverviewResult,
} from "./ecommerce-module/store/id/overview";
import {
  action as ecommerceModuleStoreFindByIdOrderFind,
  type IProps as IEcommerceModuleStoreFindByIdOrderFindProps,
  type IResult as IEcommerceModuleStoreFindByIdOrderFindResult,
} from "./ecommerce-module/store/id/order/find";
import {
  action as ecommerceModuleStoreFindByIdOrderFindById,
  type IProps as IEcommerceModuleStoreFindByIdOrderFindByIdProps,
  type IResult as IEcommerceModuleStoreFindByIdOrderFindByIdResult,
} from "./ecommerce-module/store/id/order/find-by-id";
import {
  action as ecommerceModuleStoreFindByIdCustomerFind,
  type IProps as IEcommerceModuleStoreFindByIdCustomerFindProps,
  type IResult as IEcommerceModuleStoreFindByIdCustomerFindResult,
} from "./ecommerce-module/store/id/customer/find";
import {
  action as ecommerceModuleStoreFindByIdCustomerFindById,
  type IProps as IEcommerceModuleStoreFindByIdCustomerFindByIdProps,
  type IResult as IEcommerceModuleStoreFindByIdCustomerFindByIdResult,
} from "./ecommerce-module/store/id/customer/find-by-id";
import {
  action as ecommerceModuleStoreFindByIdEmployeeFind,
  type IProps as IEcommerceModuleStoreFindByIdEmployeeFindProps,
  type IResult as IEcommerceModuleStoreFindByIdEmployeeFindResult,
} from "./ecommerce-module/store/id/employee/find";
import {
  action as ecommerceModuleStoreFindByIdEmployeeFindById,
  type IProps as IEcommerceModuleStoreFindByIdEmployeeFindByIdProps,
  type IResult as IEcommerceModuleStoreFindByIdEmployeeFindByIdResult,
} from "./ecommerce-module/store/id/employee/find-by-id";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleFunnelFind,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleFunnelFindProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleFunnelFindResult,
} from "./ecommerce-module/store/id/crm-module/funnel/find";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleFunnelFindBySlugProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleFunnelFindBySlugResult,
} from "./ecommerce-module/store/id/crm-module/funnel/find-by-slug";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleTaskFind,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleTaskFindProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleTaskFindResult,
} from "./ecommerce-module/store/id/crm-module/task/find";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleTaskFindById,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdResult,
} from "./ecommerce-module/store/id/crm-module/task/find-by-id";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleTaskOfferFind,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleTaskOfferFindProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleTaskOfferFindResult,
} from "./ecommerce-module/store/id/crm-module/task-offer/find";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdResult,
} from "./ecommerce-module/store/id/crm-module/task/id/social-module/chat/id/thread/find-by-id";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreateResult,
} from "./ecommerce-module/store/id/crm-module/task/id/social-module/chat/id/thread/id/message/create";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindById,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindByIdProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindByIdResult,
} from "./ecommerce-module/store/id/crm-module/task/id/social-module/chat/id/thread/id/message/id/attachment/find-by-id";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindByIdProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindByIdResult,
} from "./ecommerce-module/store/id/crm-module/task/id/social-module/chat/id/thread/id/artifact/find-by-id";
import {
  action as ecommerceModuleStoreFindByIdEmployeeCreate,
  type IProps as IEcommerceModuleStoreFindByIdEmployeeCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdEmployeeCreateResult,
} from "./ecommerce-module/store/id/employee/create";
import {
  action as ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate,
  type IProps as IEcommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdateProps,
  type IResult as IEcommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdateResult,
} from "./ecommerce-module/store/id/employee/id/work-wallet/update";
import {
  action as ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen,
  type IProps as IEcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpenProps,
  type IResult as IEcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpenResult,
} from "./ecommerce-module/store/id/employee/id/social-module/chat/open";
import {
  action as ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate,
  type IProps as IEcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreateResult,
} from "./ecommerce-module/store/id/employee/id/social-module/thread/create";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoin,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoinProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoinResult,
} from "./ecommerce-module/store/id/crm-module/task/id/social-module/chat/join";
import {
  action as ecommerceModuleStoreFindByIdOrderFindByIdWorkOpen,
  type IProps as IEcommerceModuleStoreFindByIdOrderFindByIdWorkOpenProps,
  type IResult as IEcommerceModuleStoreFindByIdOrderFindByIdWorkOpenResult,
} from "./ecommerce-module/store/id/order/id/work/open";
import {
  action as ecommerceModuleStoreFindByIdOfferFindByIdQuestionCreate,
  type IProps as IEcommerceModuleStoreFindByIdOfferFindByIdQuestionCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdOfferFindByIdQuestionCreateResult,
} from "./ecommerce-module/store/id/offer/id/question/create";
import {
  action as ecommerceModuleStoreFindByIdOfferFindByIdCartAdd,
  type IProps as IEcommerceModuleStoreFindByIdOfferFindByIdCartAddProps,
  type IResult as IEcommerceModuleStoreFindByIdOfferFindByIdCartAddResult,
} from "./ecommerce-module/store/id/offer/id/cart/add";
import {
  action as ecommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreate,
  type IProps as IEcommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreateResult,
} from "./ecommerce-module/store/id/order/id/crm-module/task/id/fulfillment/create";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleFunnelCreate,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleFunnelCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleFunnelCreateResult,
} from "./ecommerce-module/store/id/crm-module/funnel/create";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdate,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdateProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdateResult,
} from "./ecommerce-module/store/id/crm-module/funnel/id/settings/update";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreateResult,
} from "./ecommerce-module/store/id/crm-module/funnel/id/stage/create";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdateProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdateResult,
} from "./ecommerce-module/store/id/crm-module/funnel/id/stage/id/update";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdate,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdateProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdateResult,
} from "./ecommerce-module/store/id/crm-module/funnel/id/stage/id/position/update";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDeleteProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDeleteResult,
} from "./ecommerce-module/store/id/crm-module/funnel/id/stage/id/delete";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreateResult,
} from "./ecommerce-module/store/id/crm-module/task/id/transition/create";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdateProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdateResult,
} from "./ecommerce-module/store/id/crm-module/task/id/assignee/update";
import * as walletOperations from "./wallet-accounts";
import {
  storeAgentProviderConnections,
  connectStoreProvider,
  rotateStoreProvider,
  revokeStoreProvider,
  adminAgentProviderConnections,
  connectAdminProvider,
  rotateAdminProvider,
  revokeAdminProvider,
  providerConnections,
  providerAssociationSettings,
  reconcileStoreProvider,
  fundStoreProvider,
  useSubjectProviderConnection,
  type IProps as IProviderConnectionsProps,
} from "./provider-connections";
import {
  storeCatalogDirectories,
  storeProducts,
  storeCreate as ecommerceModuleCatalogStoreCreate,
  type IStoreCreateProps as IEcommerceModuleCatalogStoreCreateProps,
  storeUpdate as ecommerceModuleCatalogStoreUpdate,
  type IStoreUpdateProps as IEcommerceModuleCatalogStoreUpdateProps,
  storeDelete as ecommerceModuleCatalogStoreDelete,
  type IStoreDeleteProps as IEcommerceModuleCatalogStoreDeleteProps,
  productUpdate as ecommerceModuleCatalogProductUpdate,
  type IProductUpdateProps as IEcommerceModuleCatalogProductUpdateProps,
  productDelete as ecommerceModuleCatalogProductDelete,
  type IProductDeleteProps as IEcommerceModuleCatalogProductDeleteProps,
  createStoreOfferRecord as ecommerceModuleCatalogOfferCreate,
  type ICreateStoreOfferRecordProps as IEcommerceModuleCatalogOfferCreateProps,
  offerUpdate as ecommerceModuleCatalogOfferUpdate,
  type IOfferUpdateProps as IEcommerceModuleCatalogOfferUpdateProps,
  offerDelete as ecommerceModuleCatalogOfferDelete,
  type IOfferDeleteProps as IEcommerceModuleCatalogOfferDeleteProps,
  offerLinkCreate as ecommerceModuleCatalogOfferLinkCreate,
  type IOfferLinkCreateProps as IEcommerceModuleCatalogOfferLinkCreateProps,
  offerLinkUpdate as ecommerceModuleCatalogOfferLinkUpdate,
  type IOfferLinkUpdateProps as IEcommerceModuleCatalogOfferLinkUpdateProps,
  offerLinkDelete as ecommerceModuleCatalogOfferLinkDelete,
  type IOfferLinkDeleteProps as IEcommerceModuleCatalogOfferLinkDeleteProps,
  attributeUpdate as ecommerceModuleCatalogAttributeUpdate,
  type IAttributeUpdateProps as IEcommerceModuleCatalogAttributeUpdateProps,
  attributeDelete as ecommerceModuleCatalogAttributeDelete,
  type IAttributeDeleteProps as IEcommerceModuleCatalogAttributeDeleteProps,
  storeAttributeCreate as ecommerceModuleCatalogStoreAttributeCreate,
  type IStoreAttributeCreateProps as IEcommerceModuleCatalogStoreAttributeCreateProps,
  storeAttributeUpdate as ecommerceModuleCatalogStoreAttributeUpdate,
  type IStoreAttributeUpdateProps as IEcommerceModuleCatalogStoreAttributeUpdateProps,
  storeAttributeDelete as ecommerceModuleCatalogStoreAttributeDelete,
  type IStoreAttributeDeleteProps as IEcommerceModuleCatalogStoreAttributeDeleteProps,
  productAttributeCreate as ecommerceModuleCatalogProductAttributeCreate,
  type IProductAttributeCreateProps as IEcommerceModuleCatalogProductAttributeCreateProps,
  productAttributeUpdate as ecommerceModuleCatalogProductAttributeUpdate,
  type IProductAttributeUpdateProps as IEcommerceModuleCatalogProductAttributeUpdateProps,
  productAttributeDelete as ecommerceModuleCatalogProductAttributeDelete,
  type IProductAttributeDeleteProps as IEcommerceModuleCatalogProductAttributeDeleteProps,
  offerAttributeCreate as ecommerceModuleCatalogOfferAttributeCreate,
  type IOfferAttributeCreateProps as IEcommerceModuleCatalogOfferAttributeCreateProps,
  offerAttributeUpdate as ecommerceModuleCatalogOfferAttributeUpdate,
  type IOfferAttributeUpdateProps as IEcommerceModuleCatalogOfferAttributeUpdateProps,
  offerAttributeDelete as ecommerceModuleCatalogOfferAttributeDelete,
  type IOfferAttributeDeleteProps as IEcommerceModuleCatalogOfferAttributeDeleteProps,
  attributeKeyLinkCreate as ecommerceModuleCatalogAttributeKeyLinkCreate,
  type IAttributeKeyLinkCreateProps as IEcommerceModuleCatalogAttributeKeyLinkCreateProps,
  attributeKeyLinkUpdate as ecommerceModuleCatalogAttributeKeyLinkUpdate,
  type IAttributeKeyLinkUpdateProps as IEcommerceModuleCatalogAttributeKeyLinkUpdateProps,
  attributeKeyLinkDelete as ecommerceModuleCatalogAttributeKeyLinkDelete,
  type IAttributeKeyLinkDeleteProps as IEcommerceModuleCatalogAttributeKeyLinkDeleteProps,
  attributeCurrencyCreate as ecommerceModuleCatalogAttributeCurrencyCreate,
  type IAttributeCurrencyCreateProps as IEcommerceModuleCatalogAttributeCurrencyCreateProps,
  attributeCurrencyUpdate as ecommerceModuleCatalogAttributeCurrencyUpdate,
  type IAttributeCurrencyUpdateProps as IEcommerceModuleCatalogAttributeCurrencyUpdateProps,
  attributeCurrencyDelete as ecommerceModuleCatalogAttributeCurrencyDelete,
  type IAttributeCurrencyDeleteProps as IEcommerceModuleCatalogAttributeCurrencyDeleteProps,
  context as ecommerceModuleCatalogContext,
  type IContextProps as IEcommerceModuleCatalogContextProps,
  offerCreate as ecommerceModuleOfferCreate,
  attributeSet as ecommerceModuleCatalogAttributeSet,
  type IOfferCreateProps as IEcommerceModuleOfferCreateProps,
  type IAttributeSetProps as IEcommerceModuleCatalogAttributeSetProps,
} from "./ecommerce-module/catalog";

import {
  action as blogModuleArticleCreate,
  type IProps as IBlogModuleArticleCreateProps,
  type IResult as IBlogModuleArticleCreateResult,
} from "./blog-module/article/create";
import { blogArticleWidgetContent } from "./blog-module/article/widget-content";
import {
  privateFiles as blogArticlePrivateFiles,
  changePrivateFile as blogArticlePrivateFileChange,
  type IProps as IBlogArticlePrivateFilesProps,
  type IResult as IBlogArticlePrivateFilesResult,
  type IChangeProps as IBlogArticlePrivateFileChangeProps,
  type IChangeResult as IBlogArticlePrivateFileChangeResult,
} from "./blog-module/article/private-files";
import {
  request as identityChangeEmailRequest,
  verify as identityChangeEmailVerify,
} from "./identity/change-email";
import {
  action as socialModuleProfileFindByIdAvatarFind,
  type IProps as ISocialModuleProfileFindByIdAvatarFindProps,
  type IResult as ISocialModuleProfileFindByIdAvatarFindResult,
} from "./social-module/profile/find-by-id/avatar/find";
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

import {
  IModel,
  route,
  clientHost,
  query,
  options,
} from "@sps/rbac/models/subject/sdk/model";
import { factory, queryClient } from "@sps/shared-frontend-client-api";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";

import {
  action as authenticationInit,
  type IProps as IAuthenticationInitProps,
  type IResult as IAuthenticationInitResult,
} from "./authentication/init";
import {
  action as authenticationMe,
  type IProps as IAuthenticationMeProps,
  type IResult as IAuthenticationMeResult,
} from "./authentication/me";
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
  action as authenticationRefresh,
  type IProps as IAuthenticationRefreshProps,
  type IResult as IAuthenticationRefreshResult,
} from "./authentication/refresh";
export {
  AUTHENTICATION_STORAGE_EVENT,
  clearAuthenticationTokens,
  persistAuthenticationTokens,
  readAuthenticationTokens,
  removeLegacyAuthenticationStorage,
} from "./authentication/persist-authentication-tokens";
import {
  action as authenticationEmailAndPasswordForgotPassword,
  type IProps as IAuthenticationEmailAndPasswordForgotPasswordProps,
  type IResult as IAuthenticationEmailAndPasswordForgotPasswordResult,
} from "./authentication/email-and-password/forgot-password";
import {
  action as authenticationLogout,
  type IProps as IAuthenticationLogoutProps,
  type IResult as IAuthenticationLogoutResult,
} from "./authentication/logout";
import {
  action as authenticationIsAuthorized,
  type IProps as IAuthenticationIsAuthorizedProps,
  type IResult as IAuthenticationIsAuthorizedResult,
} from "./authentication/is-authorized";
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
  action as authenticationEmailAndPasswordResetPassword,
  type IProps as IAuthenticationEmailAndPasswordResetPasswordProps,
  type IResult as IAuthenticationEmailAndPasswordResetPasswordResult,
} from "./authentication/email-and-password/reset-password";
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
  action as ecommerceModuleOrderTotal,
  type IProps as IEcommerceModuleOrderTotalProps,
  type IResult as IEcommerceModuleOrderTotalResult,
} from "./ecommerce-module/order/total";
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
  action as ecommerceModuleOrderQuantity,
  type IProps as IEcommerceModuleOrderQuantityProps,
  type IResult as IEcommerceModuleOrderQuantityResult,
} from "./ecommerce-module/order/quantity";
import {
  action as ecommerceModuleOrderUpdate,
  type IProps as IEcommerceModuleOrderUpdateProps,
  type IResult as IEcommerceModuleOrderUpdateResult,
} from "./ecommerce-module/order/id/update";
import {
  action as ecommerceModuleOrderCheckout,
  type IProps as IEcommerceModuleOrderCheckoutProps,
  type IResult as IEcommerceModuleOrderCheckoutResult,
} from "./ecommerce-module/order/checkout";
import {
  action as ecommerceModuleOrderDelete,
  type IProps as IEcommerceModuleOrderDeleteProps,
  type IResult as IEcommerceModuleOrderDeleteResult,
} from "./ecommerce-module/order/id/delete";

import {
  action as identityUpdate,
  type IProps as IIdentityUpdateProps,
  type IResult as IIdentityUpdateResult,
} from "./identity/update";
import {
  action as identityFind,
  type IProps as IIdentityFindProps,
  type IResult as IIdentityFindResult,
} from "./identity/find";
import {
  action as identityDelete,
  type IProps as IIdentityDeleteProps,
  type IResult as IIdentityDeleteResult,
} from "./identity/delete";
import {
  action as identityCreate,
  type IProps as IIdentityCreateProps,
  type IResult as IIdentityCreateResult,
} from "./identity/create";

import {
  action as crmModuleFromRequestCreate,
  type IProps as ICrmModuleFromRequestCreateProps,
  type IResult as ICrmModuleFromRequestCreateResult,
} from "./crm-module/from/request/create";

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
  type IFindProps as ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteFindProps,
  type IUpdateProps as ISocialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteUpdateProps,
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
  type IResult as IHostCacheRevalidateResult,
} from "./host-cache/revalidate";

export type IProps = {
  IEcommerceModuleStoreFindProps: IEcommerceModuleStoreFindProps;
  IEcommerceModuleStoreFindByIdProps: IEcommerceModuleStoreFindByIdProps;
  IEcommerceModuleStoreFindByIdCrmModuleTaskOptionsProps: IEcommerceModuleStoreFindByIdCrmModuleTaskOptionsProps;
  IEcommerceModuleStoreFindByIdOverviewProps: IEcommerceModuleStoreFindByIdOverviewProps;
  IEcommerceModuleStoreFindByIdOrderFindProps: IEcommerceModuleStoreFindByIdOrderFindProps;
  IEcommerceModuleStoreFindByIdOrderFindByIdProps: IEcommerceModuleStoreFindByIdOrderFindByIdProps;
  IEcommerceModuleStoreFindByIdCustomerFindProps: IEcommerceModuleStoreFindByIdCustomerFindProps;
  IEcommerceModuleStoreFindByIdCustomerFindByIdProps: IEcommerceModuleStoreFindByIdCustomerFindByIdProps;
  IEcommerceModuleStoreFindByIdEmployeeFindProps: IEcommerceModuleStoreFindByIdEmployeeFindProps;
  IEcommerceModuleStoreFindByIdEmployeeFindByIdProps: IEcommerceModuleStoreFindByIdEmployeeFindByIdProps;
  IEcommerceModuleStoreFindByIdCrmModuleFunnelFindProps: IEcommerceModuleStoreFindByIdCrmModuleFunnelFindProps;
  IEcommerceModuleStoreFindByIdCrmModuleFunnelFindBySlugProps: IEcommerceModuleStoreFindByIdCrmModuleFunnelFindBySlugProps;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindProps: IEcommerceModuleStoreFindByIdCrmModuleTaskFindProps;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdProps: IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdProps;
  IEcommerceModuleStoreFindByIdCrmModuleTaskOfferFindProps: IEcommerceModuleStoreFindByIdCrmModuleTaskOfferFindProps;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdProps: IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdProps;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreateProps: IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreateProps;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindByIdProps: IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindByIdProps;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindByIdProps: IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindByIdProps;
  IEcommerceModuleStoreFindByIdEmployeeCreateProps: IEcommerceModuleStoreFindByIdEmployeeCreateProps;
  IEcommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdateProps: IEcommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdateProps;
  IEcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpenProps: IEcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpenProps;
  IEcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreateProps: IEcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreateProps;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoinProps: IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoinProps;
  IEcommerceModuleStoreFindByIdOrderFindByIdWorkOpenProps: IEcommerceModuleStoreFindByIdOrderFindByIdWorkOpenProps;
  IEcommerceModuleStoreFindByIdOfferFindByIdQuestionCreateProps: IEcommerceModuleStoreFindByIdOfferFindByIdQuestionCreateProps;
  IEcommerceModuleStoreFindByIdOfferFindByIdCartAddProps: IEcommerceModuleStoreFindByIdOfferFindByIdCartAddProps;
  IEcommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreateProps: IEcommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreateProps;
  IEcommerceModuleStoreFindByIdCrmModuleFunnelCreateProps: IEcommerceModuleStoreFindByIdCrmModuleFunnelCreateProps;
  IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdateProps: IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdateProps;
  IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreateProps: IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreateProps;
  IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdateProps: IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdateProps;
  IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdateProps: IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdateProps;
  IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDeleteProps: IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDeleteProps;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreateProps: IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreateProps;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdateProps: IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdateProps;
  ICreatePublicReadPermissionProps: ICreatePublicReadPermissionProps;
  IDiagnosticEventsProps: IDiagnosticQuery | null | undefined;
  IDiagnosticSummaryProps: IDiagnosticQuery | null | undefined;
  IDiagnosticEventProps: string | null | undefined;
  IProviderConnectionsProps: IProviderConnectionsProps;
  IEcommerceModuleCatalogStoreCreateProps: IEcommerceModuleCatalogStoreCreateProps;
  IEcommerceModuleCatalogStoreUpdateProps: IEcommerceModuleCatalogStoreUpdateProps;
  IEcommerceModuleCatalogStoreDeleteProps: IEcommerceModuleCatalogStoreDeleteProps;
  IEcommerceModuleCatalogProductUpdateProps: IEcommerceModuleCatalogProductUpdateProps;
  IEcommerceModuleCatalogProductDeleteProps: IEcommerceModuleCatalogProductDeleteProps;
  IEcommerceModuleCatalogOfferCreateProps: IEcommerceModuleCatalogOfferCreateProps;
  IEcommerceModuleCatalogOfferUpdateProps: IEcommerceModuleCatalogOfferUpdateProps;
  IEcommerceModuleCatalogOfferDeleteProps: IEcommerceModuleCatalogOfferDeleteProps;
  IEcommerceModuleCatalogOfferLinkCreateProps: IEcommerceModuleCatalogOfferLinkCreateProps;
  IEcommerceModuleCatalogOfferLinkUpdateProps: IEcommerceModuleCatalogOfferLinkUpdateProps;
  IEcommerceModuleCatalogOfferLinkDeleteProps: IEcommerceModuleCatalogOfferLinkDeleteProps;
  IEcommerceModuleCatalogAttributeUpdateProps: IEcommerceModuleCatalogAttributeUpdateProps;
  IEcommerceModuleCatalogAttributeDeleteProps: IEcommerceModuleCatalogAttributeDeleteProps;
  IEcommerceModuleCatalogStoreAttributeCreateProps: IEcommerceModuleCatalogStoreAttributeCreateProps;
  IEcommerceModuleCatalogStoreAttributeUpdateProps: IEcommerceModuleCatalogStoreAttributeUpdateProps;
  IEcommerceModuleCatalogStoreAttributeDeleteProps: IEcommerceModuleCatalogStoreAttributeDeleteProps;
  IEcommerceModuleCatalogProductAttributeCreateProps: IEcommerceModuleCatalogProductAttributeCreateProps;
  IEcommerceModuleCatalogProductAttributeUpdateProps: IEcommerceModuleCatalogProductAttributeUpdateProps;
  IEcommerceModuleCatalogProductAttributeDeleteProps: IEcommerceModuleCatalogProductAttributeDeleteProps;
  IEcommerceModuleCatalogOfferAttributeCreateProps: IEcommerceModuleCatalogOfferAttributeCreateProps;
  IEcommerceModuleCatalogOfferAttributeUpdateProps: IEcommerceModuleCatalogOfferAttributeUpdateProps;
  IEcommerceModuleCatalogOfferAttributeDeleteProps: IEcommerceModuleCatalogOfferAttributeDeleteProps;
  IEcommerceModuleCatalogAttributeKeyLinkCreateProps: IEcommerceModuleCatalogAttributeKeyLinkCreateProps;
  IEcommerceModuleCatalogAttributeKeyLinkUpdateProps: IEcommerceModuleCatalogAttributeKeyLinkUpdateProps;
  IEcommerceModuleCatalogAttributeKeyLinkDeleteProps: IEcommerceModuleCatalogAttributeKeyLinkDeleteProps;
  IEcommerceModuleCatalogAttributeCurrencyCreateProps: IEcommerceModuleCatalogAttributeCurrencyCreateProps;
  IEcommerceModuleCatalogAttributeCurrencyUpdateProps: IEcommerceModuleCatalogAttributeCurrencyUpdateProps;
  IEcommerceModuleCatalogAttributeCurrencyDeleteProps: IEcommerceModuleCatalogAttributeCurrencyDeleteProps;
  IEcommerceModuleCatalogContextProps: IEcommerceModuleCatalogContextProps;
  IEcommerceModuleOfferCreateProps: IEcommerceModuleOfferCreateProps;
  IEcommerceModuleCatalogAttributeSetProps: IEcommerceModuleCatalogAttributeSetProps;
  IBlogModuleArticleCreateProps: IBlogModuleArticleCreateProps;
  IBlogArticlePrivateFilesProps: IBlogArticlePrivateFilesProps;
  IBlogArticlePrivateFileChangeProps: IBlogArticlePrivateFileChangeProps;
  IBillingModuleBalanceProps: IBillingModuleBalanceProps;
  ISocialModuleProfileFindByIdAvatarFindProps: ISocialModuleProfileFindByIdAvatarFindProps;
  ISocialModuleProfileFindByIdAvatarUpdateProps: ISocialModuleProfileFindByIdAvatarUpdateProps;
  ISocialModuleProfileFindByIdUpdateProps: ISocialModuleProfileFindByIdUpdateProps;
  ISocialModuleProfileFindProps: ISocialModuleProfileFindProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesUpdateProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesUpdateProps;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesFindProps: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesFindProps;
  IAuthenticationInitProps: IAuthenticationInitProps;
  IAuthenticationMeProps: IAuthenticationMeProps;
  IAuthenticationEthereumVirtualMachineProps: IAuthenticationEthereumVirtualMachineProps;
  IAuthenticationEthereumVirtualMachineNonceProps: IAuthenticationEthereumVirtualMachineNonceProps;
  IAuthenticationEmailAndPasswordAuthenticationProps: IAuthenticationEmailAndPasswordAuthenticationProps;
  IAuthenticationEmailAndPasswordRegistrationProps: IAuthenticationEmailAndPasswordRegistrationProps;
  IAuthenticationEmailAndPasswordRegistrationCodeProps: IAuthenticationEmailAndPasswordRegistrationCodeProps;
  IAuthenticationIsAuthorizedProps: IAuthenticationIsAuthorizedProps;
  IAuthenticationRefreshProps: IAuthenticationRefreshProps;
  IAuthenticationEmailAndPasswordForgotPasswordProps: IAuthenticationEmailAndPasswordForgotPasswordProps;
  IAuthenticationLogoutProps: IAuthenticationLogoutProps;
  IAuthenticationEmailAndPasswordResetPasswordProps: IAuthenticationEmailAndPasswordResetPasswordProps;
  IAuthenticationOAuthStartProps: IAuthenticationOAuthStartProps;
  IAuthenticationOAuthCallbackProps: IAuthenticationOAuthCallbackProps;
  IAuthenticationOAuthExchangeProps: IAuthenticationOAuthExchangeProps;

  IIdentityUpdateProps: IIdentityUpdateProps;
  IIdentityFindProps: IIdentityFindProps;
  IIdentityDeleteProps: IIdentityDeleteProps;
  IIdentityCreateProps: IIdentityCreateProps;

  IEcommerceModuleProductCheckoutProps: IEcommerceModuleProductCheckoutProps;
  IEcommerceModuleOrderCreateProps: IEcommerceModuleOrderCreateProps;
  IEcommerceModuleOrderSelectionProps: IEcommerceModuleOrderSelectionProps;
  IEcommerceModuleOrderRepeatProps: IEcommerceModuleOrderRepeatProps;
  IEcommerceModuleOrderSupportProps: IEcommerceModuleOrderSupportProps;
  IEcommerceModuleOrderUpdateProps: IEcommerceModuleOrderUpdateProps;
  IEcommerceModuleOrderCheckoutProps: IEcommerceModuleOrderCheckoutProps;
  IEcommerceModuleOrderDeleteProps: IEcommerceModuleOrderDeleteProps;
  IEcommerceModuleOrderTotalProps: IEcommerceModuleOrderTotalProps;
  IEcommerceModuleOrderQuantityProps: IEcommerceModuleOrderQuantityProps;
  IEcommerceModuleOrderListProps: IEcommerceModuleOrderListProps;
  IEcommerceModuleOrdersToProductsListProps: IEcommerceModuleOrdersToProductsListProps;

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
  IEcommerceModuleStoreFindResult: IEcommerceModuleStoreFindResult;
  IEcommerceModuleStoreFindByIdResult: IEcommerceModuleStoreFindByIdResult;
  IEcommerceModuleStoreFindByIdCrmModuleTaskOptionsResult: IEcommerceModuleStoreFindByIdCrmModuleTaskOptionsResult;
  IEcommerceModuleStoreFindByIdOverviewResult: IEcommerceModuleStoreFindByIdOverviewResult;
  IEcommerceModuleStoreFindByIdOrderFindResult: IEcommerceModuleStoreFindByIdOrderFindResult;
  IEcommerceModuleStoreFindByIdOrderFindByIdResult: IEcommerceModuleStoreFindByIdOrderFindByIdResult;
  IEcommerceModuleStoreFindByIdCustomerFindResult: IEcommerceModuleStoreFindByIdCustomerFindResult;
  IEcommerceModuleStoreFindByIdCustomerFindByIdResult: IEcommerceModuleStoreFindByIdCustomerFindByIdResult;
  IEcommerceModuleStoreFindByIdEmployeeFindResult: IEcommerceModuleStoreFindByIdEmployeeFindResult;
  IEcommerceModuleStoreFindByIdEmployeeFindByIdResult: IEcommerceModuleStoreFindByIdEmployeeFindByIdResult;
  IEcommerceModuleStoreFindByIdCrmModuleFunnelFindResult: IEcommerceModuleStoreFindByIdCrmModuleFunnelFindResult;
  IEcommerceModuleStoreFindByIdCrmModuleFunnelFindBySlugResult: IEcommerceModuleStoreFindByIdCrmModuleFunnelFindBySlugResult;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindResult: IEcommerceModuleStoreFindByIdCrmModuleTaskFindResult;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdResult: IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdResult;
  IEcommerceModuleStoreFindByIdCrmModuleTaskOfferFindResult: IEcommerceModuleStoreFindByIdCrmModuleTaskOfferFindResult;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdResult: IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdResult;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreateResult: IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreateResult;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindByIdResult: IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindByIdResult;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindByIdResult: IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindByIdResult;
  IEcommerceModuleStoreFindByIdEmployeeCreateResult: IEcommerceModuleStoreFindByIdEmployeeCreateResult;
  IEcommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdateResult: IEcommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdateResult;
  IEcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpenResult: IEcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpenResult;
  IEcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreateResult: IEcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreateResult;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoinResult: IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoinResult;
  IEcommerceModuleStoreFindByIdOrderFindByIdWorkOpenResult: IEcommerceModuleStoreFindByIdOrderFindByIdWorkOpenResult;
  IEcommerceModuleStoreFindByIdOfferFindByIdQuestionCreateResult: IEcommerceModuleStoreFindByIdOfferFindByIdQuestionCreateResult;
  IEcommerceModuleStoreFindByIdOfferFindByIdCartAddResult: IEcommerceModuleStoreFindByIdOfferFindByIdCartAddResult;
  IEcommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreateResult: IEcommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreateResult;
  IEcommerceModuleStoreFindByIdCrmModuleFunnelCreateResult: IEcommerceModuleStoreFindByIdCrmModuleFunnelCreateResult;
  IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdateResult: IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdateResult;
  IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreateResult: IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreateResult;
  IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdateResult: IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdateResult;
  IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdateResult: IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdateResult;
  IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDeleteResult: IEcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDeleteResult;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreateResult: IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreateResult;
  IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdateResult: IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdateResult;
  ICreatePublicReadPermissionResult: ICreatePublicReadPermissionResult;
  IPermissionDefaultsResult: IPermissionDefaultsResult;
  IDiagnosticEventsResult: IDiagnosticPage;
  IDiagnosticSummaryResult: IDiagnosticSummary;
  IDiagnosticEventResult: IDiagnosticDetail;
  IHostCacheRevalidateResult: IHostCacheRevalidateResult;
  IBlogModuleArticleCreateResult: IBlogModuleArticleCreateResult;
  IBlogArticlePrivateFilesResult: IBlogArticlePrivateFilesResult;
  IBlogArticlePrivateFileChangeResult: IBlogArticlePrivateFileChangeResult;
  IBillingModuleBalanceResult: IBillingModuleBalanceResult;
  ISocialModuleProfileFindByIdAvatarFindResult: ISocialModuleProfileFindByIdAvatarFindResult;
  ISocialModuleProfileFindByIdAvatarUpdateResult: ISocialModuleProfileFindByIdAvatarUpdateResult;
  ISocialModuleProfileFindByIdUpdateResult: ISocialModuleProfileFindByIdUpdateResult;
  ISocialModuleProfileFindResult: ISocialModuleProfileFindResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesUpdateResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesUpdateResult;
  ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesFindResult: ISocialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesFindResult;
  IAuthenticationInitResult: IAuthenticationInitResult;
  IAuthenticationMeResult: IAuthenticationMeResult;
  IAuthenticationEthereumVirtualMachineResult: IAuthenticationEthereumVirtualMachineResult;
  IAuthenticationEthereumVirtualMachineNonceResult: IAuthenticationEthereumVirtualMachineNonceResult;
  IAuthenticationEmailAndPasswordAuthenticationResult: IAuthenticationEmailAndPasswordAuthenticationResult;
  IAuthenticationEmailAndPasswordRegistrationResult: IAuthenticationEmailAndPasswordRegistrationResult;
  IAuthenticationEmailAndPasswordRegistrationCodeResult: IAuthenticationEmailAndPasswordRegistrationCodeResult;
  IAuthenticationIsAuthorizedResult: IAuthenticationIsAuthorizedResult;
  IAuthenticationRefreshResult: IAuthenticationRefreshResult;
  IAuthenticationEmailAndPasswordForgotPasswordResult: IAuthenticationEmailAndPasswordForgotPasswordResult;
  IAuthenticationLogoutResult: IAuthenticationLogoutResult;
  IAuthenticationEmailAndPasswordResetPasswordResult: IAuthenticationEmailAndPasswordResetPasswordResult;
  IAuthenticationOAuthStartResult: IAuthenticationOAuthStartResult;
  IAuthenticationOAuthCallbackResult: IAuthenticationOAuthCallbackResult;
  IAuthenticationOAuthExchangeResult: IAuthenticationOAuthExchangeResult;

  IIdentityUpdateResult: IIdentityUpdateResult;
  IIdentityFindResult: IIdentityFindResult;
  IIdentityDeleteResult: IIdentityDeleteResult;
  IIdentityCreateResult: IIdentityCreateResult;

  IEcommerceModuleProductCheckoutResult: IEcommerceModuleProductCheckoutResult;
  IEcommerceModuleOrderCreateResult: IEcommerceModuleOrderCreateResult;
  IEcommerceModuleOrderSelectionResult: IEcommerceModuleOrderSelectionResult;
  IEcommerceModuleOrderRepeatResult: IEcommerceModuleOrderRepeatResult;
  IEcommerceModuleOrderSupportResult: IEcommerceModuleOrderSupportResult;
  IEcommerceModuleOrderUpdateResult: IEcommerceModuleOrderUpdateResult;
  IEcommerceModuleOrderCheckoutResult: IEcommerceModuleOrderCheckoutResult;
  IEcommerceModuleOrderDeleteResult: IEcommerceModuleOrderDeleteResult;
  IEcommerceModuleOrderTotalResult: IEcommerceModuleOrderTotalResult;
  IEcommerceModuleOrderQuantityResult: IEcommerceModuleOrderQuantityResult;
  IEcommerceModuleOrderListResult: IEcommerceModuleOrderListResult;
  IEcommerceModuleOrdersToProductsListResult: IEcommerceModuleOrdersToProductsListResult;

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
  customerWork,
  customerWorkAvailability,
  customerWorkForOrder,
  customerWorkForThread,
  customerWorkAttachment,
  askCustomerWork,
  addCustomerWork,
  openCustomerCartDiscussion,
  enterCustomerOrderDiscussion,
  beginCustomerCheckout,
  answerCustomerCheckout,
  confirmCustomerCart,
  sendCustomerWorkMessage,
  requestCustomerHandoff,
  approveCustomerBudget,
  rememberCustomerWork,
  forgetCustomerWork,
  updateCustomerWorkNote,
  storefrontConversations,
  storefrontDialog,
  storefrontOpenConsultation,
  storefrontOrderProduct,
  storefrontOrderRecommendation,
  storefrontDialogOrder,
  storefrontResume,
  storefrontExit,
  orderWork,
  protectedFileContent,
  protectedFileContentHeaders,
  privateMediaDownload,
  privateMediaMetadata,
  queueWorkKnowledgeIndex,
  socialModuleProfileChatCoverContent,
  ecommerceModuleStoreFind,
  ecommerceModuleStoreFindById,
  ecommerceModuleStoreFindByIdCrmModuleTaskOptions,
  ecommerceModuleStoreFindByIdOverview,
  ecommerceModuleStoreFindByIdOrderFind,
  ecommerceModuleStoreFindByIdOrderFindById,
  ecommerceModuleStoreFindByIdCustomerFind,
  ecommerceModuleStoreFindByIdCustomerFindById,
  ecommerceModuleStoreFindByIdEmployeeFind,
  ecommerceModuleStoreFindByIdEmployeeFindById,
  ecommerceModuleStoreFindByIdCrmModuleFunnelFind,
  ecommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug,
  ecommerceModuleStoreFindByIdCrmModuleTaskFind,
  ecommerceModuleStoreFindByIdCrmModuleTaskFindById,
  ecommerceModuleStoreFindByIdCrmModuleTaskOfferFind,
  ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById,
  ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate,
  ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindById,
  ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById,
  ecommerceModuleStoreFindByIdEmployeeCreate,
  ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate,
  ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen,
  ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate,
  ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoin,
  ecommerceModuleStoreFindByIdOrderFindByIdWorkOpen,
  ecommerceModuleStoreFindByIdOfferFindByIdQuestionCreate,
  ecommerceModuleStoreFindByIdOfferFindByIdCartAdd,
  ecommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreate,
  ecommerceModuleStoreFindByIdCrmModuleFunnelCreate,
  ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdate,
  ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate,
  ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate,
  ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdate,
  ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete,
  ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate,
  ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate,
  storeAgentProviderConnections,
  connectStoreProvider,
  rotateStoreProvider,
  revokeStoreProvider,
  adminAgentProviderConnections,
  connectAdminProvider,
  rotateAdminProvider,
  revokeAdminProvider,
  providerConnections,
  providerAssociationSettings,
  reconcileStoreProvider,
  fundStoreProvider,
  useSubjectProviderConnection,
  ...walletOperations,
  storeCatalogDirectories,
  storeProducts,
  ecommerceModuleCatalogStoreCreate,
  ecommerceModuleCatalogStoreUpdate,
  ecommerceModuleCatalogStoreDelete,
  ecommerceModuleCatalogProductUpdate,
  ecommerceModuleCatalogProductDelete,
  ecommerceModuleCatalogOfferCreate,
  ecommerceModuleCatalogOfferUpdate,
  ecommerceModuleCatalogOfferDelete,
  ecommerceModuleCatalogOfferLinkCreate,
  ecommerceModuleCatalogOfferLinkUpdate,
  ecommerceModuleCatalogOfferLinkDelete,
  ecommerceModuleCatalogAttributeUpdate,
  ecommerceModuleCatalogAttributeDelete,
  ecommerceModuleCatalogStoreAttributeCreate,
  ecommerceModuleCatalogStoreAttributeUpdate,
  ecommerceModuleCatalogStoreAttributeDelete,
  ecommerceModuleCatalogProductAttributeCreate,
  ecommerceModuleCatalogProductAttributeUpdate,
  ecommerceModuleCatalogProductAttributeDelete,
  ecommerceModuleCatalogOfferAttributeCreate,
  ecommerceModuleCatalogOfferAttributeUpdate,
  ecommerceModuleCatalogOfferAttributeDelete,
  ecommerceModuleCatalogAttributeKeyLinkCreate,
  ecommerceModuleCatalogAttributeKeyLinkUpdate,
  ecommerceModuleCatalogAttributeKeyLinkDelete,
  ecommerceModuleCatalogAttributeCurrencyCreate,
  ecommerceModuleCatalogAttributeCurrencyUpdate,
  ecommerceModuleCatalogAttributeCurrencyDelete,
  ecommerceModuleCatalogContext,
  ecommerceModuleOfferCreate,
  ecommerceModuleCatalogAttributeSet,
  createPublicReadPermission,
  permissionDefaults,
  diagnosticEvent,
  diagnosticEvents,
  diagnosticSummary,
  hostCacheRevalidate,
  blogModuleArticleCreate,
  blogArticleWidgetContent,
  blogArticlePrivateFiles,
  blogArticlePrivateFileChange,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesUpdate,
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesFind,
  ...factory<IModel>({
    queryClient,
    route,
    host: clientHost,
    params: query,
    options,
  }),
  authenticationInit,
  authenticationMe,
  authenticationEthereumVirtualMachine,
  authenticationEthereumVirtualMachineNonce,
  authenticationEmailAndPasswordAuthentication,
  authenticationEmailAndPasswordRegistration,
  authenticationEmailAndPasswordRegistrationCode,
  authenticationIsAuthorized,
  authenticationRefresh,
  authenticationEmailAndPasswordForgotPassword,
  authenticationLogout,
  authenticationEmailAndPasswordResetPassword,
  authenticationOAuthStart,
  authenticationOAuthCallback,
  authenticationOAuthExchange,

  identityUpdate,
  identityChangeEmailRequest,
  identityChangeEmailVerify,
  identityFind,
  identityDelete,
  identityCreate,

  ecommerceModuleProductCheckout,
  ecommerceModuleOrderCreate,
  ecommerceModuleOrderSelection,
  ecommerceModuleOrderRepeat,
  ecommerceModuleOrderSupport,
  ecommerceModuleOrderUpdate,
  ecommerceModuleOrderCheckout,
  ecommerceModuleOrderDelete,
  ecommerceModuleOrderTotal,
  ecommerceModuleOrderQuantity,
  ecommerceModuleOrderList,
  ecommerceModuleOrdersToProductsList,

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
