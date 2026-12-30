import * as authorPublications from "./blog-module/publications";
import { api as executionApi } from "@sps/rbac/models/execution/sdk/server";
import {
  customerWorkTelegramCheckout,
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
import { privateMediaResponse } from "./private-media";
export { privateMediaTarget, type TPrivateMediaTarget } from "./private-media";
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
  action as ecommerceModuleStoreFindByIdProductCount,
  type IProps as IEcommerceModuleStoreFindByIdProductCountProps,
  type IResult as IEcommerceModuleStoreFindByIdProductCountResult,
} from "./ecommerce-module/store/id/product-count";
import {
  action as ecommerceModuleStoreFindByIdOrderCount,
  type IProps as IEcommerceModuleStoreFindByIdOrderCountProps,
  type IResult as IEcommerceModuleStoreFindByIdOrderCountResult,
} from "./ecommerce-module/store/id/order-count";
import {
  action as ecommerceModuleStoreFindByIdCrmModuleTaskCount,
  type IProps as IEcommerceModuleStoreFindByIdCrmModuleTaskCountProps,
  type IResult as IEcommerceModuleStoreFindByIdCrmModuleTaskCountResult,
} from "./ecommerce-module/store/id/crm-module/task-count";
import {
  action as ecommerceModuleStoreFindByIdProductFind,
  type IProps as IEcommerceModuleStoreFindByIdProductFindProps,
  type IResult as IEcommerceModuleStoreFindByIdProductFindResult,
} from "./ecommerce-module/store/id/product/find";
import {
  action as ecommerceModuleStoreFindByIdProductFindById,
  type IProps as IEcommerceModuleStoreFindByIdProductFindByIdProps,
  type IResult as IEcommerceModuleStoreFindByIdProductFindByIdResult,
} from "./ecommerce-module/store/id/product/find-by-id";
import {
  action as ecommerceModuleStoreFindByIdProductCreate,
  type IProps as IEcommerceModuleStoreFindByIdProductCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdProductCreateResult,
} from "./ecommerce-module/store/id/product/create";
import {
  action as ecommerceModuleStoreFindByIdProductFindByIdUpdate,
  type IProps as IEcommerceModuleStoreFindByIdProductFindByIdUpdateProps,
  type IResult as IEcommerceModuleStoreFindByIdProductFindByIdUpdateResult,
} from "./ecommerce-module/store/id/product/find-by-id/update";
import {
  action as ecommerceModuleStoreFindByIdProductFindByIdImageCreate,
  type IProps as IEcommerceModuleStoreFindByIdProductFindByIdImageCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdProductFindByIdImageCreateResult,
} from "./ecommerce-module/store/id/product/find-by-id/image/create";
import {
  action as ecommerceModuleStoreFindByIdProductFindByIdOfferCreate,
  type IProps as IEcommerceModuleStoreFindByIdProductFindByIdOfferCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdProductFindByIdOfferCreateResult,
} from "./ecommerce-module/store/id/product/find-by-id/offer/create";
import {
  action as ecommerceModuleStoreFindByIdCurrencyFind,
  type IProps as IEcommerceModuleStoreFindByIdCurrencyFindProps,
  type IResult as IEcommerceModuleStoreFindByIdCurrencyFindResult,
} from "./ecommerce-module/store/id/currency/find";
import {
  action as ecommerceModuleStoreFindByIdDirectoryFind,
  type IProps as IEcommerceModuleStoreFindByIdDirectoryFindProps,
  type IResult as IEcommerceModuleStoreFindByIdDirectoryFindResult,
} from "./ecommerce-module/store/id/directory/find";
import {
  action as ecommerceModuleStoreFindByIdDirectoryFindById,
  type IProps as IEcommerceModuleStoreFindByIdDirectoryFindByIdProps,
  type IResult as IEcommerceModuleStoreFindByIdDirectoryFindByIdResult,
} from "./ecommerce-module/store/id/directory/find-by-id";
import {
  action as ecommerceModuleStoreFindByIdDirectoryCreate,
  type IProps as IEcommerceModuleStoreFindByIdDirectoryCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdDirectoryCreateResult,
} from "./ecommerce-module/store/id/directory/create";
import {
  action as ecommerceModuleStoreFindByIdDirectoryFindByIdUpdate,
  type IProps as IEcommerceModuleStoreFindByIdDirectoryFindByIdUpdateProps,
  type IResult as IEcommerceModuleStoreFindByIdDirectoryFindByIdUpdateResult,
} from "./ecommerce-module/store/id/directory/find-by-id/update";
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
import {
  action as billingModuleWalletFind,
  type IProps as IBillingModuleWalletFindProps,
  type IResult as IBillingModuleWalletFindResult,
} from "./billing-module/wallet/find";
import {
  action as billingModuleWalletCreate,
  type IProps as IBillingModuleWalletCreateProps,
  type IResult as IBillingModuleWalletCreateResult,
} from "./billing-module/wallet/create";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletFind,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletFindProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletFindResult,
} from "./ecommerce-module/store/id/billing-module/wallet/find";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFind,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindResult,
} from "./ecommerce-module/store/id/billing-module/wallet-assignment/find";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletOptions,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletOptionsProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletOptionsResult,
} from "./ecommerce-module/store/id/billing-module/wallet/options";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleRevenueAccountCreate,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleRevenueAccountCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleRevenueAccountCreateResult,
} from "./ecommerce-module/store/id/billing-module/revenue-account/create";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentCreate,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentCreateResult,
} from "./ecommerce-module/store/id/billing-module/wallet-assignment/create";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindByIdEnd,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindByIdEndProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindByIdEndResult,
} from "./ecommerce-module/store/id/billing-module/wallet-assignment/id/end";
import {
  action as ecommerceModuleStoreFindByIdOfferFindByIdPriceCreate,
  type IProps as IEcommerceModuleStoreFindByIdOfferFindByIdPriceCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdOfferFindByIdPriceCreateResult,
} from "./ecommerce-module/store/id/offer/id/price/create";
import {
  action as ecommerceModuleStoreFindByIdOfferFindByIdPriceHistory,
  type IProps as IEcommerceModuleStoreFindByIdOfferFindByIdPriceHistoryProps,
  type IResult as IEcommerceModuleStoreFindByIdOfferFindByIdPriceHistoryResult,
} from "./ecommerce-module/store/id/offer/id/price-history";
import {
  action as billingModuleWalletFindById,
  type IProps as IBillingModuleWalletFindByIdProps,
  type IResult as IBillingModuleWalletFindByIdResult,
} from "./billing-module/wallet/find-by-id";
import {
  action as billingModuleTransactionFind,
  type IProps as IBillingModuleTransactionFindProps,
  type IResult as IBillingModuleTransactionFindResult,
} from "./billing-module/transaction/find";
import {
  action as billingModuleTransactionCreate,
  type IProps as IBillingModuleTransactionCreateProps,
  type IResult as IBillingModuleTransactionCreateResult,
} from "./billing-module/transaction/create";
import {
  action as billingModuleTransactionFindByIdPlanCopy,
  type IProps as IBillingModuleTransactionFindByIdPlanCopyProps,
  type IResult as IBillingModuleTransactionFindByIdPlanCopyResult,
} from "./billing-module/transaction/plan/id/copy";
import {
  action as billingModuleTransactionFindByIdPlanComplete,
  type IProps as IBillingModuleTransactionFindByIdPlanCompleteProps,
  type IResult as IBillingModuleTransactionFindByIdPlanCompleteResult,
} from "./billing-module/transaction/plan/id/complete";
import {
  action as billingModuleTransactionFindByIdPlanCancel,
  type IProps as IBillingModuleTransactionFindByIdPlanCancelProps,
  type IResult as IBillingModuleTransactionFindByIdPlanCancelResult,
} from "./billing-module/transaction/plan/id/cancel";
import {
  action as billingModuleTransactionFindByIdPlanFulfil,
  type IProps as IBillingModuleTransactionFindByIdPlanFulfilProps,
  type IResult as IBillingModuleTransactionFindByIdPlanFulfilResult,
} from "./billing-module/transaction/plan/id/fulfil";
import {
  action as billingModuleTransactionFindByIdFactCorrect,
  type IProps as IBillingModuleTransactionFindByIdFactCorrectProps,
  type IResult as IBillingModuleTransactionFindByIdFactCorrectResult,
} from "./billing-module/transaction/fact/id/correct";
import {
  action as billingModuleTransactionFindByIdFactMatch,
  type IProps as IBillingModuleTransactionFindByIdFactMatchProps,
  type IResult as IBillingModuleTransactionFindByIdFactMatchResult,
} from "./billing-module/transaction/fact/id/match";
import {
  action as billingModuleWalletFindByIdHistory,
  type IProps as IBillingModuleWalletFindByIdHistoryProps,
  type IResult as IBillingModuleWalletFindByIdHistoryResult,
} from "./billing-module/wallet/id/history";
import {
  action as billingModuleWalletFindByIdTransferRecipientFindById,
  type IProps as IBillingModuleWalletFindByIdTransferRecipientFindByIdProps,
  type IResult as IBillingModuleWalletFindByIdTransferRecipientFindByIdResult,
} from "./billing-module/wallet/id/transfer-recipient/find-by-id";
import {
  action as billingModuleWalletFindByIdCurrencyPolicyUpdate,
  type IProps as IBillingModuleWalletFindByIdCurrencyPolicyUpdateProps,
  type IResult as IBillingModuleWalletFindByIdCurrencyPolicyUpdateResult,
} from "./billing-module/wallet/id/currency-policy/update";
import {
  action as billingModuleWalletFindByIdTitleUpdate,
  type IProps as IBillingModuleWalletFindByIdTitleUpdateProps,
  type IResult as IBillingModuleWalletFindByIdTitleUpdateResult,
} from "./billing-module/wallet/id/title/update";
import {
  action as billingModuleWalletFindByIdServicingStart,
  type IProps as IBillingModuleWalletFindByIdServicingStartProps,
  type IResult as IBillingModuleWalletFindByIdServicingStartResult,
} from "./billing-module/wallet/id/servicing/start";
import {
  action as billingModuleWalletFindByIdServicingFindByIdEnd,
  type IProps as IBillingModuleWalletFindByIdServicingFindByIdEndProps,
  type IResult as IBillingModuleWalletFindByIdServicingFindByIdEndResult,
} from "./billing-module/wallet/id/servicing/id/end";
import {
  action as billingModuleWalletFindByIdTransferQuote,
  type IProps as IBillingModuleWalletFindByIdTransferQuoteProps,
  type IResult as IBillingModuleWalletFindByIdTransferQuoteResult,
} from "./billing-module/wallet/id/transfer/quote";
import {
  action as billingModuleWalletFindByIdTransferConfirm,
  type IProps as IBillingModuleWalletFindByIdTransferConfirmProps,
  type IResult as IBillingModuleWalletFindByIdTransferConfirmResult,
} from "./billing-module/wallet/id/transfer/confirm";
import {
  action as billingModuleWalletFindByIdExchangeQuote,
  type IProps as IBillingModuleWalletFindByIdExchangeQuoteProps,
  type IResult as IBillingModuleWalletFindByIdExchangeQuoteResult,
} from "./billing-module/wallet/id/exchange/quote";
import {
  action as billingModuleWalletFindByIdExchangeConfirm,
  type IProps as IBillingModuleWalletFindByIdExchangeConfirmProps,
  type IResult as IBillingModuleWalletFindByIdExchangeConfirmResult,
} from "./billing-module/wallet/id/exchange/confirm";
import {
  action as billingModuleWalletFindByIdOrderFindByIdPaymentPrepare,
  type IProps as IBillingModuleWalletFindByIdOrderFindByIdPaymentPrepareProps,
  type IResult as IBillingModuleWalletFindByIdOrderFindByIdPaymentPrepareResult,
} from "./billing-module/wallet/id/order/id/payment/prepare";
import {
  action as billingModuleWalletFindByIdOrderFindByIdPaymentConfirm,
  type IProps as IBillingModuleWalletFindByIdOrderFindByIdPaymentConfirmProps,
  type IResult as IBillingModuleWalletFindByIdOrderFindByIdPaymentConfirmResult,
} from "./billing-module/wallet/id/order/id/payment/confirm";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletFindById,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdResult,
} from "./ecommerce-module/store/id/billing-module/wallet/find-by-id";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFind,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFindProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFindResult,
} from "./ecommerce-module/store/id/billing-module/wallet/id/transfer-offers";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistory,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistoryProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistoryResult,
} from "./ecommerce-module/store/id/billing-module/wallet/id/history";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferRecipientFindById,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferRecipientFindByIdProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferRecipientFindByIdResult,
} from "./ecommerce-module/store/id/billing-module/wallet/id/transfer-recipient/find-by-id";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdCurrencyPolicyUpdate,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdCurrencyPolicyUpdateProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdCurrencyPolicyUpdateResult,
} from "./ecommerce-module/store/id/billing-module/wallet/id/currency-policy/update";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTitleUpdate,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTitleUpdateProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTitleUpdateResult,
} from "./ecommerce-module/store/id/billing-module/wallet/id/title/update";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingStart,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingStartProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingStartResult,
} from "./ecommerce-module/store/id/billing-module/wallet/id/servicing/start";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingFindByIdEnd,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingFindByIdEndProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingFindByIdEndResult,
} from "./ecommerce-module/store/id/billing-module/wallet/id/servicing/id/end";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferQuote,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferQuoteProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferQuoteResult,
} from "./ecommerce-module/store/id/billing-module/wallet/id/transfer/quote";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferConfirm,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferConfirmProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferConfirmResult,
} from "./ecommerce-module/store/id/billing-module/wallet/id/transfer/confirm";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentPrepare,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentPrepareProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentPrepareResult,
} from "./ecommerce-module/store/id/billing-module/wallet/id/order/id/payment/prepare";
import {
  action as ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentConfirm,
  type IProps as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentConfirmProps,
  type IResult as IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentConfirmResult,
} from "./ecommerce-module/store/id/billing-module/wallet/id/order/id/payment/confirm";
import {
  action as ecommerceModuleOrderFindByIdWalletOptions,
  type IProps as IEcommerceModuleOrderFindByIdWalletOptionsProps,
  type IResult as IEcommerceModuleOrderFindByIdWalletOptionsResult,
} from "./ecommerce-module/order/id/wallet-option";
import {
  action as ecommerceModuleOrderFindByIdSubscriptionRenewalCancel,
  type IProps as IEcommerceModuleOrderFindByIdSubscriptionRenewalCancelProps,
  type IResult as IEcommerceModuleOrderFindByIdSubscriptionRenewalCancelResult,
} from "./ecommerce-module/order/id/subscription-renewal/cancel";
import {
  action as ecommerceModuleOrderFindByIdPaymentFind,
  type IProps as IEcommerceModuleOrderFindByIdPaymentFindProps,
  type IResult as IEcommerceModuleOrderFindByIdPaymentFindResult,
} from "./ecommerce-module/order/id/payment/find";
import {
  action as ecommerceModuleStoreFindByIdOrderFindByIdPaymentFind,
  type IProps as IEcommerceModuleStoreFindByIdOrderFindByIdPaymentFindProps,
  type IResult as IEcommerceModuleStoreFindByIdOrderFindByIdPaymentFindResult,
} from "./ecommerce-module/store/id/order/id/payment/find";
import {
  action as ecommerceModuleStoreFindByIdOrderFindByIdPayoutAllocationCreate,
  type IProps as IEcommerceModuleStoreFindByIdOrderFindByIdPayoutAllocationCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdOrderFindByIdPayoutAllocationCreateResult,
} from "./ecommerce-module/store/id/order/id/payout-allocation/create";
import {
  action as ecommerceModuleStoreFindByIdOrderFindByIdWorkExpenseCreate,
  type IProps as IEcommerceModuleStoreFindByIdOrderFindByIdWorkExpenseCreateProps,
  type IResult as IEcommerceModuleStoreFindByIdOrderFindByIdWorkExpenseCreateResult,
} from "./ecommerce-module/store/id/order/id/work-expense/create";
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
  type IStoreAgentProviderConnectionsProps,
  type IConnectStoreProviderProps,
  type IRotateStoreProviderProps,
  type IRevokeStoreProviderProps,
  type IAdminAgentProviderConnectionsProps,
  type IConnectAdminProviderProps,
  type IRotateAdminProviderProps,
  type IRevokeAdminProviderProps,
  type IProviderConnectionsProps,
  type IProviderAssociationSettingsProps,
  type IReconcileStoreProviderProps,
  type IFundStoreProviderProps,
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
  storeCreate as ecommerceModuleStoreCreate,
  type IStoreCreateProps as IEcommerceModuleStoreCreateProps,
  type IStoreCreateResult as IEcommerceModuleStoreCreateResult,
  storeUpdate as ecommerceModuleStoreFindByIdUpdate,
  type IStoreUpdateProps as IEcommerceModuleStoreFindByIdUpdateProps,
  type IStoreUpdateResult as IEcommerceModuleStoreFindByIdUpdateResult,
  storeDelete as ecommerceModuleStoreFindByIdDelete,
  type IStoreDeleteProps as IEcommerceModuleStoreFindByIdDeleteProps,
  type IStoreDeleteResult as IEcommerceModuleStoreFindByIdDeleteResult,
  productUpdate as ecommerceModuleCatalogProductUpdate,
  type IProductUpdateProps as IEcommerceModuleCatalogProductUpdateProps,
  type IProductUpdateResult as IEcommerceModuleCatalogProductUpdateResult,
  productDelete as ecommerceModuleCatalogProductDelete,
  type IProductDeleteProps as IEcommerceModuleCatalogProductDeleteProps,
  type IProductDeleteResult as IEcommerceModuleCatalogProductDeleteResult,
  createStoreOfferRecord as ecommerceModuleStoreFindByIdOfferCreate,
  type ICreateStoreOfferRecordProps as IEcommerceModuleStoreFindByIdOfferCreateProps,
  type ICreateStoreOfferRecordResult as IEcommerceModuleStoreFindByIdOfferCreateResult,
  offerUpdate as ecommerceModuleStoreFindByIdOfferFindByIdUpdate,
  type IOfferUpdateProps as IEcommerceModuleStoreFindByIdOfferFindByIdUpdateProps,
  type IOfferUpdateResult as IEcommerceModuleStoreFindByIdOfferFindByIdUpdateResult,
  offerDelete as ecommerceModuleStoreFindByIdOfferFindByIdDelete,
  type IOfferDeleteProps as IEcommerceModuleStoreFindByIdOfferFindByIdDeleteProps,
  type IOfferDeleteResult as IEcommerceModuleStoreFindByIdOfferFindByIdDeleteResult,
  offerLinkCreate as ecommerceModuleStoreFindByIdOfferFindByIdLinkCreate,
  type IOfferLinkCreateProps as IEcommerceModuleStoreFindByIdOfferFindByIdLinkCreateProps,
  type IOfferLinkCreateResult as IEcommerceModuleStoreFindByIdOfferFindByIdLinkCreateResult,
  offerLinkUpdate as ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdate,
  type IOfferLinkUpdateProps as IEcommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdateProps,
  type IOfferLinkUpdateResult as IEcommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdateResult,
  offerLinkDelete as ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDelete,
  type IOfferLinkDeleteProps as IEcommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDeleteProps,
  type IOfferLinkDeleteResult as IEcommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDeleteResult,
  attributeUpdate as ecommerceModuleStoreFindByIdAttributeFindByIdUpdate,
  type IAttributeUpdateProps as IEcommerceModuleStoreFindByIdAttributeFindByIdUpdateProps,
  type IAttributeUpdateResult as IEcommerceModuleStoreFindByIdAttributeFindByIdUpdateResult,
  attributeDelete as ecommerceModuleStoreFindByIdAttributeFindByIdDelete,
  type IAttributeDeleteProps as IEcommerceModuleStoreFindByIdAttributeFindByIdDeleteProps,
  type IAttributeDeleteResult as IEcommerceModuleStoreFindByIdAttributeFindByIdDeleteResult,
  storeAttributeCreate as ecommerceModuleStoreFindByIdAttributeLinkCreate,
  type IStoreAttributeCreateProps as IEcommerceModuleStoreFindByIdAttributeLinkCreateProps,
  type IStoreAttributeCreateResult as IEcommerceModuleStoreFindByIdAttributeLinkCreateResult,
  storeAttributeUpdate as ecommerceModuleStoreFindByIdAttributeLinkFindByIdUpdate,
  type IStoreAttributeUpdateProps as IEcommerceModuleStoreFindByIdAttributeLinkFindByIdUpdateProps,
  type IStoreAttributeUpdateResult as IEcommerceModuleStoreFindByIdAttributeLinkFindByIdUpdateResult,
  storeAttributeDelete as ecommerceModuleStoreFindByIdAttributeLinkFindByIdDelete,
  type IStoreAttributeDeleteProps as IEcommerceModuleStoreFindByIdAttributeLinkFindByIdDeleteProps,
  type IStoreAttributeDeleteResult as IEcommerceModuleStoreFindByIdAttributeLinkFindByIdDeleteResult,
  productAttributeCreate as ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreate,
  type IProductAttributeCreateProps as IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreateProps,
  type IProductAttributeCreateResult as IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreateResult,
  productAttributeUpdate as ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdate,
  type IProductAttributeUpdateProps as IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdateProps,
  type IProductAttributeUpdateResult as IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdateResult,
  productAttributeDelete as ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDelete,
  type IProductAttributeDeleteProps as IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDeleteProps,
  type IProductAttributeDeleteResult as IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDeleteResult,
  offerAttributeCreate as ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreate,
  type IOfferAttributeCreateProps as IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreateProps,
  type IOfferAttributeCreateResult as IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreateResult,
  offerAttributeUpdate as ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdate,
  type IOfferAttributeUpdateProps as IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdateProps,
  type IOfferAttributeUpdateResult as IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdateResult,
  offerAttributeDelete as ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDelete,
  type IOfferAttributeDeleteProps as IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDeleteProps,
  type IOfferAttributeDeleteResult as IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDeleteResult,
  attributeKeyLinkCreate as ecommerceModuleStoreFindByIdAttributeFindByIdKeyCreate,
  type IAttributeKeyLinkCreateProps as IEcommerceModuleStoreFindByIdAttributeFindByIdKeyCreateProps,
  type IAttributeKeyLinkCreateResult as IEcommerceModuleStoreFindByIdAttributeFindByIdKeyCreateResult,
  attributeKeyLinkUpdate as ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdate,
  type IAttributeKeyLinkUpdateProps as IEcommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdateProps,
  type IAttributeKeyLinkUpdateResult as IEcommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdateResult,
  attributeKeyLinkDelete as ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDelete,
  type IAttributeKeyLinkDeleteProps as IEcommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDeleteProps,
  type IAttributeKeyLinkDeleteResult as IEcommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDeleteResult,
  attributeCurrencyCreate as ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreate,
  type IAttributeCurrencyCreateProps as IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreateProps,
  type IAttributeCurrencyCreateResult as IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreateResult,
  attributeCurrencyUpdate as ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdate,
  type IAttributeCurrencyUpdateProps as IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdateProps,
  type IAttributeCurrencyUpdateResult as IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdateResult,
  attributeCurrencyDelete as ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDelete,
  type IAttributeCurrencyDeleteProps as IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDeleteProps,
  type IAttributeCurrencyDeleteResult as IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDeleteResult,
  context as ecommerceModuleCatalogContext,
  type IContextProps as IEcommerceModuleCatalogContextProps,
  type IContextResult as IEcommerceModuleCatalogContextResult,
  storeAttributeSet as ecommerceModuleStoreFindByIdAttributeSet,
  productAttributeSet as ecommerceModuleProductFindByIdAttributeSet,
  offerAttributeSet as ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet,
  type IStoreAttributeSetProps as IEcommerceModuleStoreFindByIdAttributeSetProps,
  type IProductAttributeSetProps as IEcommerceModuleProductFindByIdAttributeSetProps,
  type IOfferAttributeSetProps as IEcommerceModuleStoreFindByIdOfferFindByIdAttributeSetProps,
  type IStoreAttributeSetResult as IEcommerceModuleStoreFindByIdAttributeSetResult,
  type IProductAttributeSetResult as IEcommerceModuleProductFindByIdAttributeSetResult,
  type IOfferAttributeSetResult as IEcommerceModuleStoreFindByIdOfferFindByIdAttributeSetResult,
} from "./ecommerce-module/catalog";
import {
  action as blogModuleArticleFindByIdPrivateFileFind,
  type IProps as IBlogModuleArticleFindByIdPrivateFileFindProps,
  type IResult as IBlogModuleArticleFindByIdPrivateFileFindResult,
} from "./blog-module/article/private-files/find";
import {
  action as blogModuleArticleFindByIdPrivateFileCreate,
  type IProps as IBlogModuleArticleFindByIdPrivateFileCreateProps,
  type IResult as IBlogModuleArticleFindByIdPrivateFileCreateResult,
} from "./blog-module/article/private-files/create";
import {
  action as blogModuleArticleFindByIdPrivateFileFindByIdRoleCreate,
  type IProps as IBlogModuleArticleFindByIdPrivateFileFindByIdRoleCreateProps,
  type IResult as IBlogModuleArticleFindByIdPrivateFileFindByIdRoleCreateResult,
} from "./blog-module/article/private-files/find-by-id/role/create";
import {
  action as blogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDelete,
  type IProps as IBlogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDeleteProps,
  type IResult as IBlogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDeleteResult,
} from "./blog-module/article/private-files/find-by-id/role/find-by-id/delete";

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
  IBillingModuleWalletFindProps: IBillingModuleWalletFindProps;
  IBillingModuleWalletCreateProps: IBillingModuleWalletCreateProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindProps: IEcommerceModuleStoreFindByIdBillingModuleWalletFindProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindProps: IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletOptionsProps: IEcommerceModuleStoreFindByIdBillingModuleWalletOptionsProps;
  IEcommerceModuleStoreFindByIdBillingModuleRevenueAccountCreateProps: IEcommerceModuleStoreFindByIdBillingModuleRevenueAccountCreateProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentCreateProps: IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentCreateProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindByIdEndProps: IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindByIdEndProps;
  IEcommerceModuleStoreFindByIdOfferFindByIdPriceCreateProps: IEcommerceModuleStoreFindByIdOfferFindByIdPriceCreateProps;
  IEcommerceModuleStoreFindByIdOfferFindByIdPriceHistoryProps: IEcommerceModuleStoreFindByIdOfferFindByIdPriceHistoryProps;
  IBillingModuleWalletFindByIdProps: IBillingModuleWalletFindByIdProps;
  IBillingModuleTransactionFindProps: IBillingModuleTransactionFindProps;
  IBillingModuleTransactionCreateProps: IBillingModuleTransactionCreateProps;
  IBillingModuleTransactionFindByIdPlanCopyProps: IBillingModuleTransactionFindByIdPlanCopyProps;
  IBillingModuleTransactionFindByIdPlanCompleteProps: IBillingModuleTransactionFindByIdPlanCompleteProps;
  IBillingModuleTransactionFindByIdPlanCancelProps: IBillingModuleTransactionFindByIdPlanCancelProps;
  IBillingModuleTransactionFindByIdPlanFulfilProps: IBillingModuleTransactionFindByIdPlanFulfilProps;
  IBillingModuleTransactionFindByIdFactCorrectProps: IBillingModuleTransactionFindByIdFactCorrectProps;
  IBillingModuleTransactionFindByIdFactMatchProps: IBillingModuleTransactionFindByIdFactMatchProps;
  IBillingModuleWalletFindByIdHistoryProps: IBillingModuleWalletFindByIdHistoryProps;
  IBillingModuleWalletFindByIdTransferRecipientFindByIdProps: IBillingModuleWalletFindByIdTransferRecipientFindByIdProps;
  IBillingModuleWalletFindByIdCurrencyPolicyUpdateProps: IBillingModuleWalletFindByIdCurrencyPolicyUpdateProps;
  IBillingModuleWalletFindByIdTitleUpdateProps: IBillingModuleWalletFindByIdTitleUpdateProps;
  IBillingModuleWalletFindByIdServicingStartProps: IBillingModuleWalletFindByIdServicingStartProps;
  IBillingModuleWalletFindByIdServicingFindByIdEndProps: IBillingModuleWalletFindByIdServicingFindByIdEndProps;
  IBillingModuleWalletFindByIdTransferQuoteProps: IBillingModuleWalletFindByIdTransferQuoteProps;
  IBillingModuleWalletFindByIdTransferConfirmProps: IBillingModuleWalletFindByIdTransferConfirmProps;
  IBillingModuleWalletFindByIdExchangeQuoteProps: IBillingModuleWalletFindByIdExchangeQuoteProps;
  IBillingModuleWalletFindByIdExchangeConfirmProps: IBillingModuleWalletFindByIdExchangeConfirmProps;
  IBillingModuleWalletFindByIdOrderFindByIdPaymentPrepareProps: IBillingModuleWalletFindByIdOrderFindByIdPaymentPrepareProps;
  IBillingModuleWalletFindByIdOrderFindByIdPaymentConfirmProps: IBillingModuleWalletFindByIdOrderFindByIdPaymentConfirmProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdProps: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFindProps: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFindProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistoryProps: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistoryProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferRecipientFindByIdProps: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferRecipientFindByIdProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdCurrencyPolicyUpdateProps: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdCurrencyPolicyUpdateProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTitleUpdateProps: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTitleUpdateProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingStartProps: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingStartProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingFindByIdEndProps: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingFindByIdEndProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferQuoteProps: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferQuoteProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferConfirmProps: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferConfirmProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentPrepareProps: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentPrepareProps;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentConfirmProps: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentConfirmProps;
  IEcommerceModuleOrderFindByIdWalletOptionsProps: IEcommerceModuleOrderFindByIdWalletOptionsProps;
  IEcommerceModuleOrderFindByIdSubscriptionRenewalCancelProps: IEcommerceModuleOrderFindByIdSubscriptionRenewalCancelProps;
  IEcommerceModuleOrderFindByIdPaymentFindProps: IEcommerceModuleOrderFindByIdPaymentFindProps;
  IEcommerceModuleStoreFindByIdOrderFindByIdPaymentFindProps: IEcommerceModuleStoreFindByIdOrderFindByIdPaymentFindProps;
  IEcommerceModuleStoreFindByIdOrderFindByIdPayoutAllocationCreateProps: IEcommerceModuleStoreFindByIdOrderFindByIdPayoutAllocationCreateProps;
  IEcommerceModuleStoreFindByIdOrderFindByIdWorkExpenseCreateProps: IEcommerceModuleStoreFindByIdOrderFindByIdWorkExpenseCreateProps;
  IEcommerceModuleStoreFindProps: IEcommerceModuleStoreFindProps;
  IEcommerceModuleStoreFindByIdProps: IEcommerceModuleStoreFindByIdProps;
  IEcommerceModuleStoreFindByIdCrmModuleTaskOptionsProps: IEcommerceModuleStoreFindByIdCrmModuleTaskOptionsProps;
  IEcommerceModuleStoreFindByIdProductCountProps: IEcommerceModuleStoreFindByIdProductCountProps;
  IEcommerceModuleStoreFindByIdOrderCountProps: IEcommerceModuleStoreFindByIdOrderCountProps;
  IEcommerceModuleStoreFindByIdCrmModuleTaskCountProps: IEcommerceModuleStoreFindByIdCrmModuleTaskCountProps;
  IEcommerceModuleStoreFindByIdProductFindProps: IEcommerceModuleStoreFindByIdProductFindProps;
  IEcommerceModuleStoreFindByIdProductFindByIdProps: IEcommerceModuleStoreFindByIdProductFindByIdProps;
  IEcommerceModuleStoreFindByIdProductCreateProps: IEcommerceModuleStoreFindByIdProductCreateProps;
  IEcommerceModuleStoreFindByIdProductFindByIdUpdateProps: IEcommerceModuleStoreFindByIdProductFindByIdUpdateProps;
  IEcommerceModuleStoreFindByIdProductFindByIdImageCreateProps: IEcommerceModuleStoreFindByIdProductFindByIdImageCreateProps;
  IEcommerceModuleStoreFindByIdProductFindByIdOfferCreateProps: IEcommerceModuleStoreFindByIdProductFindByIdOfferCreateProps;
  IEcommerceModuleStoreFindByIdCurrencyFindProps: IEcommerceModuleStoreFindByIdCurrencyFindProps;
  IEcommerceModuleStoreFindByIdDirectoryFindProps: IEcommerceModuleStoreFindByIdDirectoryFindProps;
  IEcommerceModuleStoreFindByIdDirectoryFindByIdProps: IEcommerceModuleStoreFindByIdDirectoryFindByIdProps;
  IEcommerceModuleStoreFindByIdDirectoryCreateProps: IEcommerceModuleStoreFindByIdDirectoryCreateProps;
  IEcommerceModuleStoreFindByIdDirectoryFindByIdUpdateProps: IEcommerceModuleStoreFindByIdDirectoryFindByIdUpdateProps;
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
  IStoreAgentProviderConnectionsProps: IStoreAgentProviderConnectionsProps;
  IConnectStoreProviderProps: IConnectStoreProviderProps;
  IRotateStoreProviderProps: IRotateStoreProviderProps;
  IRevokeStoreProviderProps: IRevokeStoreProviderProps;
  IAdminAgentProviderConnectionsProps: IAdminAgentProviderConnectionsProps;
  IConnectAdminProviderProps: IConnectAdminProviderProps;
  IRotateAdminProviderProps: IRotateAdminProviderProps;
  IRevokeAdminProviderProps: IRevokeAdminProviderProps;
  IProviderConnectionsProps: IProviderConnectionsProps;
  IProviderAssociationSettingsProps: IProviderAssociationSettingsProps;
  IReconcileStoreProviderProps: IReconcileStoreProviderProps;
  IFundStoreProviderProps: IFundStoreProviderProps;
  IOrderPaymentProviderProps: IOrderPaymentProviderProps;
  IOrderPaymentCheckProps: IOrderPaymentCheckProps;
  IOrderPaymentWebhookProps: IOrderPaymentWebhookProps;
  IEcommerceModuleStoreCreateProps: IEcommerceModuleStoreCreateProps;
  IEcommerceModuleStoreFindByIdUpdateProps: IEcommerceModuleStoreFindByIdUpdateProps;
  IEcommerceModuleStoreFindByIdDeleteProps: IEcommerceModuleStoreFindByIdDeleteProps;
  IEcommerceModuleCatalogProductUpdateProps: IEcommerceModuleCatalogProductUpdateProps;
  IEcommerceModuleCatalogProductDeleteProps: IEcommerceModuleCatalogProductDeleteProps;
  IEcommerceModuleStoreFindByIdOfferCreateProps: IEcommerceModuleStoreFindByIdOfferCreateProps;
  IEcommerceModuleStoreFindByIdOfferFindByIdUpdateProps: IEcommerceModuleStoreFindByIdOfferFindByIdUpdateProps;
  IEcommerceModuleStoreFindByIdOfferFindByIdDeleteProps: IEcommerceModuleStoreFindByIdOfferFindByIdDeleteProps;
  IEcommerceModuleStoreFindByIdOfferFindByIdLinkCreateProps: IEcommerceModuleStoreFindByIdOfferFindByIdLinkCreateProps;
  IEcommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdateProps: IEcommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdateProps;
  IEcommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDeleteProps: IEcommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDeleteProps;
  IEcommerceModuleStoreFindByIdAttributeFindByIdUpdateProps: IEcommerceModuleStoreFindByIdAttributeFindByIdUpdateProps;
  IEcommerceModuleStoreFindByIdAttributeFindByIdDeleteProps: IEcommerceModuleStoreFindByIdAttributeFindByIdDeleteProps;
  IEcommerceModuleStoreFindByIdAttributeLinkCreateProps: IEcommerceModuleStoreFindByIdAttributeLinkCreateProps;
  IEcommerceModuleStoreFindByIdAttributeLinkFindByIdUpdateProps: IEcommerceModuleStoreFindByIdAttributeLinkFindByIdUpdateProps;
  IEcommerceModuleStoreFindByIdAttributeLinkFindByIdDeleteProps: IEcommerceModuleStoreFindByIdAttributeLinkFindByIdDeleteProps;
  IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreateProps: IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreateProps;
  IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdateProps: IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdateProps;
  IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDeleteProps: IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDeleteProps;
  IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreateProps: IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreateProps;
  IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdateProps: IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdateProps;
  IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDeleteProps: IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDeleteProps;
  IEcommerceModuleStoreFindByIdAttributeFindByIdKeyCreateProps: IEcommerceModuleStoreFindByIdAttributeFindByIdKeyCreateProps;
  IEcommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdateProps: IEcommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdateProps;
  IEcommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDeleteProps: IEcommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDeleteProps;
  IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreateProps: IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreateProps;
  IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdateProps: IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdateProps;
  IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDeleteProps: IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDeleteProps;
  IEcommerceModuleCatalogContextProps: IEcommerceModuleCatalogContextProps;
  IEcommerceModuleStoreFindByIdAttributeSetProps: IEcommerceModuleStoreFindByIdAttributeSetProps;
  IEcommerceModuleProductFindByIdAttributeSetProps: IEcommerceModuleProductFindByIdAttributeSetProps;
  IEcommerceModuleStoreFindByIdOfferFindByIdAttributeSetProps: IEcommerceModuleStoreFindByIdOfferFindByIdAttributeSetProps;
  IPermissionDefaultsProps: IPermissionDefaultsProps;
  IDiagnosticEventsProps: IDiagnosticQuery;
  IDiagnosticSummaryProps: IDiagnosticQuery;
  IDiagnosticEventProps: string;
  IHostCacheRevalidateProps: IHostCacheRevalidateProps;
  IBlogModuleArticleFindByIdPrivateFileFindProps: IBlogModuleArticleFindByIdPrivateFileFindProps;
  IBlogModuleArticleFindByIdPrivateFileCreateProps: IBlogModuleArticleFindByIdPrivateFileCreateProps;
  IBlogModuleArticleFindByIdPrivateFileFindByIdRoleCreateProps: IBlogModuleArticleFindByIdPrivateFileFindByIdRoleCreateProps;
  IBlogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDeleteProps: IBlogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDeleteProps;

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
  IBillingModuleWalletFindResult: IBillingModuleWalletFindResult;
  IBillingModuleWalletCreateResult: IBillingModuleWalletCreateResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindResult: IEcommerceModuleStoreFindByIdBillingModuleWalletFindResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindResult: IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletOptionsResult: IEcommerceModuleStoreFindByIdBillingModuleWalletOptionsResult;
  IEcommerceModuleStoreFindByIdBillingModuleRevenueAccountCreateResult: IEcommerceModuleStoreFindByIdBillingModuleRevenueAccountCreateResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentCreateResult: IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentCreateResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindByIdEndResult: IEcommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindByIdEndResult;
  IEcommerceModuleStoreFindByIdOfferFindByIdPriceCreateResult: IEcommerceModuleStoreFindByIdOfferFindByIdPriceCreateResult;
  IEcommerceModuleStoreFindByIdOfferFindByIdPriceHistoryResult: IEcommerceModuleStoreFindByIdOfferFindByIdPriceHistoryResult;
  IBillingModuleWalletFindByIdResult: IBillingModuleWalletFindByIdResult;
  IBillingModuleTransactionFindResult: IBillingModuleTransactionFindResult;
  IBillingModuleTransactionCreateResult: IBillingModuleTransactionCreateResult;
  IBillingModuleTransactionFindByIdPlanCopyResult: IBillingModuleTransactionFindByIdPlanCopyResult;
  IBillingModuleTransactionFindByIdPlanCompleteResult: IBillingModuleTransactionFindByIdPlanCompleteResult;
  IBillingModuleTransactionFindByIdPlanCancelResult: IBillingModuleTransactionFindByIdPlanCancelResult;
  IBillingModuleTransactionFindByIdPlanFulfilResult: IBillingModuleTransactionFindByIdPlanFulfilResult;
  IBillingModuleTransactionFindByIdFactCorrectResult: IBillingModuleTransactionFindByIdFactCorrectResult;
  IBillingModuleTransactionFindByIdFactMatchResult: IBillingModuleTransactionFindByIdFactMatchResult;
  IBillingModuleWalletFindByIdHistoryResult: IBillingModuleWalletFindByIdHistoryResult;
  IBillingModuleWalletFindByIdTransferRecipientFindByIdResult: IBillingModuleWalletFindByIdTransferRecipientFindByIdResult;
  IBillingModuleWalletFindByIdCurrencyPolicyUpdateResult: IBillingModuleWalletFindByIdCurrencyPolicyUpdateResult;
  IBillingModuleWalletFindByIdTitleUpdateResult: IBillingModuleWalletFindByIdTitleUpdateResult;
  IBillingModuleWalletFindByIdServicingStartResult: IBillingModuleWalletFindByIdServicingStartResult;
  IBillingModuleWalletFindByIdServicingFindByIdEndResult: IBillingModuleWalletFindByIdServicingFindByIdEndResult;
  IBillingModuleWalletFindByIdTransferQuoteResult: IBillingModuleWalletFindByIdTransferQuoteResult;
  IBillingModuleWalletFindByIdTransferConfirmResult: IBillingModuleWalletFindByIdTransferConfirmResult;
  IBillingModuleWalletFindByIdExchangeQuoteResult: IBillingModuleWalletFindByIdExchangeQuoteResult;
  IBillingModuleWalletFindByIdExchangeConfirmResult: IBillingModuleWalletFindByIdExchangeConfirmResult;
  IBillingModuleWalletFindByIdOrderFindByIdPaymentPrepareResult: IBillingModuleWalletFindByIdOrderFindByIdPaymentPrepareResult;
  IBillingModuleWalletFindByIdOrderFindByIdPaymentConfirmResult: IBillingModuleWalletFindByIdOrderFindByIdPaymentConfirmResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdResult: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFindResult: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFindResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistoryResult: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistoryResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferRecipientFindByIdResult: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferRecipientFindByIdResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdCurrencyPolicyUpdateResult: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdCurrencyPolicyUpdateResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTitleUpdateResult: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTitleUpdateResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingStartResult: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingStartResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingFindByIdEndResult: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingFindByIdEndResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferQuoteResult: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferQuoteResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferConfirmResult: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferConfirmResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentPrepareResult: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentPrepareResult;
  IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentConfirmResult: IEcommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentConfirmResult;
  IEcommerceModuleOrderFindByIdWalletOptionsResult: IEcommerceModuleOrderFindByIdWalletOptionsResult;
  IEcommerceModuleOrderFindByIdSubscriptionRenewalCancelResult: IEcommerceModuleOrderFindByIdSubscriptionRenewalCancelResult;
  IEcommerceModuleOrderFindByIdPaymentFindResult: IEcommerceModuleOrderFindByIdPaymentFindResult;
  IEcommerceModuleStoreFindByIdOrderFindByIdPaymentFindResult: IEcommerceModuleStoreFindByIdOrderFindByIdPaymentFindResult;
  IEcommerceModuleStoreFindByIdOrderFindByIdPayoutAllocationCreateResult: IEcommerceModuleStoreFindByIdOrderFindByIdPayoutAllocationCreateResult;
  IEcommerceModuleStoreFindByIdOrderFindByIdWorkExpenseCreateResult: IEcommerceModuleStoreFindByIdOrderFindByIdWorkExpenseCreateResult;
  IEcommerceModuleStoreFindResult: IEcommerceModuleStoreFindResult;
  IEcommerceModuleStoreFindByIdResult: IEcommerceModuleStoreFindByIdResult;
  IEcommerceModuleStoreFindByIdCrmModuleTaskOptionsResult: IEcommerceModuleStoreFindByIdCrmModuleTaskOptionsResult;
  IEcommerceModuleStoreFindByIdProductCountResult: IEcommerceModuleStoreFindByIdProductCountResult;
  IEcommerceModuleStoreFindByIdOrderCountResult: IEcommerceModuleStoreFindByIdOrderCountResult;
  IEcommerceModuleStoreFindByIdCrmModuleTaskCountResult: IEcommerceModuleStoreFindByIdCrmModuleTaskCountResult;
  IEcommerceModuleStoreFindByIdProductFindResult: IEcommerceModuleStoreFindByIdProductFindResult;
  IEcommerceModuleStoreFindByIdProductFindByIdResult: IEcommerceModuleStoreFindByIdProductFindByIdResult;
  IEcommerceModuleStoreFindByIdProductCreateResult: IEcommerceModuleStoreFindByIdProductCreateResult;
  IEcommerceModuleStoreFindByIdProductFindByIdUpdateResult: IEcommerceModuleStoreFindByIdProductFindByIdUpdateResult;
  IEcommerceModuleStoreFindByIdProductFindByIdImageCreateResult: IEcommerceModuleStoreFindByIdProductFindByIdImageCreateResult;
  IEcommerceModuleStoreFindByIdProductFindByIdOfferCreateResult: IEcommerceModuleStoreFindByIdProductFindByIdOfferCreateResult;
  IEcommerceModuleStoreFindByIdCurrencyFindResult: IEcommerceModuleStoreFindByIdCurrencyFindResult;
  IEcommerceModuleStoreFindByIdDirectoryFindResult: IEcommerceModuleStoreFindByIdDirectoryFindResult;
  IEcommerceModuleStoreFindByIdDirectoryFindByIdResult: IEcommerceModuleStoreFindByIdDirectoryFindByIdResult;
  IEcommerceModuleStoreFindByIdDirectoryCreateResult: IEcommerceModuleStoreFindByIdDirectoryCreateResult;
  IEcommerceModuleStoreFindByIdDirectoryFindByIdUpdateResult: IEcommerceModuleStoreFindByIdDirectoryFindByIdUpdateResult;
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
  IProviderConnectionsResult: import("./provider-connections").IResult;
  IStoreAgentProviderConnectionsResult: Awaited<
    ReturnType<typeof storeAgentProviderConnections>
  >;
  IConnectStoreProviderResult: Awaited<ReturnType<typeof connectStoreProvider>>;
  IRotateStoreProviderResult: Awaited<ReturnType<typeof rotateStoreProvider>>;
  IRevokeStoreProviderResult: Awaited<ReturnType<typeof revokeStoreProvider>>;
  IAdminAgentProviderConnectionsResult: Awaited<
    ReturnType<typeof adminAgentProviderConnections>
  >;
  IConnectAdminProviderResult: Awaited<ReturnType<typeof connectAdminProvider>>;
  IRotateAdminProviderResult: Awaited<ReturnType<typeof rotateAdminProvider>>;
  IRevokeAdminProviderResult: Awaited<ReturnType<typeof revokeAdminProvider>>;
  IProviderAssociationSettingsResult: Awaited<
    ReturnType<typeof providerAssociationSettings>
  >;
  IReconcileStoreProviderResult: Awaited<
    ReturnType<typeof reconcileStoreProvider>
  >;
  IFundStoreProviderResult: Awaited<ReturnType<typeof fundStoreProvider>>;

  IOrderPaymentProviderResult: IOrderPaymentProviderResult;
  IOrderPaymentCheckResult: IOrderPaymentCheckResult;
  IOrderPaymentWebhookResult: IOrderPaymentWebhookResult;
  IEcommerceModuleStoreCreateResult: IEcommerceModuleStoreCreateResult;
  IEcommerceModuleStoreFindByIdUpdateResult: IEcommerceModuleStoreFindByIdUpdateResult;
  IEcommerceModuleStoreFindByIdDeleteResult: IEcommerceModuleStoreFindByIdDeleteResult;
  IEcommerceModuleCatalogProductUpdateResult: IEcommerceModuleCatalogProductUpdateResult;
  IEcommerceModuleCatalogProductDeleteResult: IEcommerceModuleCatalogProductDeleteResult;
  IEcommerceModuleStoreFindByIdOfferCreateResult: IEcommerceModuleStoreFindByIdOfferCreateResult;
  IEcommerceModuleStoreFindByIdOfferFindByIdUpdateResult: IEcommerceModuleStoreFindByIdOfferFindByIdUpdateResult;
  IEcommerceModuleStoreFindByIdOfferFindByIdDeleteResult: IEcommerceModuleStoreFindByIdOfferFindByIdDeleteResult;
  IEcommerceModuleStoreFindByIdOfferFindByIdLinkCreateResult: IEcommerceModuleStoreFindByIdOfferFindByIdLinkCreateResult;
  IEcommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdateResult: IEcommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdateResult;
  IEcommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDeleteResult: IEcommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDeleteResult;
  IEcommerceModuleStoreFindByIdAttributeFindByIdUpdateResult: IEcommerceModuleStoreFindByIdAttributeFindByIdUpdateResult;
  IEcommerceModuleStoreFindByIdAttributeFindByIdDeleteResult: IEcommerceModuleStoreFindByIdAttributeFindByIdDeleteResult;
  IEcommerceModuleStoreFindByIdAttributeLinkCreateResult: IEcommerceModuleStoreFindByIdAttributeLinkCreateResult;
  IEcommerceModuleStoreFindByIdAttributeLinkFindByIdUpdateResult: IEcommerceModuleStoreFindByIdAttributeLinkFindByIdUpdateResult;
  IEcommerceModuleStoreFindByIdAttributeLinkFindByIdDeleteResult: IEcommerceModuleStoreFindByIdAttributeLinkFindByIdDeleteResult;
  IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreateResult: IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreateResult;
  IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdateResult: IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdateResult;
  IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDeleteResult: IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDeleteResult;
  IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreateResult: IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreateResult;
  IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdateResult: IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdateResult;
  IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDeleteResult: IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDeleteResult;
  IEcommerceModuleStoreFindByIdAttributeFindByIdKeyCreateResult: IEcommerceModuleStoreFindByIdAttributeFindByIdKeyCreateResult;
  IEcommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdateResult: IEcommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdateResult;
  IEcommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDeleteResult: IEcommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDeleteResult;
  IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreateResult: IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreateResult;
  IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdateResult: IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdateResult;
  IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDeleteResult: IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDeleteResult;
  IEcommerceModuleCatalogContextResult: IEcommerceModuleCatalogContextResult;
  IEcommerceModuleStoreFindByIdAttributeSetResult: IEcommerceModuleStoreFindByIdAttributeSetResult;
  IEcommerceModuleProductFindByIdAttributeSetResult: IEcommerceModuleProductFindByIdAttributeSetResult;
  IEcommerceModuleStoreFindByIdOfferFindByIdAttributeSetResult: IEcommerceModuleStoreFindByIdOfferFindByIdAttributeSetResult;
  ICreatePublicReadPermissionResult: ICreatePublicReadPermissionResult;
  IPermissionDefaultsResult: IPermissionDefaultsResult;
  IDiagnosticEventsResult: IDiagnosticPage;
  IDiagnosticSummaryResult: IDiagnosticSummary;
  IDiagnosticEventResult: IDiagnosticDetail;
  IHostCacheRevalidateResult: IHostCacheRevalidateResult;
  IBlogModuleArticleFindByIdPrivateFileFindResult: IBlogModuleArticleFindByIdPrivateFileFindResult;
  IBlogModuleArticleFindByIdPrivateFileCreateResult: IBlogModuleArticleFindByIdPrivateFileCreateResult;
  IBlogModuleArticleFindByIdPrivateFileFindByIdRoleCreateResult: IBlogModuleArticleFindByIdPrivateFileFindByIdRoleCreateResult;
  IBlogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDeleteResult: IBlogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDeleteResult;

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
  privateMediaResponse,
  queueWorkKnowledgeIndex: executionApi.queueKnowledgeIndex,
  socialModuleProfileChatCoverContent,
  ecommerceModuleStoreFind,
  ecommerceModuleStoreFindById,
  ecommerceModuleStoreFindByIdCrmModuleTaskOptions,
  ecommerceModuleStoreFindByIdProductCount,
  ecommerceModuleStoreFindByIdOrderCount,
  ecommerceModuleStoreFindByIdCrmModuleTaskCount,
  ecommerceModuleStoreFindByIdProductFind,
  ecommerceModuleStoreFindByIdProductFindById,
  ecommerceModuleStoreFindByIdProductCreate,
  ecommerceModuleStoreFindByIdProductFindByIdUpdate,
  ecommerceModuleStoreFindByIdProductFindByIdImageCreate,
  ecommerceModuleStoreFindByIdProductFindByIdOfferCreate,
  ecommerceModuleStoreFindByIdCurrencyFind,
  ecommerceModuleStoreFindByIdDirectoryFind,
  ecommerceModuleStoreFindByIdDirectoryFindById,
  ecommerceModuleStoreFindByIdDirectoryCreate,
  ecommerceModuleStoreFindByIdDirectoryFindByIdUpdate,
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
  billingModuleWalletFind,
  billingModuleWalletCreate,
  ecommerceModuleStoreFindByIdBillingModuleWalletFind,
  ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFind,
  ecommerceModuleStoreFindByIdBillingModuleWalletOptions,
  ecommerceModuleStoreFindByIdBillingModuleRevenueAccountCreate,
  ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentCreate,
  ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindByIdEnd,
  ecommerceModuleStoreFindByIdOfferFindByIdPriceCreate,
  ecommerceModuleStoreFindByIdOfferFindByIdPriceHistory,
  billingModuleWalletFindById,
  billingModuleTransactionFind,
  billingModuleTransactionCreate,
  billingModuleTransactionFindByIdPlanCopy,
  billingModuleTransactionFindByIdPlanComplete,
  billingModuleTransactionFindByIdPlanCancel,
  billingModuleTransactionFindByIdPlanFulfil,
  billingModuleTransactionFindByIdFactCorrect,
  billingModuleTransactionFindByIdFactMatch,
  billingModuleWalletFindByIdHistory,
  billingModuleWalletFindByIdTransferRecipientFindById,
  billingModuleWalletFindByIdCurrencyPolicyUpdate,
  billingModuleWalletFindByIdTitleUpdate,
  billingModuleWalletFindByIdServicingStart,
  billingModuleWalletFindByIdServicingFindByIdEnd,
  billingModuleWalletFindByIdTransferQuote,
  billingModuleWalletFindByIdTransferConfirm,
  billingModuleWalletFindByIdExchangeQuote,
  billingModuleWalletFindByIdExchangeConfirm,
  billingModuleWalletFindByIdOrderFindByIdPaymentPrepare,
  billingModuleWalletFindByIdOrderFindByIdPaymentConfirm,
  ecommerceModuleStoreFindByIdBillingModuleWalletFindById,
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFind,
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistory,
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferRecipientFindById,
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdCurrencyPolicyUpdate,
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTitleUpdate,
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingStart,
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingFindByIdEnd,
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferQuote,
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferConfirm,
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentPrepare,
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentConfirm,
  ecommerceModuleOrderFindByIdWalletOptions,
  ecommerceModuleOrderFindByIdSubscriptionRenewalCancel,
  ecommerceModuleOrderFindByIdPaymentFind,
  ecommerceModuleStoreFindByIdOrderFindByIdPaymentFind,
  ecommerceModuleStoreFindByIdOrderFindByIdPayoutAllocationCreate,
  ecommerceModuleStoreFindByIdOrderFindByIdWorkExpenseCreate,
  ecommerceModuleOrderPaymentProvider,
  ecommerceModuleOrderPaymentCheck,
  ecommerceModuleOrderPaymentWebhook,
  ecommerceModuleStoreCreate,
  ecommerceModuleStoreFindByIdUpdate,
  ecommerceModuleStoreFindByIdDelete,
  ecommerceModuleCatalogProductUpdate,
  ecommerceModuleCatalogProductDelete,
  ecommerceModuleStoreFindByIdOfferCreate,
  ecommerceModuleStoreFindByIdOfferFindByIdUpdate,
  ecommerceModuleStoreFindByIdOfferFindByIdDelete,
  ecommerceModuleStoreFindByIdOfferFindByIdLinkCreate,
  ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdate,
  ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDelete,
  ecommerceModuleStoreFindByIdAttributeFindByIdUpdate,
  ecommerceModuleStoreFindByIdAttributeFindByIdDelete,
  ecommerceModuleStoreFindByIdAttributeLinkCreate,
  ecommerceModuleStoreFindByIdAttributeLinkFindByIdUpdate,
  ecommerceModuleStoreFindByIdAttributeLinkFindByIdDelete,
  ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreate,
  ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdate,
  ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDelete,
  ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreate,
  ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdate,
  ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDelete,
  ecommerceModuleStoreFindByIdAttributeFindByIdKeyCreate,
  ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdate,
  ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDelete,
  ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreate,
  ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdate,
  ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDelete,
  ecommerceModuleCatalogContext,
  ecommerceModuleStoreFindByIdAttributeSet,
  ecommerceModuleProductFindByIdAttributeSet,
  ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet,
  createPublicReadPermission,
  permissionDefaults,
  diagnosticEvent,
  diagnosticEvents,
  diagnosticSummary,
  hostCacheRevalidate,
  blogModuleArticleFindByIdPrivateFileFind,
  blogModuleArticleFindByIdPrivateFileCreate,
  blogModuleArticleFindByIdPrivateFileFindByIdRoleCreate,
  blogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDelete,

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
