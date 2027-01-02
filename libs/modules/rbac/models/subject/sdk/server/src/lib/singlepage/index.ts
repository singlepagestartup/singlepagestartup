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
  /** @summary Process a private Telegram checkout button callback for a customer task. The bot service supplies operator authorization. */
  customerWorkTelegramCheckout,
  /** @summary Read a buyer's current work task and conversation by store and task ID. */
  customerWork,
  /** @summary Check whether the selected store offer can accept new work and read its current funding terms. */
  customerWorkAvailability,
  /** @summary Find the buyer's work discussion for an order in this store. Return null if no discussion exists. */
  customerWorkForOrder,
  /** @summary Open a work conversation by thread ID after verifying the caller's participation. */
  customerWorkForThread,
  /** @summary Download one attachment of a specific message in a work thread the caller participates in. */
  customerWorkAttachment,
  /** @summary Open a buyer conversation about a particular store offer and return the current work view. */
  askCustomerWork,
  /** @summary Add the selected offer and its purchase options to the buyer's work conversation in this store. Use an operation key for retries. */
  addCustomerWork,
  /** @summary Open the buyer's cart discussion for the selected product and store offer. */
  openCustomerCartDiscussion,
  /** @summary Enter the buyer's discussion for a particular order and its linked work task. */
  enterCustomerOrderDiscussion,
  /** @summary Begin checkout for the buyer's work task and return the next state of the conversation. */
  beginCustomerCheckout,
  /** @summary Submit the buyer's answer to a specific checkout question in the task conversation. */
  answerCustomerCheckout,
  /** @summary Accept the proposed cart from a buyer conversation using its task and proposal IDs. */
  confirmCustomerCart,
  /** @summary Post a message from the buyer to the current work task and return the updated conversation. */
  sendCustomerWorkMessage,
  /** @summary Ask for a human handoff in the buyer's current work task. */
  requestCustomerHandoff,
  /** @summary Authorize the quoted work budget using the selected price and optional wallet or spending ceiling. */
  approveCustomerBudget,
  /** @summary Save a personal note in the buyer's work conversation so it can be recalled later. */
  rememberCustomerWork,
  /** @summary Delete a personal note from the buyer's task using the note's source ID. */
  forgetCustomerWork,
  /** @summary Edit a buyer's personal note in a work conversation by task and note source ID. */
  updateCustomerWorkNote,
  /** @summary List the buyer's available storefront conversations, optionally filtered by store. */
  storefrontConversations,
  /** @summary Process a storefront dialog turn, such as a message or button selection, and return the next state with any resulting actions. */
  storefrontDialog,
  /** @summary Start or reopen a store consultation for the visitor, optionally about a specific product. */
  storefrontOpenConsultation,
  /** @summary Start a buyer order for a storefront product and return its conversation. */
  storefrontOrderProduct,
  /** @summary Start an order from a product recommendation in a specific storefront message. */
  storefrontOrderRecommendation,
  /** @summary Record a buyer's reply to an order button on a product recommendation and return the order conversation. */
  storefrontDialogOrder,
  /** @summary Resume a storefront conversation by selecting a task belonging to the current buyer and store. */
  storefrontResume,
  /** @summary Clear the buyer's active storefront selection while preserving the conversation history. */
  storefrontExit,
  orderWork,
  /** @summary Download a protected file after the API checks the caller's access to its contents. */
  protectedFileContent,
  /** @summary Check access to a protected file and fetch its content headers without downloading the bytes. */
  protectedFileContentHeaders,
  /** @summary Stream a protected media response using the original request's authorization, range and conditional headers. */
  privateMediaResponse,
  /** @summary Queue an indexing run for the current Subject's knowledge task in a particular store. */
  queueWorkKnowledgeIndex: executionApi.queueKnowledgeIndex,
  /** @summary Download the cover image of a chat accessible through the specified profile. */
  socialModuleProfileChatCoverContent,
  /** @summary List stores associated with the caller and their memberships. */
  ecommerceModuleStoreFind,
  /** @summary Read the caller's membership and store details for a single store. */
  ecommerceModuleStoreFindById,
  /** @summary List the store's task participants and employees, with available offers, products and stage models when applicable. */
  ecommerceModuleStoreFindByIdCrmModuleTaskOptions,
  /** @summary Count the store's products matching the current catalogue filters. */
  ecommerceModuleStoreFindByIdProductCount,
  /** @summary Count the selected store's orders matching the requested filters. */
  ecommerceModuleStoreFindByIdOrderCount,
  /** @summary Count CRM tasks matching the current store and task filters. */
  ecommerceModuleStoreFindByIdCrmModuleTaskCount,
  /**
   * @summary Search the store's products by text and return a page of results.
   * @mcpReadOnly
   */
  ecommerceModuleStoreFindByIdProductFind,
  /**
   * @summary Load the product editor details for a product available through the selected store.
   * @mcpReadOnly
   */
  ecommerceModuleStoreFindByIdProductFindById,
  /** @summary Create a new product and its first store offer together, with optional images, pricing and stock. */
  ecommerceModuleStoreFindByIdProductCreate,
  /** @summary Save the store product editor's changes, including product details or its assigned workflow. Use the expected version when editing existing data. */
  ecommerceModuleStoreFindByIdProductFindByIdUpdate,
  /** @summary Upload an image for a store product and return the updated product details. */
  ecommerceModuleStoreFindByIdProductFindByIdImageCreate,
  /** @summary Create a priced offer for an existing product in the store, including the requested stock and sales settings. */
  ecommerceModuleStoreFindByIdProductFindByIdOfferCreate,
  /** @summary List the currencies available for the selected store. */
  ecommerceModuleStoreFindByIdCurrencyFind,
  /** @summary Search a store catalogue directory by kind and text and return a page of matching entries. */
  ecommerceModuleStoreFindByIdDirectoryFind,
  /** @summary Read a category, attribute key or attribute by its directory kind and record ID in this store. */
  ecommerceModuleStoreFindByIdDirectoryFindById,
  /** @summary Add a category, attribute key or attribute value through the store catalogue directory. */
  ecommerceModuleStoreFindByIdDirectoryCreate,
  /** @summary Edit a catalogue directory entry using its last known timestamp. Shared keys and categories require their own write permission. */
  ecommerceModuleStoreFindByIdDirectoryFindByIdUpdate,
  /**
   * @summary Browse the selected store's customer orders with pagination and filters.
   * @mcpReadOnly
   */
  ecommerceModuleStoreFindByIdOrderFind,
  /**
   * @summary Read a single order from the seller's view in the selected store.
   * @mcpReadOnly
   */
  ecommerceModuleStoreFindByIdOrderFindById,
  /** @summary Browse customers associated with the store using the requested page and filters. */
  ecommerceModuleStoreFindByIdCustomerFind,
  /** @summary Open one customer's record within the store the caller manages. */
  ecommerceModuleStoreFindByIdCustomerFindById,
  /** @summary List employees available in the selected store. */
  ecommerceModuleStoreFindByIdEmployeeFind,
  /** @summary Read an employee's profile and work settings through their store membership. */
  ecommerceModuleStoreFindByIdEmployeeFindById,
  /** @summary List CRM funnels in the selected store for the caller's workspace. */
  ecommerceModuleStoreFindByIdCrmModuleFunnelFind,
  /** @summary Load a store's CRM funnel by slug to inspect its stages and current settings. */
  ecommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug,
  /** @summary List the store's CRM tasks with the requested filters and pagination. */
  ecommerceModuleStoreFindByIdCrmModuleTaskFind,
  /** @summary Open the details of one CRM task belonging to the selected store. */
  ecommerceModuleStoreFindByIdCrmModuleTaskFindById,
  /** @summary List the store offers available for starting CRM work. */
  ecommerceModuleStoreFindByIdCrmModuleTaskOfferFind,
  /** @summary Read a particular discussion thread in the store task's chat. */
  ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById,
  /** @summary Send text and optional files to an existing store task thread. Reuse the operation key when retrying the message. */
  ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate,
  /** @summary Download an attachment from one message in a store task's chat thread. */
  ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindById,
  /** @summary Download a work artifact belonging to the specified task thread. */
  ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById,
  /** @summary Hire an AI employee for the store and initialize its work account. Reuse the operation key on retry. */
  ecommerceModuleStoreFindByIdEmployeeCreate,
  /** @summary Change the wallet used for this employee's work payouts. */
  ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate,
  /** @summary Open the manager's staff chat with the selected employee. */
  ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen,
  /** @summary Start a separate named discussion with the store employee inside the staff chat. */
  ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate,
  /** @summary Join the chat for a store task so the authorized employee can participate in the discussion. */
  ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoin,
  /** @summary Open the work discussion for a store order and optionally include selected participants. */
  ecommerceModuleStoreFindByIdOrderFindByIdWorkOpen,
  /** @summary Start a question about a store offer and return the task, chat and thread IDs for the selected participants. */
  ecommerceModuleStoreFindByIdOfferFindByIdQuestionCreate,
  /** @summary Add one unit of the offer to the cart and open the resulting task discussion with optional participants. */
  ecommerceModuleStoreFindByIdOfferFindByIdCartAdd,
  /** @summary Register a fulfilment stage for a store order through its linked CRM task. */
  ecommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreate,
  /** @summary Create a CRM funnel for a store's consultation, service or product workflow. */
  ecommerceModuleStoreFindByIdCrmModuleFunnelCreate,
  /** @summary Save changes to the store funnel's settings against the revision the editor loaded. */
  ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdate,
  /** @summary Add a stage to the selected store funnel using its current revision. */
  ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate,
  /** @summary Change a stage's settings within the store funnel and check the supplied revision. */
  ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate,
  /** @summary Reorder a stage within the store funnel without editing the stage's settings. */
  ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdate,
  /** @summary Remove one stage from a store funnel using the current funnel revision. */
  ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete,
  /** @summary Apply a CRM workflow action to a task at its expected revision and record the reason for the transition. */
  ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate,
  /** @summary Change the employee assigned to a store task using an operation key for retries. */
  ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate,
  /** @summary Read the AI provider connections associated with one employee in the specified store. */
  storeAgentProviderConnections,
  /** @summary Connect a provider account to a store employee using the store's protected credential settings. */
  connectStoreProvider,
  /** @summary Replace a credential for a store employee's provider connection through the secure settings form. */
  rotateStoreProvider,
  /** @summary Revoke the selected store employee's provider connection using its expected version. */
  revokeStoreProvider,
  /** @summary Read the AI provider connections associated with an agent in the administrator's settings. */
  adminAgentProviderConnections,
  /** @summary Save a provider credential for an administrator-managed agent through the protected connection settings. */
  connectAdminProvider,
  /** @summary Replace a credential on an administrator-managed agent connection through the secure settings form. */
  rotateAdminProvider,
  /** @summary Revoke the selected administrator-managed agent connection using its expected version. */
  revokeAdminProvider,
  /** @summary Inspect the store's provider connections and associated activity, optionally paging back through earlier records. */
  providerConnections,
  /** @summary Read the provider association settings for the selected store to configure which connections employees can use. */
  providerAssociationSettings,
  /** @summary Reconcile a store provider execution with the provider's reported charge or evidence of no charge. This can affect billing. */
  reconcileStoreProvider,
  /** @summary Supply funds for a specific AI work execution through the store's provider connection. Reuse the operation key on retry. */
  fundStoreProvider,
  /** @summary List the caller's personal wallets and their account overview. */
  billingModuleWalletFind,
  /** @summary Open a personal wallet with a title and selected currencies. */
  billingModuleWalletCreate,
  /** @summary List the accounts available to the caller for this store. */
  ecommerceModuleStoreFindByIdBillingModuleWalletFind,
  /** @summary List the store's wallet assignments to see which accounts serve each role. */
  ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFind,
  /** @summary List currencies and servicing banks available when configuring the store's accounts. */
  ecommerceModuleStoreFindByIdBillingModuleWalletOptions,
  /** @summary Create a revenue account for a managed store in the requested currency. */
  ecommerceModuleStoreFindByIdBillingModuleRevenueAccountCreate,
  /** @summary Assign a wallet to a store role such as revenue, work funding, exchange, settlement or commission. */
  ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentCreate,
  /** @summary End the specified wallet assignment for a store. This leaves the wallet itself in place. */
  ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindByIdEnd,
  /** @summary Record new pricing terms for a store offer, including currency or currency pair and applicable fees. */
  ecommerceModuleStoreFindByIdOfferFindByIdPriceCreate,
  /** @summary Read the history of price terms recorded for a specific store offer. */
  ecommerceModuleStoreFindByIdOfferFindByIdPriceHistory,
  /** @summary Read a single personal wallet by ID, including its balances and currency settings. */
  billingModuleWalletFindById,
  /** @summary List the caller's planned, recorded and posted transactions for a period with statement filters and pagination. */
  billingModuleTransactionFind,
  /** @summary Record planned income or expense in the personal statement. This neither moves funds nor schedules a payment. */
  billingModuleTransactionCreate,
  /** @summary Copy a plan to a new date as an independent open plan. */
  billingModuleTransactionFindByIdPlanCopy,
  /** @summary Close a plan after at least one fulfilment, even if the amount differs from the original plan. */
  billingModuleTransactionFindByIdPlanComplete,
  /** @summary Cancel the unfulfilled remainder of a plan while keeping all recorded facts. */
  billingModuleTransactionFindByIdPlanCancel,
  /** @summary Allocate an amount from a source transaction to a plan. Choose whether to close the remaining balance. */
  billingModuleTransactionFindByIdPlanFulfil,
  /** @summary Correct a recorded transaction and its allocations while retaining the previous version for history. */
  billingModuleTransactionFindByIdFactCorrect,
  /** @summary Match a recorded entry to an unused posted movement of the same direction, amount and currency to prevent double counting. */
  billingModuleTransactionFindByIdFactMatch,
  /** @summary Read a page of operation receipts for a personal wallet, with the cursor for the next page. */
  billingModuleWalletFindByIdHistory,
  /** @summary Check a recipient wallet for the selected currency and return its bank ID when available. */
  billingModuleWalletFindByIdTransferRecipientFindById,
  /** @summary Change which currencies the selected personal wallet supports. */
  billingModuleWalletFindByIdCurrencyPolicyUpdate,
  /** @summary Rename a personal wallet without changing its balances. */
  billingModuleWalletFindByIdTitleUpdate,
  /** @summary Assign a bank to service the personal wallet. */
  billingModuleWalletFindByIdServicingStart,
  /** @summary End the specified bank servicing assignment for a personal wallet. */
  billingModuleWalletFindByIdServicingFindByIdEnd,
  /** @summary Calculate the debit and credit for a proposed personal wallet transfer before sending money. */
  billingModuleWalletFindByIdTransferQuote,
  /** @summary Send funds from the personal wallet using a transfer quote. Optionally apply the payment to a plan. */
  billingModuleWalletFindByIdTransferConfirm,
  /** @summary Quote a currency conversion in a personal wallet before committing funds. */
  billingModuleWalletFindByIdExchangeQuote,
  /** @summary Execute a previously quoted currency exchange in the personal wallet. Reuse the operation key on retry. */
  billingModuleWalletFindByIdExchangeConfirm,
  /** @summary Prepare an order payment from a personal wallet and review the amounts and subscription terms before confirmation. */
  billingModuleWalletFindByIdOrderFindByIdPaymentPrepare,
  /** @summary Confirm a prepared order payment from the personal wallet using its payment intent and operation key. This can move funds. */
  billingModuleWalletFindByIdOrderFindByIdPaymentConfirm,
  /** @summary Open one wallet within the selected store and read its account details. */
  ecommerceModuleStoreFindByIdBillingModuleWalletFindById,
  /** @summary List transfer offers available to the specified store wallet before requesting a quote. */
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFind,
  /** @summary Read a page of financial receipts for the selected store wallet. */
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistory,
  /** @summary Check the destination wallet and bank for a transfer in the specified currency from this store wallet. */
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferRecipientFindById,
  /** @summary Change the currencies allowed for a wallet managed through this store. */
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdCurrencyPolicyUpdate,
  /** @summary Rename the selected store wallet. */
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTitleUpdate,
  /** @summary Choose a bank to service the selected store wallet. */
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingStart,
  /** @summary End the specified bank servicing assignment for a wallet within this store. */
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdServicingFindByIdEnd,
  /** @summary Quote a transfer from the store wallet so the sender can review the debit, credit and fees before confirmation. */
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferQuote,
  /** @summary Execute a quoted transfer from the store wallet. Reuse the operation key on retry to avoid a second payment. */
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferConfirm,
  /** @summary Prepare a payment from a store wallet for the specified order and return the terms for review. */
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentPrepare,
  /** @summary Confirm a prepared order payment from the store wallet using the payment intent and operation key. This can move funds. */
  ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentConfirm,
  /** @summary List eligible wallets and review payment or renewal terms for an order in a chosen currency. */
  ecommerceModuleOrderFindByIdWalletOptions,
  /** @summary Stop future renewals for the selected subscription order. */
  ecommerceModuleOrderFindByIdSubscriptionRenewalCancel,
  /** @summary List payment movements for one of the buyer's orders. */
  ecommerceModuleOrderFindByIdPaymentFind,
  /** @summary List payment movements for a customer order as the managing store. */
  ecommerceModuleStoreFindByIdOrderFindByIdPaymentFind,
  /** @summary Attribute part of a payout transaction to a store order or one order line. */
  ecommerceModuleStoreFindByIdOrderFindByIdPayoutAllocationCreate,
  /** @summary Record the portion of a work expense transaction attributable to a store order or line. */
  ecommerceModuleStoreFindByIdOrderFindByIdWorkExpenseCreate,
  /** @summary Dispatch a prepared payment intent to the selected provider using the payment intent ID and trusted checkout details. Requires operator authorization. */
  ecommerceModuleOrderPaymentProvider,
  /** @summary Check and reconcile the status of a payment intent using its payment intent ID. Requires operator authorization. */
  ecommerceModuleOrderPaymentCheck,
  /** @summary Process an incoming Telegram Stars payment notification in the payment webhook flow. */
  ecommerceModuleOrderPaymentWebhook,
  /** @summary Create a store and register the caller as its owner. */
  ecommerceModuleStoreCreate,
  /** @summary Edit the managed store's details, such as its localized title or slug. */
  ecommerceModuleStoreFindByIdUpdate,
  /** @summary Delete the managed store by ID. Check dependent resources before removal. */
  ecommerceModuleStoreFindByIdDelete,
  /** @summary Edit a product shared by catalogue offers using its product ID. Store-specific prices belong to offers. */
  ecommerceModuleCatalogProductUpdate,
  /** @summary Remove a product from the caller's managed catalogue by product ID. To remove just one store offer, use the offer deletion method. */
  ecommerceModuleCatalogProductDelete,
  /** @summary Create the store-to-product offer record for an existing product with a specific SKU and offer settings. */
  ecommerceModuleStoreFindByIdOfferCreate,
  /** @summary Edit an existing offer's SKU, settings or other offer fields for its parent store. */
  ecommerceModuleStoreFindByIdOfferFindByIdUpdate,
  /** @summary Remove an offer from its parent store. Use product deletion only when the product itself should be removed. */
  ecommerceModuleStoreFindByIdOfferFindByIdDelete,
  /** @summary Link the selected store offer to another offer using the target store-to-product ID. */
  ecommerceModuleStoreFindByIdOfferFindByIdLinkCreate,
  /** @summary Edit the relationship settings between the source offer and its linked target. */
  ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdate,
  /** @summary Remove the relationship between two offers by link ID, keeping both offers. */
  ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDelete,
  /** @summary Change the stored attribute value or fields within a managed store. Check other uses of the same attribute first. */
  ecommerceModuleStoreFindByIdAttributeFindByIdUpdate,
  /** @summary Delete the attribute record in the managed store. Use a link deletion method to detach it from just one item. */
  ecommerceModuleStoreFindByIdAttributeFindByIdDelete,
  /** @summary Attach an existing attribute to a store by attribute ID. Use AttributeSet to supply a new value by key. */
  ecommerceModuleStoreFindByIdAttributeLinkCreate,
  /** @summary Edit how a linked attribute is placed or displayed on the store using the link ID. */
  ecommerceModuleStoreFindByIdAttributeLinkFindByIdUpdate,
  /** @summary Detach an attribute from the store using the store-to-attribute link ID. */
  ecommerceModuleStoreFindByIdAttributeLinkFindByIdDelete,
  /** @summary Connect an existing attribute to a product in the managed store by attribute ID. */
  ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreate,
  /** @summary Change the placement or display settings of an existing product-to-attribute link. */
  ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdate,
  /** @summary Detach one product attribute using the product-to-attribute association ID. */
  ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDelete,
  /** @summary Attach an existing attribute by ID to the selected store offer. For a new value by key use the offer AttributeSet method. */
  ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreate,
  /** @summary Edit the placement or display settings of an existing offer-to-attribute link. */
  ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdate,
  /** @summary Detach one attribute from an offer using its association ID within the store. */
  ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDelete,
  /** @summary Assign an existing attribute key to the selected store attribute so its value can be identified by that key. */
  ecommerceModuleStoreFindByIdAttributeFindByIdKeyCreate,
  /** @summary Edit the association between an attribute and its key without editing the shared key definition. */
  ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdate,
  /** @summary Detach a key from the selected attribute using the key association ID. */
  ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDelete,
  /** @summary Associate a billing currency with an existing attribute in the managed store. Use the attribute ID and the currency ID. */
  ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreate,
  /** @summary Edit the settings of an existing attribute-to-currency association in the managed store. */
  ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdate,
  /** @summary Remove a currency association from the selected store attribute using the association ID. */
  ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDelete,
  /**
   * @summary List the caller's manageable stores, products, offers and attributes. Match the attribute owner to the store, product or offer ID before a catalog change. To set a value, search for AttributeSet.
   * @mcpReadOnly
   */
  ecommerceModuleCatalogContext,
  /** @summary Set a catalog attribute for the whole store by key and value type, such as a rate used in pricing formulas. */
  ecommerceModuleStoreFindByIdAttributeSet,
  /** @summary Set a text, numeric or formula attribute on a product in the managed catalog. Use the offer method for a value specific to one store listing. */
  ecommerceModuleProductFindByIdAttributeSet,
  /** @summary Set a text, numeric or formula attribute on one offer in the store catalog, such as price, stock or volume. Supply the parent store and its offer ID. The caller must manage that store. */
  ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet,
  /** @summary Create a public read Permission for a specific resource route and ID. This can make a record visible to guests. */
  createPublicReadPermission,
  /** @summary Read default Permission definitions for configuring access. This does not grant those permissions to the caller. */
  permissionDefaults,
  /** @summary Inspect one diagnostic event by ID to investigate a particular failure. */
  diagnosticEvent,
  /** @summary Search a time range for diagnostic events by route, status or text and return a page of matches. */
  diagnosticEvents,
  /** @summary Summarize diagnostic activity over a time range using the selected scope and filters. */
  diagnosticSummary,
  /** @summary Request a Host cache refresh so readers can see updated site content. */
  hostCacheRevalidate,
  /** @summary List an article's private file placements and their reader roles for administration. */
  blogModuleArticleFindByIdPrivateFileFind,
  /** @summary Upload a private article file in the administrator's editor and assign its first reader role and display order. */
  blogModuleArticleFindByIdPrivateFileCreate,
  /** @summary Allow an additional role to read a private file already attached to this article. */
  blogModuleArticleFindByIdPrivateFileFindByIdRoleCreate,
  /** @summary Revoke a role's access to this article file while preserving other reader grants. */
  blogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDelete,

  /** @summary Publish immediately under the caller's automatically selected personal profile, optionally in a category. This legacy operation does not create an editable draft. Use createArticle for My publications and articles with Website Builder widgets. */
  blogModuleArticleCreate,
  /** @summary Freeze the selected subscription period using the order's last known update timestamp. Requires operator authorization. */
  ecommerceModuleOrderFreezeSubscriptionPeriod,
  /** @summary Upload files or remove selected file IDs from a managed participant's knowledge source. */
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesUpdate,
  /** @summary List the files attached to one knowledge source for the managed chat participant. */
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdFilesFind,
  ...factory<IModel>({
    route,
    host: serverHost,
    options,
    params: query,
  }),

  /** @summary Request a notification for this Subject using the supplied topic, template and event data. */
  notify,
  /** @summary Process pending ecommerce orders for the caller. Only the operator can run the system-wide check without a Subject ID. */
  check,
  /** @summary Clean up eligible anonymous accounts and report deletion, retention and failure counts. */
  deleteAnonymous,
  /** @summary Process an incoming Telegram storefront turn using the trusted bot transport. */
  telegramStorefront,
  /** @summary Initialize the Telegram user's account, personal agent, profiles and chat for an incoming bot conversation. Requires operator authorization. */
  telegramBootstrap,
  /** @summary Synchronize the Subject's roles with Telegram membership status and report added and removed role IDs. */
  telegramSyncMembership,

  /** @summary Start checkout directly from a product and selected offer with the buyer's provider and delivery options. */
  ecommerceModuleProductCheckout,
  /** @summary Add a purchase to the caller's orders using the selected quantity, offer and checkout options. */
  ecommerceModuleOrderCreate,
  /** @summary Preview, apply or save the buyer's option selections for an order line. */
  ecommerceModuleOrderSelection,
  /** @summary Repeat a previous order, optionally for the next subscription period. */
  ecommerceModuleOrderRepeat,
  /** @summary Open the buyer's support discussion for an order and return the chat and thread IDs. */
  ecommerceModuleOrderSupport,
  /** @summary Update quantities of existing order lines or change the buyer's selected billing currency. */
  ecommerceModuleOrderUpdate,
  /** @summary Remove the specified order belonging to the caller. */
  ecommerceModuleOrderDelete,
  /** @summary Start checkout for selected orders or order lines with a payment provider and buyer email. */
  ecommerceModuleOrderCheckout,
  /** @summary Calculate the buyer's totals by billing currency with the contributing orders. */
  ecommerceModuleOrderTotal,
  /** @summary Read the buyer's total order quantity for the requested selection. */
  ecommerceModuleOrderQuantity,
  /** @summary Start checkout for one existing order by its ID. */
  ecommerceModuleOrderIdCheckout,
  /** @summary List orders belonging to the current buyer using the requested filters. */
  ecommerceModuleOrderList,
  /** @summary List the product lines linked to the buyer's orders. */
  ecommerceModuleOrdersToProductsList,

  /** @summary List sign-in identities connected to the current account. */
  identityFind,
  /** @summary Change the settings of a linked identity. Use the email verification flow to replace its address. */
  identityUpdate,
  /** @summary Add a login identity to the current account. */
  identityCreate,
  /** @summary Remove a connected identity from the caller's account. This can affect sign-in options. */
  identityDelete,

  /** @summary Identify the current Subject from the session and read its authentication status. */
  authenticationMe,
  /** @summary Initialize the browser's Subject session, including an anonymous session for a new visitor. */
  authenticationInit,
  /** @summary Verify a signed Ethereum wallet challenge to authenticate the address or link it to an account. */
  authenticationEthereumVirtualMachine,
  /** @summary Request a single-use wallet challenge for sign-in or linking an Ethereum address. */
  authenticationEthereumVirtualMachineNonce,
  /** @summary Sign in with a login and password and establish the browser session. */
  authenticationEmailAndPasswordAuthentication,
  /** @summary Complete registration or add a password to an identity after the registration challenge. */
  authenticationEmailAndPasswordRegistration,
  /** @summary Send or resend the email verification code for registration or adding a password. */
  authenticationEmailAndPasswordRegistrationCode,
  /** @summary Request a password reset code for the account email address. */
  authenticationEmailAndPasswordForgotPassword,
  /** @summary Replace a forgotten password using the recovery code and matching password confirmation. */
  authenticationEmailAndPasswordResetPassword,
  /** @summary End the current browser session and apply the optional sign-out redirect. */
  authenticationLogout,
  /** @summary Renew the browser session using the current refresh credential. */
  authenticationRefresh,
  /** @summary Check whether the current caller can use the specified HTTP route and method. Resource relationships are enforced when the operation runs. */
  authenticationIsAuthorized,
  /** @summary Start OAuth sign-in or link a provider identity to the current account and obtain the authorization redirect. */
  authenticationOAuthStart,
  /** @summary Process the provider's OAuth callback and validate the sign-in or identity-linking flow. */
  authenticationOAuthCallback,
  /** @summary Exchange the OAuth completion code for a browser session. */
  authenticationOAuthExchange,

  /** @summary Submit the caller's completed CRM form steps as a request, using the submission ID for retries. */
  crmModuleFromRequestCreate,

  /** @summary List the chats accessible to an owned profile. */
  socialModuleProfileFindByIdChatFind,
  /** @summary Create a new chat through the selected profile and associate that profile with the conversation. */
  socialModuleProfileFindByIdChatCreate,
  /** @summary Open one of the selected profile's chats using its chat ID. */
  socialModuleProfileFindByIdChatFindById,
  /** @summary List messages in the selected profile's chat. Use the thread reader to restrict the result to one discussion. */
  socialModuleProfileFindByIdChatFindByIdMessageFind,
  /** @summary Send a message to the chat as the selected profile. Use the thread message method to target a specific discussion. */
  socialModuleProfileFindByIdChatFindByIdMessageCreate,
  /** @summary Read a chat thread's messages as a participating profile or request the thread's attachment index. */
  socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageFind,
  /** @summary Send a message as the selected profile in a specific thread of its chat. */
  socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate,
  /** @summary Delete an existing message from the profile's chat using its message ID. */
  socialModuleProfileFindByIdChatFindByIdMessageDelete,
  /** @summary Edit an existing message in the profile's chat by message ID. */
  socialModuleProfileFindByIdChatFindByIdMessageUpdate,
  /** @summary List AI models available to the profile in a chat or a specific thread, based on the configured provider. */
  socialModuleProfileFindByIdChatFindByIdOpenrouterModelFind,
  /** @summary Read the current profile's favorite model IDs for the chat model selector. */
  socialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteFind,
  /** @summary Replace the profile's saved list of favorite model IDs for this chat. */
  socialModuleProfileFindByIdChatFindByIdOpenrouterModelFavoriteUpdate,
  /** @summary List profiles participating in the selected profile's chat. */
  socialModuleProfileFindByIdChatFindByIdProfileFind,
  /** @summary Edit the settings of a participant profile the caller can manage through the current chat. */
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdUpdate,
  /** @summary Upload or reset a target participant's avatar through a chat where the caller can manage that profile. */
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdAvatarUpdate,
  /** @summary List skills already linked to the target participant's profile in this chat. */
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillFind,
  /** @summary Create a skill for the managed chat participant using the supplied instructions. */
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillCreate,
  /** @summary Edit the definition of a skill managed through this participant's profile. Check for other users of the skill first. */
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUpdate,
  /** @summary List skills available to attach to the target participant in this chat. */
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillAvailable,
  /** @summary Attach an existing skill to the managed chat participant by skill ID. */
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillLink,
  /** @summary Detach a skill from a chat participant while keeping the skill definition. */
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUnlink,
  /** @summary List the knowledge sources configured for a particular participant in the chat. */
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFind,
  /** @summary Add a knowledge source, optionally with files, to a managed participant's profile in this chat. */
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceCreate,
  /** @summary Update the contents or settings of the managed participant's knowledge source. */
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdUpdate,
  /** @summary Rebuild a chat participant's knowledge source index and report how many entries were indexed or skipped. */
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdReindex,
  /** @summary Remove a knowledge source from the managed participant's profile by source ID. */
  socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdDelete,
  /** @summary List knowledge sources associated with the caller's profile, optionally selecting personal sources. */
  socialModuleProfileFindByIdKnowledgeSourceFind,
  /** @summary List MCP server choices for the selected profile's tool settings. */
  socialModuleProfileFindByIdMcpServerFind,
  /** @summary Create a text knowledge source for the caller's profile, optionally as personal knowledge. */
  socialModuleProfileFindByIdKnowledgeSourceCreate,
  /** @summary Edit a profile knowledge source's text or settings using its source ID. */
  socialModuleProfileFindByIdKnowledgeSourceFindByIdUpdate,
  /** @summary Reindex the contents of an owned profile's knowledge source and report indexed and skipped entries. */
  socialModuleProfileFindByIdKnowledgeSourceFindByIdReindex,
  /** @summary Delete a profile knowledge source by its source ID. */
  socialModuleProfileFindByIdKnowledgeSourceFindByIdDelete,
  /** @summary Delete the selected chat through an authorized participating profile. Check the impact on other participants first. */
  socialModuleProfileFindByIdChatFindByIdDelete,
  /** @summary Record a Social action in the specified profile's chat. */
  socialModuleProfileFindByIdChatFindByIdActionCreate,
  /** @summary List Social actions recorded in this chat for the selected profile. */
  socialModuleProfileFindByIdChatFindByIdActionFind,
  /** @summary Read the signed-in Subject's balance amount and its currency ID. Use billingModuleWalletFind to list individual wallets. */
  billingModuleBalance,
  /** @summary List Social profiles belonging to the caller for profile settings and chat selection. */
  socialModuleProfileFind,
  /** @summary Request or resend email verification for changing an address on a linked identity. */
  identityChangeEmailRequest,
  /** @summary Verify the email change challenge for the selected identity using the received code. */
  identityChangeEmailVerify,
  /** @summary Edit the caller's Social profile, including its localized display text and settings. */
  socialModuleProfileFindByIdUpdate,
  /** @summary Read the selected profile's current avatar information. */
  socialModuleProfileFindByIdAvatarFind,
  /** @summary Upload an avatar for an owned profile or reset it to the default. */
  socialModuleProfileFindByIdAvatarUpdate,
  /** @summary Create a Social chat for the signed-in Subject using the supplied chat settings. */
  socialModuleChatCreate,
  /** @summary Edit a chat's details or replace or remove its cover image. */
  socialModuleChatFindByIdUpdate,
  /** @summary List discussion threads available in an existing chat. */
  socialModuleChatFindByIdThreadFind,
  /** @summary Start a named discussion thread in an existing chat. */
  socialModuleChatFindByIdThreadCreate,
  /** @summary Change a thread's title or settings within its parent chat. */
  socialModuleChatFindByIdThreadUpdate,
  /** @summary Delete the specified thread within the chat. Check its conversation history before removal. */
  socialModuleChatFindByIdThreadDelete,
  /** @summary Advance a profile's read position in a thread to the specified message. */
  socialModuleChatFindByIdThreadMarkRead,
  /** @summary Read current participant presence for the selected profile's chat thread. */
  socialModuleChatFindByIdThreadPresence,
  /** @summary Signal that the selected profile started or stopped typing in a thread for this session. */
  socialModuleChatFindByIdThreadTyping,
  /** @summary Add a participant to the chat using an existing profile or an eligible agent account. */
  socialModuleChatFindByIdProfileCreate,
  /** @summary Search for profiles that can be added as participants in this chat. */
  socialModuleChatFindByIdProfileSearch,
  /** @summary Search for eligible agent accounts to add to the specified chat. */
  socialModuleChatFindByIdAgentSubjectSearch,
  /** @summary Remove a profile's participation in the selected chat. */
  socialModuleChatFindByIdProfileDelete,
};
