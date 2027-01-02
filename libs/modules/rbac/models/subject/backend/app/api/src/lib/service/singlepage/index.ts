import { Service as EcommerceModuleStoreFindByIdProductFind } from "../startup/ecommerce-module/store/id/product/find";
import { Service as EcommerceModuleStoreFindByIdProductFindById } from "../startup/ecommerce-module/store/id/product/find-by-id";
import { Service as EcommerceModuleStoreFindByIdProductCreate } from "../startup/ecommerce-module/store/id/product/create";
import { Service as EcommerceModuleStoreFindByIdProductFindByIdUpdate } from "../startup/ecommerce-module/store/id/product/find-by-id/update";
import { Service as EcommerceModuleStoreFindByIdProductFindByIdImageCreate } from "../startup/ecommerce-module/store/id/product/find-by-id/image/create";
import { Service as EcommerceModuleStoreFindByIdProductFindByIdOfferCreate } from "../startup/ecommerce-module/store/id/product/find-by-id/offer/create";
import { Service as EcommerceModuleStoreFindByIdCurrencyFind } from "../startup/ecommerce-module/store/id/currency/find";
import { Service as EcommerceModuleStoreFindByIdDirectoryFind } from "../startup/ecommerce-module/store/id/directory/find";
import { Service as EcommerceModuleStoreFindByIdDirectoryFindById } from "../startup/ecommerce-module/store/id/directory/find-by-id";
import { Service as EcommerceModuleStoreFindByIdDirectoryCreate } from "../startup/ecommerce-module/store/id/directory/create";
import { Service as EcommerceModuleStoreFindByIdDirectoryFindByIdUpdate } from "../startup/ecommerce-module/store/id/directory/find-by-id/update";
import { Service as StoreOrderAccess } from "../startup/ecommerce/store/order-access";
import { Service as PermissionVisibility } from "../startup/record-visibility";
import { Service as ChatHistoryRead } from "../startup/social-module/chat/history-reads";
import { Service as ChatActivityRead } from "../startup/social-module/chat/activity-reads";
import { Service as WorkspaceRead } from "../startup/crm/task/reads";
import { Service as CatalogRead } from "../startup/ecommerce/catalog/reads";
import { Service as StoreOrdersRead } from "../startup/ecommerce/order/store-reads";
import { createService as createExecutionMessages } from "@sps/rbac/relations/executions-to-social-module-messages/backend/app/api/src/lib/bootstrap";
import { createService as createExecutionStages } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/app/api/src/lib/bootstrap";
import { createService as createExecutionTransactions } from "@sps/rbac/relations/executions-to-billing-module-transactions/backend/app/api/src/lib/bootstrap";
import { createService as createWorkParticipants } from "@sps/rbac/relations/subjects-to-executions/backend/app/api/src/lib/bootstrap";
import { WorkPayment } from "../startup/billing/work-payment";
import { Service as ProtectedContent } from "../startup/protected-content";
import { Service as RecordAccess } from "../startup/record-access";
import { Service as RecordPermissionsMigration } from "../startup/record-permissions-migration";
import { Service as ProtectedFile } from "../startup/protected-file";
import { createModule } from "../module";
import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import { Service as OrderPaymentDispatch } from "../startup/ecommerce/order/payment-dispatch";
import { Service as Notify } from "../startup/notify";
import type { IExecuteProps as INotifyProps } from "./notify";
import { Service as Wallets } from "../startup/billing-module/wallet/find";
import { Service as CreateWallet } from "../startup/billing-module/wallet/create";
import { Service as StoreWallets } from "../startup/ecommerce-module/store/id/billing-module/wallet/find";
import { Service as StoreWalletAssignments } from "../startup/ecommerce-module/store/id/billing-module/wallet-assignment/find";
import { Service as StoreWalletOptions } from "../startup/ecommerce-module/store/id/billing-module/wallet/options";
import { Service as CreateStoreRevenueAccount } from "../startup/ecommerce-module/store/id/billing-module/revenue-account/create";
import { Service as AssignStoreWallet } from "../startup/ecommerce-module/store/id/billing-module/wallet-assignment/create";
import { Service as EndStoreWalletAssignment } from "../startup/ecommerce-module/store/id/billing-module/wallet-assignment/id/end";
import { Service as PublishOfferPrice } from "../startup/ecommerce-module/store/id/offer/id/price/create";
import { Service as OfferPriceHistory } from "../startup/ecommerce-module/store/id/offer/id/price-history";
import { Service as Wallet } from "../startup/billing-module/wallet/find-by-id";
import { Service as TransactionFind } from "../startup/billing-module/transaction/find";
import { Service as TransactionCreate } from "../startup/billing-module/transaction/create";
import { Service as TransactionFindByIdPlanCopy } from "../startup/billing-module/transaction/plan/id/copy";
import { Service as TransactionFindByIdPlanComplete } from "../startup/billing-module/transaction/plan/id/complete";
import { Service as TransactionFindByIdPlanCancel } from "../startup/billing-module/transaction/plan/id/cancel";
import { Service as TransactionFindByIdPlanFulfil } from "../startup/billing-module/transaction/plan/id/fulfil";
import { Service as TransactionFindByIdFactCorrect } from "../startup/billing-module/transaction/fact/id/correct";
import { Service as TransactionFindByIdFactMatch } from "../startup/billing-module/transaction/fact/id/match";
import { Service as WalletHistory } from "../startup/billing-module/wallet/id/history";
import { Service as WalletTransferRecipientFindById } from "../startup/billing-module/wallet/id/transfer-recipient/find-by-id";
import { Service as UpdateWalletCurrencyPolicy } from "../startup/billing-module/wallet/id/currency-policy/update";
import { Service as UpdateWalletTitle } from "../startup/billing-module/wallet/id/title/update";
import { Service as StartWalletServicing } from "../startup/billing-module/wallet/id/servicing/start";
import { Service as EndWalletServicing } from "../startup/billing-module/wallet/id/servicing/id/end";
import { Service as QuoteWalletTransfer } from "../startup/billing-module/wallet/id/transfer/quote";
import { Service as ConfirmWalletTransfer } from "../startup/billing-module/wallet/id/transfer/confirm";
import { Service as QuoteWalletExchange } from "../startup/billing-module/wallet/id/exchange/quote";
import { Service as ConfirmWalletExchange } from "../startup/billing-module/wallet/id/exchange/confirm";
import { Service as PrepareWalletPayment } from "../startup/billing-module/wallet/id/order/id/payment/prepare";
import { Service as ConfirmWalletPayment } from "../startup/billing-module/wallet/id/order/id/payment/confirm";
import { Service as StoreWallet } from "../startup/ecommerce-module/store/id/billing-module/wallet/find-by-id";
import { Service as StoreWalletTransferOffers } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/transfer-offers";
import { Service as StoreWalletHistory } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/history";
import { Service as StoreWalletTransferRecipientFindById } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/transfer-recipient/find-by-id";
import { Service as UpdateStoreWalletCurrencyPolicy } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/currency-policy/update";
import { Service as UpdateStoreWalletTitle } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/title/update";
import { Service as StartStoreWalletServicing } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/servicing/start";
import { Service as EndStoreWalletServicing } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/servicing/id/end";
import { Service as QuoteStoreWalletTransfer } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/transfer/quote";
import { Service as ConfirmStoreWalletTransfer } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/transfer/confirm";
import { Service as PrepareStoreWalletPayment } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/order/id/payment/prepare";
import { Service as ConfirmStoreWalletPayment } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/order/id/payment/confirm";
import { Service as CheckoutWalletOptions } from "../startup/ecommerce-module/order/id/wallet-option";
import { Service as CancelSubscriptionRenewal } from "../startup/ecommerce-module/order/id/subscription-renewal/cancel";
import { Service as OrderPayments } from "../startup/ecommerce-module/order/id/payment/find";
import { Service as StoreOrderPayments } from "../startup/ecommerce-module/store/id/order/id/payment/find";
import { Service as AllocateOrderPayout } from "../startup/ecommerce-module/store/id/order/id/payout-allocation/create";
import { Service as RecordOrderWorkExpense } from "../startup/ecommerce-module/store/id/order/id/work-expense/create";
import { Service as OrderPaymentCheck } from "../startup/ecommerce/order/payment-check";
import { Service as StripeOrderPayment } from "../startup/ecommerce/order/stripe-payment";
import { Service as ProviderPeriod } from "../startup/ecommerce/order/provider-period";
import type { IProviderPeriodReceipt } from "@sps/billing/models/payment-intent/backend/app/api/src/lib/service/singlepage/settlement";
import { Service as OrderRenewal } from "../startup/ecommerce/order/renewal";
import type { IExecuteProps as IOrderRenewalProps } from "./ecommerce/order/renewal";
import type { Service as EcommerceCatalog } from "./ecommerce/catalog";
import type { Service as SecurityNotifications } from "./security-notifications";
import { Service as MutateCart } from "../startup/ecommerce/order/mutate-cart";
import { Service as CartSelection } from "../startup/ecommerce/order/selection";
import { Service as CustomerOrderDetails } from "../startup/ecommerce/order/customer-details";
import type { IExecuteProps as ICustomerOrderDetailsProps } from "./ecommerce/order/customer-details";
import { Service as CartDetails } from "../startup/ecommerce/order/cart-details";
import type { IExecuteProps as ICartDetailsProps } from "./ecommerce/order/cart-details";
import type {
  IExecuteProps as ICartSelectionProps,
  IQuoteProps as ICartQuoteProps,
} from "./ecommerce/order/selection";
import type { IExecuteProps as IMutateCartProps } from "./ecommerce/order/mutate-cart";
import { Service as MergeGuestCart } from "../startup/ecommerce/order/merge-guest-cart";
import { Service as RepeatOrder } from "../startup/ecommerce/order/repeat";
import type { IExecuteProps as IRepeatOrderProps } from "./ecommerce/order/repeat";
import { Service as CreateCartOrder } from "../startup/ecommerce/order/create";
import type { IExecuteProps as ICreateCartOrderProps } from "./ecommerce/order/create";
import { Service as FindOpenCartOrderWithProduct } from "../startup/ecommerce/order/find-open-cart-order-with-product";
import type { IExecuteProps as IFindOpenCartOrderWithProductProps } from "./ecommerce/order/find-open-cart-order-with-product";
import { Service as SetOrderCurrency } from "../startup/ecommerce/order/set-currency";
import type { IExecuteProps as ISetOrderCurrencyProps } from "./ecommerce/order/set-currency";
import { Service as ResolveOrderCurrency } from "../startup/ecommerce/order/resolve-currency";
import type { IExecuteProps as IResolveOrderCurrencyProps } from "./ecommerce/order/resolve-currency";
import { PurchaseRetention } from "../startup/ecommerce/order/purchase-retention";
import { PurchaseAttempts } from "../startup/ecommerce/order/purchase-attempt";
import { Service as OrderPurchaseDetails } from "../startup/ecommerce/order/purchase-details";
import type { IExecuteProps as IOrderPurchaseDetailsProps } from "./ecommerce/order/purchase-details";
import { Service as RetryableOrderIds } from "../startup/ecommerce/order/retryable-ids";
import type { IExecuteProps as IRetryableOrderIdsProps } from "./ecommerce/order/retryable-ids";
import { Service as FreezeSubscriptionPeriod } from "../startup/ecommerce/order/freeze-subscription-period";
import type { IExecuteProps as IFreezeSubscriptionPeriodProps } from "./ecommerce/order/freeze-subscription-period";
import { Service as ChatParticipants } from "../startup/social-module/chat/participants";
import type { IExecuteProps as IChatParticipantsProps } from "./social-module/chat/participants";
import { Service as EcommerceOrderAccess } from "../startup/ecommerce/order/access";
import type { IExecuteProps as IEcommerceOrderAccessProps } from "./ecommerce/order/access";
import { Service as CrmFormRequestCreate } from "../startup/crm/form/request";
import type { IExecuteProps as ICrmFormRequestCreateProps } from "./crm/form/request";
import { Service as OrderWork } from "../startup/ecommerce/order/work";
import { Service as OrderWorkRead } from "../startup/ecommerce/order/work/read";
import { Service as OrderWorkArtifact } from "../startup/ecommerce/order/work/artifact/read";
import { Service as OrderWorkArtifactKnowledgeCreate } from "../startup/ecommerce/order/work/artifact/knowledge/create";
import { Service as OrderWorkArtifactKnowledgeDelete } from "../startup/ecommerce/order/work/artifact/knowledge/delete";
import { Service as PlacedOrderSupport } from "../startup/ecommerce/order/support";
import { Service as StoreAccess } from "../startup/ecommerce/store/access";
import { Service as TaskChat } from "../startup/crm/task/chat";
import { Service as StoreOrderFiles } from "../startup/ecommerce/store/order-files";
import { Service as StoreTaskRows } from "../startup/crm/task/rows";
import { Service as StoreTaskAccess } from "../startup/crm/task/access";
import { Service as StoreTaskAssignment } from "../startup/crm/task/assignment";
import { Service as StoreTaskThread } from "../startup/crm/task/thread";
import { Service as StoreFunnelAccess } from "../startup/crm/funnel/access";
import { Service as StoreParticipants } from "../startup/ecommerce/store/participants";
import { Service as StoreProductFunnels } from "../startup/ecommerce/store/product-funnels";
import { Service as StoreCatalogue } from "../startup/ecommerce/store/catalogue";
import { Service as EcommerceModuleStoreFind } from "../startup/ecommerce-module/store/find";
import { Service as EcommerceModuleStoreFindByIdCrmModuleTaskOptions } from "../startup/ecommerce-module/store/id/crm-module/task-options";
import { Service as EcommerceModuleStoreFindByIdProductCount } from "../startup/ecommerce-module/store/id/product-count";
import { Service as EcommerceModuleStoreFindByIdOrderCount } from "../startup/ecommerce-module/store/id/order-count";
import { Service as EcommerceModuleStoreFindByIdCrmModuleTaskCount } from "../startup/ecommerce-module/store/id/crm-module/task-count";
import { Service as EcommerceModuleStoreFindByIdOrderFind } from "../startup/ecommerce-module/store/id/order/find";
import { Service as EcommerceModuleStoreFindByIdOrderFindById } from "../startup/ecommerce-module/store/id/order/find-by-id";
import { Service as EcommerceModuleStoreFindByIdCustomerFind } from "../startup/ecommerce-module/store/id/customer/find";
import { Service as EcommerceModuleStoreFindByIdCustomerFindById } from "../startup/ecommerce-module/store/id/customer/find-by-id";
import { Service as EcommerceModuleStoreFindByIdEmployeeFind } from "../startup/ecommerce-module/store/id/employee/find";
import { Service as EcommerceModuleStoreFindByIdEmployeeFindById } from "../startup/ecommerce-module/store/id/employee/find-by-id";
import { Service as EcommerceModuleStoreFindByIdCrmModuleFunnelFind } from "../startup/ecommerce-module/store/id/crm-module/funnel/find";
import { Service as EcommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug } from "../startup/ecommerce-module/store/id/crm-module/funnel/find-by-slug";
import { Service as EcommerceModuleStoreFindByIdCrmModuleTaskFind } from "../startup/ecommerce-module/store/id/crm-module/task/find";
import { Service as EcommerceModuleStoreFindByIdCrmModuleTaskFindById } from "../startup/ecommerce-module/store/id/crm-module/task/find-by-id";
import { Service as EcommerceModuleStoreFindByIdCrmModuleTaskOfferFind } from "../startup/ecommerce-module/store/id/crm-module/task-offer/find";
import { Service as EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById } from "../startup/ecommerce-module/store/id/crm-module/task/id/social-module/chat/id/thread/find-by-id";
import { Service as EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate } from "../startup/ecommerce-module/store/id/crm-module/task/id/social-module/chat/id/thread/id/message/create";
import { Service as EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindById } from "../startup/ecommerce-module/store/id/crm-module/task/id/social-module/chat/id/thread/id/message/id/attachment/find-by-id";
import { Service as EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById } from "../startup/ecommerce-module/store/id/crm-module/task/id/social-module/chat/id/thread/id/artifact/find-by-id";
import { Service as EcommerceModuleStoreFindById } from "../startup/ecommerce-module/store/find-by-id";
import { Service as EcommerceModuleStoreFindByIdEmployeeCreate } from "../startup/ecommerce-module/store/id/employee/create";
import { Service as EcommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate } from "../startup/ecommerce-module/store/id/employee/id/work-wallet/update";
import { Service as EcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen } from "../startup/ecommerce-module/store/id/employee/id/social-module/chat/open";
import { Service as EcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate } from "../startup/ecommerce-module/store/id/employee/id/social-module/thread/create";
import { Service as EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoin } from "../startup/ecommerce-module/store/id/crm-module/task/id/social-module/chat/join";
import { Service as EcommerceModuleStoreFindByIdOrderFindByIdWorkOpen } from "../startup/ecommerce-module/store/id/order/id/work/open";
import { Service as EcommerceModuleStoreFindByIdOfferFindByIdQuestionCreate } from "../startup/ecommerce-module/store/id/offer/id/question/create";
import { Service as EcommerceModuleStoreFindByIdOfferFindByIdCartAdd } from "../startup/ecommerce-module/store/id/offer/id/cart/add";
import { Service as EcommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreate } from "../startup/ecommerce-module/store/id/order/id/crm-module/task/id/fulfillment/create";
import { Service as EcommerceModuleStoreFindByIdCrmModuleFunnelCreate } from "../startup/ecommerce-module/store/id/crm-module/funnel/create";
import { Service as EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdate } from "../startup/ecommerce-module/store/id/crm-module/funnel/id/settings/update";
import { Service as EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate } from "../startup/ecommerce-module/store/id/crm-module/funnel/id/stage/create";
import { Service as EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate } from "../startup/ecommerce-module/store/id/crm-module/funnel/id/stage/id/update";
import { Service as EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdate } from "../startup/ecommerce-module/store/id/crm-module/funnel/id/stage/id/position/update";
import { Service as EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete } from "../startup/ecommerce-module/store/id/crm-module/funnel/id/stage/id/delete";
import { Service as EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate } from "../startup/ecommerce-module/store/id/crm-module/task/id/transition/create";
import { Service as EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate } from "../startup/ecommerce-module/store/id/crm-module/task/id/assignee/update";
import { Service as StoreEmployees } from "../startup/ecommerce/store/employees";
import { Service as TaskChatSettings } from "../startup/crm/task/chat-settings";
import { Service as CatalogStoreCreate } from "../startup/ecommerce/catalog/store/create";
import { Service as CatalogStoreUpdate } from "../startup/ecommerce/catalog/store/update";
import { Service as CatalogStoreDelete } from "../startup/ecommerce/catalog/store/delete";
import { Service as CatalogProductUpdate } from "../startup/ecommerce/catalog/product/update";
import { Service as CatalogProductDelete } from "../startup/ecommerce/catalog/product/delete";
import { Service as CatalogStoreAttributeSet } from "../startup/ecommerce/catalog/store-attribute/set";
import { Service as CatalogProductAttributeSet } from "../startup/ecommerce/catalog/product-attribute/set";
import { Service as CatalogOfferAttributeSet } from "../startup/ecommerce/catalog/offer-attribute/set";
import { Service as CatalogContext } from "../startup/ecommerce/catalog/context";
import { Service as CatalogOfferCreate } from "../startup/ecommerce/catalog/offer/create";
import { Service as CatalogOfferUpdate } from "../startup/ecommerce/catalog/offer/update";
import { Service as CatalogOfferDelete } from "../startup/ecommerce/catalog/offer/delete";
import { Service as CatalogOfferLinkCreate } from "../startup/ecommerce/catalog/offer-link/create";
import { Service as CatalogOfferLinkUpdate } from "../startup/ecommerce/catalog/offer-link/update";
import { Service as CatalogOfferLinkDelete } from "../startup/ecommerce/catalog/offer-link/delete";
import { Service as CatalogAttributeUpdate } from "../startup/ecommerce/catalog/attribute/update";
import { Service as CatalogAttributeDelete } from "../startup/ecommerce/catalog/attribute/delete";
import { Service as CatalogStoreAttributeCreate } from "../startup/ecommerce/catalog/store-attribute/create";
import { Service as CatalogStoreAttributeUpdate } from "../startup/ecommerce/catalog/store-attribute/update";
import { Service as CatalogStoreAttributeDelete } from "../startup/ecommerce/catalog/store-attribute/delete";
import { Service as CatalogProductAttributeCreate } from "../startup/ecommerce/catalog/product-attribute/create";
import { Service as CatalogProductAttributeUpdate } from "../startup/ecommerce/catalog/product-attribute/update";
import { Service as CatalogProductAttributeDelete } from "../startup/ecommerce/catalog/product-attribute/delete";
import { Service as CatalogOfferAttributeCreate } from "../startup/ecommerce/catalog/offer-attribute/create";
import { Service as CatalogOfferAttributeUpdate } from "../startup/ecommerce/catalog/offer-attribute/update";
import { Service as CatalogOfferAttributeDelete } from "../startup/ecommerce/catalog/offer-attribute/delete";
import { Service as CatalogAttributeKeyLinkCreate } from "../startup/ecommerce/catalog/attribute-key-link/create";
import { Service as CatalogAttributeKeyLinkUpdate } from "../startup/ecommerce/catalog/attribute-key-link/update";
import { Service as CatalogAttributeKeyLinkDelete } from "../startup/ecommerce/catalog/attribute-key-link/delete";
import { Service as CatalogAttributeCurrencyCreate } from "../startup/ecommerce/catalog/attribute-currency/create";
import { Service as CatalogAttributeCurrencyUpdate } from "../startup/ecommerce/catalog/attribute-currency/update";
import { Service as CatalogAttributeCurrencyDelete } from "../startup/ecommerce/catalog/attribute-currency/delete";
import { Service as StoreCatalogDirectories } from "../startup/ecommerce/catalog/directories";
import { Service as StoreProducts } from "../startup/ecommerce/product/store-management";
import "reflect-metadata";
import { inject, injectable } from "inversify";
import {
  CRUDService,
  DI,
  createSnapshotCache,
  withConsistencySnapshot,
} from "@sps/shared-backend-api";
import { Repository } from "../../repository";
import { verify } from "hono/jwt";
import { requestHostRevalidation } from "@sps/backend-utils";
import { RBAC_JWT_SECRET, RBAC_READ_CACHE_TTL_MS } from "@sps/shared-utils";
import { Service as AiContextService } from "../startup/social-module/profile/ai/context";
import type {
  IAiContextServiceProps,
  IAiContextService,
} from "./social-module/profile/ai/context";
import { Service as ProfileOwnership } from "../startup/social-module/profile/ownership";
import { Service as AuthenticationMe } from "../startup/authentication/me";
import { Service as AuthorArticles } from "../startup/blog-module/article/author";
import { Service as ArticleAccessProducts } from "../startup/ecommerce-module/article-access-products";
import { Service as BlogModuleArticleFindByIdPrivateFileFind } from "../startup/blog-module/article/private-files/find";
import { Service as BlogModuleArticleFindByIdPrivateFileCreate } from "../startup/blog-module/article/private-files/create";
import { Service as BlogModuleArticleFindByIdPrivateFileFindByIdRoleCreate } from "../startup/blog-module/article/private-files/find-by-id/role/create";
import { Service as BlogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDelete } from "../startup/blog-module/article/private-files/find-by-id/role/find-by-id/delete";
import { Service as BlogModuleArticlePrivateFiles } from "../startup/blog-module/article/private-files";
import { Service as ArticleGrants } from "../startup/blog-module/article/article-grants";
import { Service as BlogModuleArticleCreate } from "../startup/blog-module/article/create";
import { Service as RoleRevocation } from "../startup/ecommerce/order/role-revocation";
import type { IArticleCreateInput } from "@sps/rbac/models/subject/sdk/model/src/lib/blog-module-article-create";
import { Table } from "@sps/rbac/models/subject/backend/repository/database";
import { Service as Logout } from "../startup/logout";
import type { IExecuteProps as ILogoutExecuteProps } from "./logout";
import { Service as Me } from "../startup/me";
import type { IExecuteProps as IMeExecuteProps } from "./me";
import { Service as Refresh } from "../startup/refresh";
import type { IExecuteProps as IRefreshExecuteProps } from "./refresh";
import { Service as Init } from "../startup/init";
import type { IExecuteProps as IInitExecuteProps } from "./init";
import { Service as RecordActivity } from "../startup/record-activity";
import type { IExecuteProps as IRecordActivityExecuteProps } from "./record-activity";
import { Service as PasswordRegistration } from "../startup/authentication/email-and-password/registration";
import type { ICodeRequest } from "./authentication/email-and-password/registration";
import { Service as AuthenticationEmailAndPassword } from "../startup/authentication/email-and-password";
import type { IExecuteProps as IAuthenticationEmailAndPasswordExecuteProps } from "./authentication/email-and-password";
import type {
  Service as IsAuthorized,
  IExecuteProps as IIsAuthorizedExecuteProps,
} from "./is-authorized";
import { Service as AuthenticationEthereumVirtualMachine } from "../startup/authentication/ethereum-virtual-machine";
import type { IChallengeProps } from "./authentication/ethereum-virtual-machine/challenge";
import type { IExecuteProps as IAuthenticationEthereumVirtualMachineExecuteProps } from "./authentication/ethereum-virtual-machine";
import { Service as AuthenticationOAuthStart } from "../startup/authentication/oauth/start";
import type { IExecuteProps as IAuthenticationOAuthStartExecuteProps } from "./authentication/oauth/start";
import { Service as AuthenticationOAuthCallback } from "../startup/authentication/oauth/callback";
import type { IExecuteProps as IAuthenticationOAuthCallbackExecuteProps } from "./authentication/oauth/callback";
import { Service as AuthenticationOAuthExchange } from "../startup/authentication/oauth/exchange";
import type { IExecuteProps as IAuthenticationOAuthExchangeExecuteProps } from "./authentication/oauth/exchange";
import { Service as DeleteAnonymousSubjects } from "../startup/delete-anonymous-subjects";
import type {
  IExecuteProps as IDeleteAnonymousSubjectsExecuteProps,
  IRetentionBlocker as IAnonymousSubjectRetentionBlocker,
} from "./delete-anonymous-subjects";
import { Service as Deanonymize } from "../startup/deanonymize";
import type { IExecuteProps as IDeanonymizeExecuteProps } from "./deanonymize";
import { Service as EcommerceOrderCheckout } from "../startup/ecommerce/order/checkout";
import type {
  ICheckoutOptions,
  IExecuteProps as IEcommerceOrderCheckoutExecuteProps,
} from "./ecommerce/order/checkout";
import { Service as EcommerceProductCheckout } from "../startup/ecommerce/product/checkout";
import type { IExecuteProps as IEcommerceProductCheckoutProps } from "./ecommerce/product/checkout";
import { Service as EcommerceOrdersToProductsList } from "../startup/ecommerce/orders-to-products/list";
import type { IExecuteProps as IEcommerceOrdersToProductsListExecuteProps } from "./ecommerce/orders-to-products/list";
import { Service as ChatSubjectsWithSocialModuleProfiles } from "../startup/social-module/chat/subjects-with-profiles";
import type { IExecuteProps as IChatSubjectsWithSocialModuleProfilesProps } from "./social-module/chat/subjects-with-profiles";
import type {
  Service as EcommerceOrderProceed,
  IExecuteProps as IEcommerceOrderProceedProps,
} from "./ecommerce/order/proceed";
import { SubjectDI } from "../../di";
import { RegistrationWallet } from "../startup/billing/accounts/registration";
import { Service as TelegramBootstrap } from "../startup/telegram/bootstrap";
import type {
  IExecuteProps as ITelegramBootstrapExecuteProps,
  IResult as ITelegramBootstrapResult,
} from "./telegram/bootstrap";
import { Service as TelegramPersonalAiAgent } from "../startup/telegram/personal-ai-agent";
import type {
  IExecuteProps as ITelegramPersonalAiAgentExecuteProps,
  IResult as ITelegramPersonalAiAgentResult,
} from "./telegram/personal-ai-agent";
import { Service as TelegramSyncMembership } from "../startup/telegram/sync-membership";
import type {
  IExecuteProps as ITelegramSyncMembershipExecuteProps,
  IResult as ITelegramSyncMembershipResult,
} from "./telegram/sync-membership";
import { Service as ChatSettings } from "../startup/social-module/chat/settings";
import { Service as ChatAgentManagement } from "../startup/social-module/profile/management";
import { Service as ChatAgentInvitations } from "../startup/social-module/chat/invitations";
import { Service as ChatOwnership } from "../startup/social-module/chat/ownership";
import { Service as ChatGrants } from "../startup/social-module/chat/grants";
import { Service as ChatLifecycleService } from "../startup/social-module/chat/lifecycle";
import { Service as ProfileMcpCatalogService } from "../startup/social-module/profile/mcp/catalog";
import type {
  IProfileMcpCatalogOpenProps,
  IProfileMcpCatalogSession,
} from "./social-module/profile/mcp/catalog";
import { Service as AiExecutionActionReporter } from "../startup/social-module/profile/ai/execution-action";
import type {
  IAiExecutionActionReporter,
  IAiExecutionActionReporterProps,
} from "./social-module/profile/ai/execution-action";
import { Service as SocialProfileAiToolLoop } from "../startup/social-module/profile/ai/tool-loop";
import type {
  ISocialProfileAiToolLoopProps,
  ISocialProfileAiToolLoopResult,
} from "./social-module/profile/ai/tool-loop";

import { IModel as ISocialModuleChat } from "@sps/social/models/chat/sdk/model";
import { IModel as ISocialModuleThread } from "@sps/social/models/thread/sdk/model";
import {
  setRbacAiThreadModelPreference,
  selectSchema,
  type IModel,
} from "@sps/rbac/models/subject/sdk/model";
import { Service as SocialModuleProfileAvatarUpdate } from "../startup/social-module/profile/avatar";
import type { IExecuteProps as ISocialModuleProfileAvatarUpdateProps } from "./social-module/profile/avatar";

import {
  ProviderConnections,
  type IProviderConnectionOperations,
} from "../startup/provider-connections";

import { Service as ProviderStoreAgent } from "../startup/provider-connections/store-agent";
import { Service as ProviderConnectStore } from "../startup/provider-connections/connect-store";
import { Service as ProviderRotateStore } from "../startup/provider-connections/rotate-store";
import { Service as ProviderRevokeStore } from "../startup/provider-connections/revoke-store";
import { Service as ProviderAdminAgent } from "../startup/provider-connections/admin-agent";
import { Service as ProviderConnectAdmin } from "../startup/provider-connections/connect-admin";
import { Service as ProviderRotateAdmin } from "../startup/provider-connections/rotate-admin";
import { Service as ProviderRevokeAdmin } from "../startup/provider-connections/revoke-admin";
import { Service as ProviderList } from "../startup/provider-connections/list";
import { Service as ProviderAssociations } from "../startup/provider-connections/associations";
import { Service as ProviderReconcile } from "../startup/provider-connections/reconcile";
import { Service as ProviderFund } from "../startup/provider-connections/fund";
import { Service as CustomerWork } from "../startup/ecommerce/customer-work";
import { Service as StorefrontConversations } from "../startup/ecommerce/customer-work/storefront/list";
import { Service as StorefrontDialog } from "../startup/ecommerce/customer-work/storefront/dialog";
import { Service as StorefrontOpenConsultation } from "../startup/ecommerce/customer-work/storefront/open-consultation";
import { Service as StorefrontOrderProduct } from "../startup/ecommerce/customer-work/storefront/order-product";
import { Service as StorefrontOrderRecommendation } from "../startup/ecommerce/customer-work/storefront/order-recommendation";
import { Service as StorefrontDialogOrder } from "../startup/ecommerce/customer-work/storefront/order-reply";
import { Service as StorefrontResume } from "../startup/ecommerce/customer-work/storefront/resume";
import { Service as StorefrontExit } from "../startup/ecommerce/customer-work/storefront/exit";
import { Service as Storefront } from "../startup/ecommerce/customer-work/storefront";
import { WorkLedger } from "../startup/billing/work-ledger";
import { TelegramButtons } from "../startup/telegram/buttons";
import { ChatInput } from "../startup/social-module/chat/input";
import type { IStorefrontResult } from "@sps/rbac/models/subject/sdk/model";
import { MessageDelivery } from "../startup/social-module/chat/message-delivery";
import { Service as PermissionDefaults } from "../startup/permission-defaults";
import { Service as Diagnostics } from "../startup/diagnostics";
import { Service as FirstAdministrator } from "../startup/authentication/first-administrator";
import type {
  IExecuteProps as IFirstAdministratorProps,
  IResult as IFirstAdministratorResult,
} from "./authentication/first-administrator";

export type SubjectServiceDependencies<Keys extends keyof Service = never> =
  Pick<Service, "module" | "modules" | Keys>;

@injectable()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  private nativeButtons?: TelegramButtons;
  private socialMessageDelivery?: MessageDelivery;
  private customerWorkWakeup?: (taskId: string) => void;

  get storeOrdersRead() {
    return new StoreOrdersRead(this);
  }

  get catalogRead() {
    return new CatalogRead(this);
  }

  get workspaceRead() {
    return new WorkspaceRead(this);
  }

  get chatActivityRead() {
    return new ChatActivityRead(this);
  }

  get chatHistoryRead() {
    return new ChatHistoryRead(this);
  }

  get permissionVisibility() {
    return new PermissionVisibility(this);
  }

  chatActorProjection(alias: string) {
    return this.repository.chatActorProjection(alias);
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  async notify(input: INotifyProps) {
    const operation = new Notify(this);
    return operation.execute(input);
  }

  get socialChatSettings() {
    return new ChatSettings(this);
  }

  get authorArticles() {
    return new AuthorArticles(this);
  }

  get articleAccessProducts() {
    return new ArticleAccessProducts(this);
  }

  get blogModuleArticleFindByIdPrivateFileFind() {
    return new BlogModuleArticleFindByIdPrivateFileFind(
      this.blogModuleArticlePrivateFiles,
    );
  }
  get blogModuleArticleFindByIdPrivateFileCreate() {
    return new BlogModuleArticleFindByIdPrivateFileCreate(
      this.blogModuleArticlePrivateFiles,
    );
  }
  get blogModuleArticleFindByIdPrivateFileFindByIdRoleCreate() {
    return new BlogModuleArticleFindByIdPrivateFileFindByIdRoleCreate(
      this.blogModuleArticlePrivateFiles,
    );
  }
  get blogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDelete() {
    return new BlogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDelete(
      this.blogModuleArticlePrivateFiles,
    );
  }
  get blogModuleArticlePrivateFiles() {
    return new BlogModuleArticlePrivateFiles(this);
  }

  get articleGrants() {
    return new ArticleGrants(this);
  }

  async hasRetainedSubjectLinks(id: string) {
    const module = this.module;
    for (const link of [
      module.subjectsToIdentities,
      module.subjectsToEcommerceModuleOrders,
      module.subjectsToSocialModuleProfiles,
      module.subjectsToRoles,
      module.subjectsToBillingModuleWallets,
    ]) {
      if (await link.hasStoredLink("subjectId", id)) return true;
    }
    return false;
  }

  get protectedContent() {
    return new ProtectedContent(this);
  }

  get recordAccess() {
    return new RecordAccess(this);
  }

  get recordPermissionsMigration() {
    return new RecordPermissionsMigration(this);
  }

  get protectedFile() {
    return new ProtectedFile(this);
  }

  async cleanUpActions() {
    await new PurchaseRetention(this).execute();
    await this.module.action.purgeExpired();
  }

  get purchaseAttempts() {
    return new PurchaseAttempts(this.module, this.modules.ecommerce);
  }

  get orderWorkRead() {
    return new OrderWorkRead(this.orderWork);
  }

  get orderWorkArtifact() {
    return new OrderWorkArtifact(this.orderWork);
  }

  get orderWorkArtifactKnowledgeCreate() {
    return new OrderWorkArtifactKnowledgeCreate(this.orderWork);
  }

  get orderWorkArtifactKnowledgeDelete() {
    return new OrderWorkArtifactKnowledgeDelete(this.orderWork);
  }

  get orderWork() {
    return new OrderWork(this);
  }

  get chatAgentManagement() {
    return new ChatAgentManagement(this);
  }

  get chatAgentInvitations() {
    return new ChatAgentInvitations(this);
  }

  get chatOwnership() {
    return new ChatOwnership(this);
  }

  get storeAccess() {
    return new StoreAccess(this);
  }

  get taskChat() {
    return new TaskChat(this);
  }

  get storeOrderAccess() {
    return new StoreOrderAccess(this);
  }

  get storeOrderFiles() {
    return new StoreOrderFiles(this);
  }

  get storeTaskRows() {
    return new StoreTaskRows(this);
  }

  get storeTaskAccess() {
    return new StoreTaskAccess(this);
  }

  get storeTaskAssignment() {
    return new StoreTaskAssignment(this);
  }

  get storeTaskThread() {
    return new StoreTaskThread(this);
  }

  get storeFunnelAccess() {
    return new StoreFunnelAccess(this);
  }

  get storeParticipants() {
    return new StoreParticipants(this);
  }

  get storeProductFunnels() {
    return new StoreProductFunnels(this);
  }

  get storeCatalogue() {
    return new StoreCatalogue(this);
  }

  get ecommerceModuleStoreFind() {
    return new EcommerceModuleStoreFind(this);
  }

  get ecommerceModuleStoreFindByIdCrmModuleTaskOptions() {
    return new EcommerceModuleStoreFindByIdCrmModuleTaskOptions(this);
  }

  get ecommerceModuleStoreFindByIdProductCount() {
    return new EcommerceModuleStoreFindByIdProductCount(this);
  }
  get ecommerceModuleStoreFindByIdOrderCount() {
    return new EcommerceModuleStoreFindByIdOrderCount(this);
  }
  get ecommerceModuleStoreFindByIdCrmModuleTaskCount() {
    return new EcommerceModuleStoreFindByIdCrmModuleTaskCount(this);
  }

  get ecommerceModuleStoreFindByIdOrderFind() {
    return new EcommerceModuleStoreFindByIdOrderFind(this);
  }

  get ecommerceModuleStoreFindByIdOrderFindById() {
    return new EcommerceModuleStoreFindByIdOrderFindById(this);
  }

  get ecommerceModuleStoreFindByIdCustomerFind() {
    return new EcommerceModuleStoreFindByIdCustomerFind(this);
  }

  get ecommerceModuleStoreFindByIdCustomerFindById() {
    return new EcommerceModuleStoreFindByIdCustomerFindById(this);
  }

  get ecommerceModuleStoreFindByIdEmployeeFind() {
    return new EcommerceModuleStoreFindByIdEmployeeFind(this);
  }

  get ecommerceModuleStoreFindByIdEmployeeFindById() {
    return new EcommerceModuleStoreFindByIdEmployeeFindById(this);
  }

  get ecommerceModuleStoreFindByIdCrmModuleFunnelFind() {
    return new EcommerceModuleStoreFindByIdCrmModuleFunnelFind(this);
  }

  get ecommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug() {
    return new EcommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug(this);
  }

  get ecommerceModuleStoreFindByIdCrmModuleTaskFind() {
    return new EcommerceModuleStoreFindByIdCrmModuleTaskFind(this);
  }

  get ecommerceModuleStoreFindByIdCrmModuleTaskFindById() {
    return new EcommerceModuleStoreFindByIdCrmModuleTaskFindById(this);
  }

  get ecommerceModuleStoreFindByIdCrmModuleTaskOfferFind() {
    return new EcommerceModuleStoreFindByIdCrmModuleTaskOfferFind(this);
  }

  get ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById() {
    return new EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById(
      this,
    );
  }

  get ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate() {
    return new EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate(
      this,
    );
  }

  get ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindById() {
    return new EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageFindByIdAttachmentFindById(
      this,
    );
  }

  get ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById() {
    return new EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdArtifactFindById(
      this,
    );
  }

  get ecommerceModuleStoreFindById() {
    return new EcommerceModuleStoreFindById(this);
  }

  get ecommerceModuleStoreFindByIdEmployeeCreate() {
    return new EcommerceModuleStoreFindByIdEmployeeCreate(this);
  }

  get ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate() {
    return new EcommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate(
      this,
    );
  }

  get ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen() {
    return new EcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen(
      this,
    );
  }

  get ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate() {
    return new EcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate(
      this,
    );
  }

  get ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoin() {
    return new EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoin(
      this,
    );
  }

  get ecommerceModuleStoreFindByIdOrderFindByIdWorkOpen() {
    return new EcommerceModuleStoreFindByIdOrderFindByIdWorkOpen(this);
  }

  get ecommerceModuleStoreFindByIdOfferFindByIdQuestionCreate() {
    return new EcommerceModuleStoreFindByIdOfferFindByIdQuestionCreate(this);
  }

  get ecommerceModuleStoreFindByIdOfferFindByIdCartAdd() {
    return new EcommerceModuleStoreFindByIdOfferFindByIdCartAdd(this);
  }

  get ecommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreate() {
    return new EcommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreate(
      this,
    );
  }

  get ecommerceModuleStoreFindByIdCrmModuleFunnelCreate() {
    return new EcommerceModuleStoreFindByIdCrmModuleFunnelCreate(this);
  }

  get ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdate() {
    return new EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdate(
      this,
    );
  }

  get ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate() {
    return new EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate(
      this,
    );
  }

  get ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate() {
    return new EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate(
      this,
    );
  }

  get ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdate() {
    return new EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdate(
      this,
    );
  }

  get ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete() {
    return new EcommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete(
      this,
    );
  }

  get ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate() {
    return new EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate(
      this,
    );
  }

  get ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate() {
    return new EcommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate(
      this,
    );
  }

  get storeEmployees() {
    return new StoreEmployees(this);
  }

  get taskChatSettings() {
    return new TaskChatSettings(this);
  }

  get ecommerceModuleStoreCreate() {
    return new CatalogStoreCreate(this);
  }
  get ecommerceModuleStoreFindByIdUpdate() {
    return new CatalogStoreUpdate(this);
  }
  get ecommerceModuleStoreFindByIdDelete() {
    return new CatalogStoreDelete(this);
  }
  get ecommerceModuleCatalogProductUpdate() {
    return new CatalogProductUpdate(this);
  }
  get ecommerceModuleCatalogProductDelete() {
    return new CatalogProductDelete(this);
  }
  get ecommerceModuleStoreFindByIdAttributeSet() {
    return new CatalogStoreAttributeSet(this);
  }

  get ecommerceModuleProductFindByIdAttributeSet() {
    return new CatalogProductAttributeSet(this);
  }

  get ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet() {
    return new CatalogOfferAttributeSet(this);
  }
  get ecommerceModuleCatalogContext() {
    return new CatalogContext(this);
  }
  get ecommerceModuleStoreFindByIdOfferCreate() {
    return new CatalogOfferCreate(this);
  }
  get ecommerceModuleStoreFindByIdOfferFindByIdUpdate() {
    return new CatalogOfferUpdate(this);
  }
  get ecommerceModuleStoreFindByIdOfferFindByIdDelete() {
    return new CatalogOfferDelete(this);
  }
  get ecommerceModuleStoreFindByIdOfferFindByIdLinkCreate() {
    return new CatalogOfferLinkCreate(this);
  }
  get ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdate() {
    return new CatalogOfferLinkUpdate(this);
  }
  get ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDelete() {
    return new CatalogOfferLinkDelete(this);
  }
  get ecommerceModuleStoreFindByIdAttributeFindByIdUpdate() {
    return new CatalogAttributeUpdate(this);
  }
  get ecommerceModuleStoreFindByIdAttributeFindByIdDelete() {
    return new CatalogAttributeDelete(this);
  }
  get ecommerceModuleStoreFindByIdAttributeLinkCreate() {
    return new CatalogStoreAttributeCreate(this);
  }
  get ecommerceModuleStoreFindByIdAttributeLinkFindByIdUpdate() {
    return new CatalogStoreAttributeUpdate(this);
  }
  get ecommerceModuleStoreFindByIdAttributeLinkFindByIdDelete() {
    return new CatalogStoreAttributeDelete(this);
  }
  get ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreate() {
    return new CatalogProductAttributeCreate(this);
  }
  get ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdate() {
    return new CatalogProductAttributeUpdate(this);
  }
  get ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDelete() {
    return new CatalogProductAttributeDelete(this);
  }
  get ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreate() {
    return new CatalogOfferAttributeCreate(this);
  }
  get ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdate() {
    return new CatalogOfferAttributeUpdate(this);
  }
  get ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDelete() {
    return new CatalogOfferAttributeDelete(this);
  }
  get ecommerceModuleStoreFindByIdAttributeFindByIdKeyCreate() {
    return new CatalogAttributeKeyLinkCreate(this);
  }
  get ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdate() {
    return new CatalogAttributeKeyLinkUpdate(this);
  }
  get ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDelete() {
    return new CatalogAttributeKeyLinkDelete(this);
  }
  get ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreate() {
    return new CatalogAttributeCurrencyCreate(this);
  }
  get ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdate() {
    return new CatalogAttributeCurrencyUpdate(this);
  }
  get ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDelete() {
    return new CatalogAttributeCurrencyDelete(this);
  }
  get storeCatalogDirectories() {
    return new StoreCatalogDirectories(this);
  }

  get ecommerceModuleStoreFindByIdProductFind() {
    return new EcommerceModuleStoreFindByIdProductFind(this);
  }
  get ecommerceModuleStoreFindByIdProductFindById() {
    return new EcommerceModuleStoreFindByIdProductFindById(this);
  }
  get ecommerceModuleStoreFindByIdProductCreate() {
    return new EcommerceModuleStoreFindByIdProductCreate(this);
  }
  get ecommerceModuleStoreFindByIdProductFindByIdUpdate() {
    return new EcommerceModuleStoreFindByIdProductFindByIdUpdate(this);
  }
  get ecommerceModuleStoreFindByIdProductFindByIdImageCreate() {
    return new EcommerceModuleStoreFindByIdProductFindByIdImageCreate(this);
  }
  get ecommerceModuleStoreFindByIdProductFindByIdOfferCreate() {
    return new EcommerceModuleStoreFindByIdProductFindByIdOfferCreate(this);
  }
  get ecommerceModuleStoreFindByIdCurrencyFind() {
    return new EcommerceModuleStoreFindByIdCurrencyFind(this);
  }
  get ecommerceModuleStoreFindByIdDirectoryFind() {
    return new EcommerceModuleStoreFindByIdDirectoryFind(this);
  }
  get ecommerceModuleStoreFindByIdDirectoryFindById() {
    return new EcommerceModuleStoreFindByIdDirectoryFindById(this);
  }
  get ecommerceModuleStoreFindByIdDirectoryCreate() {
    return new EcommerceModuleStoreFindByIdDirectoryCreate(this);
  }
  get ecommerceModuleStoreFindByIdDirectoryFindByIdUpdate() {
    return new EcommerceModuleStoreFindByIdDirectoryFindByIdUpdate(this);
  }
  get storeProducts() {
    return new StoreProducts(this);
  }

  providerConnectionOperations?: IProviderConnectionOperations;

  configureProviderConnections(operations: IProviderConnectionOperations) {
    this.providerConnectionOperations = operations;
  }

  get providerStoreAgent() {
    return new ProviderStoreAgent(this);
  }
  get providerConnectStore() {
    return new ProviderConnectStore(this);
  }
  get providerRotateStore() {
    return new ProviderRotateStore(this);
  }
  get providerRevokeStore() {
    return new ProviderRevokeStore(this);
  }
  get providerAdminAgent() {
    return new ProviderAdminAgent(this);
  }
  get providerConnectAdmin() {
    return new ProviderConnectAdmin(this);
  }
  get providerRotateAdmin() {
    return new ProviderRotateAdmin(this);
  }
  get providerRevokeAdmin() {
    return new ProviderRevokeAdmin(this);
  }
  get providerList() {
    return new ProviderList(this);
  }
  get providerAssociations() {
    return new ProviderAssociations(this);
  }
  get providerReconcile() {
    return new ProviderReconcile(this);
  }
  get providerFund() {
    return new ProviderFund(this);
  }
  get providerConnections() {
    return new ProviderConnections(this);
  }

  get storefrontConversations() {
    return new StorefrontConversations(this);
  }
  get storefrontDialog() {
    return new StorefrontDialog(this);
  }
  get storefrontOpenConsultation() {
    return new StorefrontOpenConsultation(this);
  }
  get storefrontOrderProduct() {
    return new StorefrontOrderProduct(this);
  }
  get storefrontOrderRecommendation() {
    return new StorefrontOrderRecommendation(this);
  }
  get storefrontDialogOrder() {
    return new StorefrontDialogOrder(this);
  }
  get storefrontResume() {
    return new StorefrontResume(this);
  }
  get storefrontExit() {
    return new StorefrontExit(this);
  }
  get storefront() {
    return new Storefront(this);
  }

  get customerWork() {
    return new CustomerWork(this, this.customerWorkWakeup);
  }

  get placedOrderSupport() {
    return new PlacedOrderSupport(this);
  }

  configureCustomerWorkWakeup(wake: (taskId: string) => void) {
    this.customerWorkWakeup = wake;
  }

  async workExecutions() {
    const { createService } =
      await import("@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap");
    return createService(this.appAssembly);
  }

  get messageDelivery() {
    return (this.socialMessageDelivery ??= new MessageDelivery(this));
  }

  wakeMessage(messageId: string) {
    this.messageDelivery.wake(messageId);
  }

  get telegramButtons() {
    return (this.nativeButtons ??= new TelegramButtons(this));
  }

  get chatInput() {
    return new ChatInput(this);
  }

  handleChatInput(
    subjectId: string,
    input: { kind: "message"; id: string },
  ): ReturnType<MessageDelivery["handle"]>;
  handleChatInput(
    subjectId: string,
    input: { kind: "action"; id: string },
  ): Promise<IStorefrontResult>;
  handleChatInput(
    subjectId: string,
    input: { kind: "message" | "action"; id: string },
  ) {
    return input.kind === "message"
      ? this.messageDelivery.handle(subjectId, input.id)
      : this.chatInput.handleAction(subjectId, input.id);
  }

  handleMessage(subjectId: string, messageId: string) {
    return this.handleChatInput(subjectId, { kind: "message", id: messageId });
  }

  async executeAssignedMessage(
    subjectId: string,
    messageId: string,
    threadId: string,
  ) {
    const work = await this.customerWork.pendingForMessage({
      messageId,
      threadId,
      subjectId,
    });
    if (!work) return;
    return (await this.workExecutions()).dispatchAssignedMessage(work);
  }

  // Compatibility for internal callers that have only the Social pointer.
  async processCustomerMessage(messageId: string, expectedThreadId?: string) {
    const work = await this.customerWork.pendingForMessage({
      messageId,
      threadId: expectedThreadId,
    });
    if (work) return this.handleMessage(work.assigneeId, messageId);
    return undefined;
  }

  async findWorkExecution(id: string) {
    const executions = await this.workExecutions();
    return executions.findExecution(id);
  }

  get executionMessages() {
    return createExecutionMessages(this.appAssembly);
  }

  get executionStages() {
    return createExecutionStages(this.appAssembly);
  }

  get workParticipants() {
    return createWorkParticipants(this.appAssembly);
  }

  get workPayment(): WorkPayment {
    return new WorkPayment(this);
  }

  get workLedger() {
    return new WorkLedger(
      this.modules.billing.transaction,
      this.module.subjectsToBillingModuleTransactions,
      createExecutionTransactions(this.appAssembly),
      () => this.workExecutions(),
      this.modules.billing.walletsToCurrencies,
      this.modules.billing.transactionsToWallets,
      this.modules.billing.transactionsToTransactions,
      this.modules.ecommerce.ordersToBillingModuleTransactions,
      this.modules.ecommerce
        .storesToBillingModuleWalletsToBillingModuleTransactions,
      this.module.subjectsToBillingModuleWallets,
      (keys, run) => this.repository.withWalletLocks(keys, run, true),
      (receipt, orderId) => this.workPayment.allocate(receipt, orderId),
    );
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  declare repository: Repository;

  latestProviderOperationsForTask(
    input: Parameters<WorkspaceRead["latestProviderOperationsForTask"]>[0],
  ) {
    return this.workspaceRead.latestProviderOperationsForTask(input);
  }

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    // Restoring a subject must not reactivate tokens issued before deletion.
    if (action !== "destroy") await this.repository.revokeTokens(record.id);
  }

  constructor(
    @inject(DI.IRepository) repository: Repository,
    @inject(SubjectDI.ISecurityNotificationsService)
    private readonly securityNotifications: SecurityNotifications,
    @inject(SubjectDI.IIsAuthorizedService)
    readonly isAuthorizedService: IsAuthorized,
    @inject(SubjectDI.IEcommerceOrderProceedService)
    readonly ecommerceOrderProceedService: EcommerceOrderProceed,
    @inject(SubjectDI.IEcommerceCatalogService)
    readonly ecommerceCatalog: EcommerceCatalog,
  ) {
    super(repository);
  }

  async sendSecurityNotifications() {
    await this.securityNotifications.execute();
  }

  configureRoleRevocation() {
    const { module, modules } = this;
    const revocation = new RoleRevocation({
      get subjectsToEcommerceModuleOrders() {
        return module.subjectsToEcommerceModuleOrders;
      },
      get rolesToEcommerceModuleProducts() {
        return module.role.module.rolesToEcommerceModuleProducts;
      },
      get order() {
        return modules.ecommerce.order;
      },
    });
    module.subjectsToRoles.configureRevocation(revocation);
    return revocation;
  }

  async ecommerceModuleOrderMutateCart(props: IMutateCartProps) {
    return new MutateCart({
      repository: this.repository,
      service: this,
      closeRemovedWork: (input) => this.customerWork.closeRemovedOrder(input),
    }).execute(props);
  }

  async ecommerceModuleOrderSelection(props: ICartSelectionProps) {
    return new CartSelection({
      repository: this.repository,
      service: this,
    }).execute(props);
  }

  async ecommerceModuleCartQuote(props: ICartQuoteProps) {
    return new CartSelection({
      repository: this.repository,
      service: this,
    }).quote(props);
  }

  async ecommerceModuleOrderCustomerDetails(props: ICustomerOrderDetailsProps) {
    return new CustomerOrderDetails({ service: this }).execute(props);
  }

  async ecommerceModuleOrderCartDetails(props: ICartDetailsProps) {
    return new CartDetails({ service: this }).execute(props);
  }

  async ecommerceModuleOrderRepeat(props: IRepeatOrderProps) {
    return new RepeatOrder({
      repository: this.repository,
      service: this,
    }).execute(props);
  }

  async ecommerceModuleOrderCreate(props: ICreateCartOrderProps) {
    return new CreateCartOrder({
      repository: this.repository,
      service: this,
    }).execute(props);
  }

  async ecommerceModuleFindOpenCartOrderWithProduct(
    props: IFindOpenCartOrderWithProductProps,
  ): Promise<string | null> {
    return new FindOpenCartOrderWithProduct({
      order: this.modules.ecommerce.order,
      ordersToProducts: this.modules.ecommerce.ordersToProducts,
      subjectsToEcommerceModuleOrders:
        this.module.subjectsToEcommerceModuleOrders,
    }).execute(props);
  }

  async ecommerceModuleResolveOrderCurrency(props: IResolveOrderCurrencyProps) {
    return new ResolveOrderCurrency({
      storesToProducts: this.modules.ecommerce.storesToProducts,
      attributeKey: this.modules.ecommerce.attributeKey,
      attributeKeysToAttributes:
        this.modules.ecommerce.attributeKeysToAttributes,
      productsToAttributes: this.modules.ecommerce.productsToAttributes,
      attributesToBillingModuleCurrencies:
        this.modules.ecommerce.attributesToBillingModuleCurrencies,
      currency: this.modules.billing.currency,
    }).execute(props);
  }

  async ecommerceModuleOrderRetryableIds(props: IRetryableOrderIdsProps) {
    return new RetryableOrderIds(this).execute(props);
  }

  async ecommerceModuleOrderPurchaseDetails(props: IOrderPurchaseDetailsProps) {
    return new OrderPurchaseDetails({ service: this }).execute(props);
  }

  async ecommerceModuleOrderPurchasePayments(
    props: IRetryableOrderIdsProps & { subjectId: string },
  ) {
    return new RetryableOrderIds(this).purchasePayments(props);
  }

  async ecommerceModuleOrderSettledIds(props: { orderIds: string[] }) {
    return new RetryableOrderIds(this).settledIds(props);
  }

  async ecommerceModuleOrderSetCurrency(props: ISetOrderCurrencyProps) {
    return new SetOrderCurrency({ service: this }).execute(props);
  }

  async ecommerceModuleOrderAssertAccess(props: IEcommerceOrderAccessProps) {
    return new EcommerceOrderAccess({
      subjectsToOrders: this.module.subjectsToEcommerceModuleOrders,
      ordersToProducts: this.modules.ecommerce.ordersToProducts,
    }).execute(props);
  }

  async ecommerceModuleOrderFreezeSubscriptionPeriod(
    props: IFreezeSubscriptionPeriodProps,
  ) {
    return new FreezeSubscriptionPeriod({ service: this }).execute(props);
  }

  async isAuthorized(props: IIsAuthorizedExecuteProps): Promise<any> {
    return withConsistencySnapshot(() =>
      this.isAuthorizedService.execute(props),
    );
  }

  async socialModuleProfileAvatarUpdate(
    props: ISocialModuleProfileAvatarUpdateProps & { personalOwnerId?: string },
  ) {
    const { personalOwnerId, ...input } = props;
    return new SocialModuleProfileAvatarUpdate({
      assertOwner: personalOwnerId
        ? (profileId) =>
            new ProfileOwnership(this).assertOwner(personalOwnerId, profileId)
        : undefined,
      file: this.modules.fileStorage.file,
      profile: this.modules.social.profile,
      relations:
        this.modules.social.profile.module.profilesToFileStorageModuleFiles,
      action: this.module.action,
    }).execute(input);
  }

  async socialModuleProfileMcpCatalogOpen(
    props: IProfileMcpCatalogOpenProps,
  ): Promise<IProfileMcpCatalogSession> {
    return this.getSocialModuleProfileMcpCatalogService().open(props);
  }

  async socialModuleProfileAvatarFind(props: {
    socialModuleProfileId: string | undefined;
  }) {
    return new SocialModuleProfileAvatarUpdate({
      file: this.modules.fileStorage.file,
      profile: this.modules.social.profile,
      relations:
        this.modules.social.profile.module.profilesToFileStorageModuleFiles,
      action: this.module.action,
    }).find(props.socialModuleProfileId);
  }

  async socialModuleProfileAiToolLoopRun(
    props: ISocialProfileAiToolLoopProps,
  ): Promise<ISocialProfileAiToolLoopResult> {
    return this.getSocialModuleProfileAiToolLoopService().run(props);
  }

  socialModuleProfileAiContextCreate(
    props: Omit<IAiContextServiceProps, "modules">,
  ): IAiContextService {
    return this.createSocialModuleProfileAiContextService({
      ...props,
      modules: this.modules,
    });
  }

  socialModuleProfileAiExecutionActionReporterCreate(
    props: IAiExecutionActionReporterProps,
  ): IAiExecutionActionReporter {
    return this.createSocialModuleProfileAiExecutionActionReporter(props);
  }

  async socialModuleChatThreadOpenRouterModelUpdate(props: {
    subjectId: string;
    socialModuleChatId: string;
    socialModuleThreadId: string;
    modelId: string;
  }): Promise<ISocialModuleThread> {
    await this.customerWork.assertChatAccess({
      subjectId: props.subjectId,
      chatId: props.socialModuleChatId,
      threadId: props.socialModuleThreadId,
      edit: true,
      settingsOperation: "update-thread",
    });
    await this.socialModuleChatLifecycleAssertThreadBelongsToChat({
      socialModuleChatId: props.socialModuleChatId,
      socialModuleThreadId: props.socialModuleThreadId,
    });

    const thread = await this.modules.social.thread.findById({
      id: props.socialModuleThreadId,
    });

    if (!thread) {
      throw new Error("Not found error. Social module thread not found");
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      let current;
      if (attempt) {
        current = await this.modules.social.thread.findById({ id: thread.id });
      } else {
        current = thread;
      }
      const metadata = setRbacAiThreadModelPreference({
        metadata: current.metadata,
        modelId: props.modelId,
      });
      const updated = await this.modules.social.thread.update({
        id: current.id,
        data: {
          metadataNamespaceUpdate: {
            namespace: "rbacAiThreadPreferences",
            expectedValue: current.metadata.rbacAiThreadPreferences ?? null,
            value: metadata.rbacAiThreadPreferences,
          },
        },
      });
      if (updated) return updated;
    }
    throw new Error(
      "Conflict error. Thread preferences changed concurrently. Retry with the current thread.",
    );
  }

  async logout(props: ILogoutExecuteProps) {
    const logout = new Logout({
      me: (meProps) => this.me(meProps),
      update: ({ id, data }) => this.update({ id, data }),
    });
    const result = await logout.execute(props);

    return result;
  }

  async me(props: IMeExecuteProps) {
    return new Me({
      findById: ({ id }) => this.findById({ id }),
    }).execute(props);
  }

  async recordActivity(props: IRecordActivityExecuteProps) {
    return new RecordActivity({
      update: ({ id, data }) => this.update({ id, data }),
    }).execute(props);
  }

  async init(props: IInitExecuteProps) {
    return new Init({
      me: (meProps) => this.me(meProps),
      recordActivity: (recordActivityProps) =>
        this.recordActivity(recordActivityProps),
    }).execute(props);
  }

  async refresh(props: IRefreshExecuteProps) {
    return new Refresh({
      findById: ({ id }) => this.findById({ id }),
      recordActivity: (recordActivityProps) =>
        this.recordActivity(recordActivityProps),
    }).execute(props);
  }

  async authenticationEmailAndPasswordRegistrationCode(props: ICodeRequest) {
    return new PasswordRegistration(this).request(props);
  }

  async authenticationLoginAndPassowrd({
    guestToken,
    ...props
  }: IAuthenticationEmailAndPasswordExecuteProps & { guestToken?: string }) {
    const authentication = await new AuthenticationEmailAndPassword(
      this.repository,
      this,
    ).execute(props);

    const result = await this.completeUserAuthentication(
      authentication,
      guestToken,
    );

    return result;
  }

  get ethereumVirtualMachine() {
    return new AuthenticationEthereumVirtualMachine(this);
  }

  async authenticationEthereumVirtualMachineNonce(props: IChallengeProps) {
    return this.ethereumVirtualMachine.challenge.issue(props);
  }

  async authenticationEthereumVirtualMachine({
    guestToken,
    ...props
  }: IAuthenticationEthereumVirtualMachineExecuteProps & {
    guestToken?: string;
  }) {
    const authentication = await this.ethereumVirtualMachine.execute(props);

    const result = await this.completeUserAuthentication(
      authentication,
      guestToken,
    );

    return result;
  }

  async authenticationOAuthStart(props: IAuthenticationOAuthStartExecuteProps) {
    return new AuthenticationOAuthStart(this.repository, this).execute(props);
  }

  async authenticationOAuthCallback(
    props: IAuthenticationOAuthCallbackExecuteProps,
  ) {
    return new AuthenticationOAuthCallback(this.repository, this).execute(
      props,
    );
  }

  async authenticationOAuthExchange({
    guestToken,
    ...props
  }: IAuthenticationOAuthExchangeExecuteProps & { guestToken?: string }) {
    const authentication = await new AuthenticationOAuthExchange(
      this.repository,
    ).execute(props);

    const result = await this.completeUserAuthentication(
      authentication,
      guestToken,
    );

    return result;
  }

  async createFirstAdministrator(
    props: IFirstAdministratorProps,
  ): Promise<IFirstAdministratorResult> {
    return new FirstAdministrator(this).execute(props);
  }

  async socialModuleProfileOwnershipEnsure(props: { subjectId: string }) {
    return new ProfileOwnership(this).ensure(props);
  }

  async blogModuleArticleCreate(props: {
    subjectId: string;
    data: IArticleCreateInput;
  }) {
    return new BlogModuleArticleCreate(this).execute(props);
  }

  async revalidateHostCache() {
    await requestHostRevalidation({ path: "/", type: "layout" });
  }

  permissionDefaults() {
    return new PermissionDefaults(
      this.module.role.module.permission,
      this.module.role.module.rolesToPermissions,
    ).execute();
  }

  get diagnostics() {
    return new Diagnostics();
  }

  async isAdmin(subjectId: string) {
    return this.isAuthorizedService.hasRootPermission(subjectId);
  }

  async authenticationMe(props: { subjectId: string }) {
    return new AuthenticationMe(this).execute(props);
  }

  private readonly profiles = createSnapshotCache<
    (IModel & { authenticated: boolean }) | null
  >({
    ttlMs: RBAC_READ_CACHE_TTL_MS,
    maxSize: 512,
  });

  /** Called after the access token and current revocation mark are verified. */
  async authenticationProfile(subjectId: string) {
    const read = async () => {
      const subject = await this.authenticationMe({ subjectId });
      if (!subject) {
        return null;
      }
      return {
        ...selectSchema.parse(subject),
        authenticated: subject.authenticated,
      };
    };
    if (!RBAC_READ_CACHE_TTL_MS) {
      return read();
    }
    return withConsistencySnapshot(() => this.profiles(subjectId, read));
  }

  protected async completeUserAuthentication<T extends { jwt: string }>(
    result: T,
    guestToken?: string,
  ): Promise<T> {
    if (!RBAC_JWT_SECRET)
      throw new Error("Configuration error. RBAC_JWT_SECRET not set");
    const decoded = await verify(result.jwt, RBAC_JWT_SECRET, "HS256");
    const subjectId = decoded.subject?.["id"];
    if (typeof subjectId !== "string")
      throw new Error(
        "Authentication error. No Subject in authenticated session",
      );
    await this.socialModuleProfileOwnershipEnsure({ subjectId });
    if (guestToken) {
      await new MergeGuestCart(this, this.customerWork).execute({
        subjectId,
        guestToken,
      });
    }
    return result;
  }

  async deleteAnonymousSubjects(props?: IDeleteAnonymousSubjectsExecuteProps) {
    return new DeleteAnonymousSubjects({
      find: (findProps) => this.find(findProps),
      delete: ({ id }, candidate) =>
        this.repository.inTransaction(async () => {
          if (
            !(await this.repository.lockAnonymousSubject(
              id,
              candidate.updatedAt,
            ))
          ) {
            throw new Error(
              "Conflict error. Anonymous subject changed during cleanup",
            );
          }
          if (await this.hasRetainedSubjectLinks(id)) {
            throw new Error("Conflict error. Subject has retained records");
          }
          await this.purgeForMaintenance(id);
        }),
      blockers: this.anonymousSubjectRetentionBlockers(),
    }).execute(props);
  }

  /**
   * Relations that keep an inactive anonymous subject. A project extends the
   * list from its `startup` service subclass when it owns other subject
   * relations.
   */
  anonymousSubjectRetentionBlockers(): IAnonymousSubjectRetentionBlocker[] {
    return [
      {
        reason: "identity",
        find: (findProps) => this.module.subjectsToIdentities.find(findProps),
      },
      {
        reason: "ecommerce-module-order",
        find: (findProps) =>
          this.module.subjectsToEcommerceModuleOrders.find(findProps),
      },
      {
        reason: "social-module-profile",
        find: (findProps) =>
          this.module.subjectsToSocialModuleProfiles.find(findProps),
      },
      {
        reason: "role",
        find: (findProps) => this.module.subjectsToRoles.find(findProps),
      },
      {
        reason: "billing-module-wallet",
        find: (findProps) =>
          this.module.subjectsToBillingModuleWallets.find(findProps),
      },
    ];
  }

  async deanonymize(props: IDeanonymizeExecuteProps) {
    return new Deanonymize({
      findById: ({ id }) => this.findById({ id }),
      identity: this.module.identity,
      subjectsToIdentities: this.module.subjectsToIdentities,
    }).execute(props);
  }

  get ecommerceModuleOrderPaymentDispatch() {
    return new OrderPaymentDispatch(this.modules.ecommerce.order.paymentIntent);
  }

  get billingModuleWalletFind() {
    return new Wallets(this);
  }

  get billingModuleWalletCreate() {
    return new CreateWallet(this);
  }

  get ecommerceModuleStoreIdBillingModuleWalletFind() {
    return new StoreWallets(this);
  }

  get ecommerceModuleStoreIdBillingModuleWalletAssignmentFind() {
    return new StoreWalletAssignments(this);
  }
  get ecommerceModuleStoreIdBillingModuleWalletOptions() {
    return new StoreWalletOptions(this);
  }

  get ecommerceModuleStoreIdBillingModuleRevenueAccountCreate() {
    return new CreateStoreRevenueAccount(this);
  }

  get ecommerceModuleStoreIdBillingModuleWalletAssignmentCreate() {
    return new AssignStoreWallet(this);
  }

  get ecommerceModuleStoreIdBillingModuleWalletAssignmentIdEnd() {
    return new EndStoreWalletAssignment(this);
  }

  get ecommerceModuleStoreIdOfferIdPriceCreate() {
    return new PublishOfferPrice(this);
  }

  get ecommerceModuleStoreIdOfferIdPriceHistory() {
    return new OfferPriceHistory(this);
  }

  get billingModuleWalletFindById() {
    return new Wallet(this);
  }

  get billingModuleTransactionFind() {
    return new TransactionFind(this);
  }
  get billingModuleTransactionCreate() {
    return new TransactionCreate(this);
  }
  get billingModuleTransactionFindByIdPlanCopy() {
    return new TransactionFindByIdPlanCopy(this);
  }
  get billingModuleTransactionFindByIdPlanComplete() {
    return new TransactionFindByIdPlanComplete(this);
  }
  get billingModuleTransactionFindByIdPlanCancel() {
    return new TransactionFindByIdPlanCancel(this);
  }
  get billingModuleTransactionFindByIdPlanFulfil() {
    return new TransactionFindByIdPlanFulfil(this);
  }
  get billingModuleTransactionFindByIdFactCorrect() {
    return new TransactionFindByIdFactCorrect(this);
  }
  get billingModuleTransactionFindByIdFactMatch() {
    return new TransactionFindByIdFactMatch(this);
  }
  get billingModuleWalletIdHistory() {
    return new WalletHistory(this);
  }
  get billingModuleWalletIdTransferRecipientFindById() {
    return new WalletTransferRecipientFindById(this);
  }

  get billingModuleWalletIdCurrencyPolicyUpdate() {
    return new UpdateWalletCurrencyPolicy(this);
  }
  get billingModuleWalletIdTitleUpdate() {
    return new UpdateWalletTitle(this);
  }

  get billingModuleWalletIdServicingStart() {
    return new StartWalletServicing(this);
  }

  get billingModuleWalletIdServicingIdEnd() {
    return new EndWalletServicing(this);
  }

  get billingModuleWalletIdTransferQuote() {
    return new QuoteWalletTransfer(this);
  }

  get billingModuleWalletIdTransferConfirm() {
    return new ConfirmWalletTransfer(this);
  }

  get billingModuleWalletIdExchangeQuote() {
    return new QuoteWalletExchange(this);
  }

  get billingModuleWalletIdExchangeConfirm() {
    return new ConfirmWalletExchange(this);
  }

  get billingModuleWalletIdOrderIdPaymentPrepare() {
    return new PrepareWalletPayment(this);
  }

  get billingModuleWalletIdOrderIdPaymentConfirm() {
    return new ConfirmWalletPayment(this, this.ecommerceOrderProceedService);
  }

  get ecommerceModuleStoreIdBillingModuleWalletFindById() {
    return new StoreWallet(this);
  }
  get ecommerceModuleStoreIdBillingModuleWalletFindByIdTransferOfferFind() {
    return new StoreWalletTransferOffers(this);
  }

  get ecommerceModuleStoreIdBillingModuleWalletIdHistory() {
    return new StoreWalletHistory(this);
  }
  get ecommerceModuleStoreIdBillingModuleWalletIdTransferRecipientFindById() {
    return new StoreWalletTransferRecipientFindById(this);
  }

  get ecommerceModuleStoreIdBillingModuleWalletIdCurrencyPolicyUpdate() {
    return new UpdateStoreWalletCurrencyPolicy(this);
  }
  get ecommerceModuleStoreIdBillingModuleWalletIdTitleUpdate() {
    return new UpdateStoreWalletTitle(this);
  }

  get ecommerceModuleStoreIdBillingModuleWalletIdServicingStart() {
    return new StartStoreWalletServicing(this);
  }

  get ecommerceModuleStoreIdBillingModuleWalletIdServicingIdEnd() {
    return new EndStoreWalletServicing(this);
  }

  get ecommerceModuleStoreIdBillingModuleWalletIdTransferQuote() {
    return new QuoteStoreWalletTransfer(this);
  }

  get ecommerceModuleStoreIdBillingModuleWalletIdTransferConfirm() {
    return new ConfirmStoreWalletTransfer(this);
  }

  get ecommerceModuleStoreIdBillingModuleWalletIdOrderIdPaymentPrepare() {
    return new PrepareStoreWalletPayment(this);
  }

  get ecommerceModuleStoreIdBillingModuleWalletIdOrderIdPaymentConfirm() {
    return new ConfirmStoreWalletPayment(
      this,
      this.ecommerceOrderProceedService,
    );
  }

  get ecommerceModuleOrderIdWalletOption() {
    return new CheckoutWalletOptions(this);
  }

  get ecommerceModuleOrderIdSubscriptionRenewalCancel() {
    return new CancelSubscriptionRenewal(this);
  }

  get ecommerceModuleOrderIdPaymentFind() {
    return new OrderPayments(this);
  }

  get ecommerceModuleStoreIdOrderIdPaymentFind() {
    return new StoreOrderPayments(this);
  }

  get ecommerceModuleStoreIdOrderIdPayoutAllocationCreate() {
    return new AllocateOrderPayout(this);
  }

  get ecommerceModuleStoreIdOrderIdWorkExpenseCreate() {
    return new RecordOrderWorkExpense(this);
  }

  get ecommerceModuleOrderPaymentCheck() {
    return new OrderPaymentCheck(
      this.modules.ecommerce.order.paymentIntent,
      this.ecommerceModuleOrderStripePayment,
    );
  }

  get ecommerceModuleOrderStripePayment() {
    return new StripeOrderPayment(this);
  }

  async ecommerceModuleOrderResolveProviderPeriod(
    props: IProviderPeriodReceipt,
  ) {
    return new ProviderPeriod({
      repository: this.repository,
      service: this,
    }).execute(props);
  }

  async ecommerceModuleOrderRenewal(
    props: IOrderRenewalProps,
    internal?: { skipProviderReconciliation?: boolean },
  ) {
    const renewal = await this.orderRenewal.execute(props, internal);
    if (renewal.orderId) {
      await this.orderWork.postRenewalInvoice(renewal.orderId, props.subjectId);
    }
    return renewal;
  }

  private get orderRenewal() {
    return new OrderRenewal({
      repository: this.repository,
      service: this,
      proceed: this.ecommerceOrderProceedService,
    });
  }

  ecommerceModuleOrderCancelSubscriptionRenewal(props: IOrderRenewalProps) {
    return this.orderRenewal.cancelRenewal(props);
  }

  ecommerceModuleOrderCanCancelLocalRenewal(
    ...args: Parameters<OrderRenewal["canCancelLocalRenewal"]>
  ) {
    return this.orderRenewal.canCancelLocalRenewal(...args);
  }

  ecommerceModuleOrderWalletRenewalStatus(
    props: Parameters<OrderRenewal["walletStatus"]>[0],
  ) {
    return this.orderRenewal.walletStatus(props);
  }

  async ecommerceOrderCheckout(
    props: IEcommerceOrderCheckoutExecuteProps,
    internal?: ICheckoutOptions,
  ) {
    const result = await new EcommerceOrderCheckout({
      repository: this.repository,
      assertPaymentStage: (subjectId, orderId) =>
        this.orderWork.assertPaymentStage(subjectId, orderId),
      settledOrderIds: (input) => this.ecommerceModuleOrderSettledIds(input),
      findById: ({ id }) => this.findById({ id }),
      module: this.module,
      modules: this.modules,
    }).execute(props, internal);
    if (
      result.billingModule.invoices.some((invoice) => invoice.status === "paid")
    ) {
      await this.ecommerceOrderProceedService.fulfillConfirmedCheckout(
        props.id,
        props.ecommerceModule.orders.map((order) => order.id),
        result.billingModule.invoices,
      );
    }
    return result;
  }

  async crmModuleFormRequestCreate(props: ICrmFormRequestCreateProps) {
    return this.getCrmFormRequestCreateService().execute(props);
  }

  async ecommerceProductCheckout(props: IEcommerceProductCheckoutProps) {
    return this.getEcommerceProductCheckoutService().execute(props);
  }

  async socialModuleChatParticipants(props: IChatParticipantsProps) {
    return new ChatParticipants(this).execute(props);
  }

  async ecommerceOrdersToProductsList(
    props: IEcommerceOrdersToProductsListExecuteProps,
  ) {
    return new EcommerceOrdersToProductsList({
      ordersToProducts: this.modules.ecommerce.ordersToProducts,
      subjectsToEcommerceModuleOrders:
        this.module.subjectsToEcommerceModuleOrders,
    }).execute(props);
  }

  async socialModuleChatSubjectsWithSocialModuleProfiles(
    props: IChatSubjectsWithSocialModuleProfilesProps,
  ) {
    return new ChatSubjectsWithSocialModuleProfiles(this.repository).execute(
      props,
    );
  }

  async socialModuleChatCreate(props: {
    subjectId: string;
    data: Partial<ISocialModuleChat>;
    requestedSocialModuleProfileId?: string;
  }) {
    return this.getChatLifecycleService().createPersonalChat(props);
  }

  async socialModuleChatLifecycleCreateChatWithDefaultThread(props: {
    subjectId: string;
    data: Partial<ISocialModuleChat>;
    requestedSocialModuleProfileId?: string;
    autoBootstrapProfile: boolean;
  }) {
    return this.getChatLifecycleService().createChatWithDefaultThread(props);
  }

  async socialModuleChatLifecycleAssertSubjectOwnsChat(props: {
    subjectId: string;
    socialModuleChatId: string;
    socialModuleProfileId?: string;
  }) {
    return this.getChatLifecycleService().assertSubjectOwnsChat(props);
  }

  async socialModuleChatLifecycleResolveSubjectProfileIdInChat(props: {
    subjectId: string;
    socialModuleChatId: string;
  }) {
    return this.getChatLifecycleService().resolveSubjectProfileIdInChat(props);
  }

  async socialModuleChatLifecycleAssertThreadBelongsToChat(props: {
    socialModuleChatId: string;
    socialModuleThreadId: string;
  }) {
    return this.getChatLifecycleService().assertThreadBelongsToChat(props);
  }

  async socialModuleChatLifecycleEnsureDefaultThreadForChat(props: {
    socialModuleChatId: string;
  }): Promise<ISocialModuleThread> {
    return this.getChatLifecycleService().ensureDefaultThreadForChat(props);
  }

  async socialModuleChatNormalizeMessageThreadPlacement(props: {
    chatId: string;
    threadId: string;
    messageId: string;
  }) {
    return new ChatGrants(this).normalizeMessageThread(
      props.chatId,
      props.threadId,
      props.messageId,
    );
  }

  async ecommerceOrderProceed(props: IEcommerceOrderProceedProps) {
    return this.ecommerceOrderProceedService.execute(props);
  }

  async telegramBootstrap(
    props: ITelegramBootstrapExecuteProps,
  ): Promise<ITelegramBootstrapResult> {
    const result = await this.telegramBootstrapService().execute(props);
    await this.socialModuleProfileOwnershipEnsure({
      subjectId: result.rbacModuleSubject.id,
    });
    return result;
  }

  async telegramStorefrontCustomer(fromId: string, issueAccessToken: boolean) {
    return this.telegramBootstrapService().executeCustomer(
      fromId,
      issueAccessToken,
    );
  }

  private telegramBootstrapService() {
    const grants = new ChatGrants(this);
    return new TelegramBootstrap({
      createRegistrationWallet: (id) =>
        new RegistrationWallet(this).execute(id),
      createOwnedChat: (subjectId, data) =>
        this.chatOwnership.create(subjectId, data),
      withThreadPlacementLock: (chatId, operation) =>
        this.repository.withChatSettingsLock(chatId, operation),
      grantMember: (chatId, subjectId, membershipId) =>
        grants.telegramMember(chatId, subjectId, membershipId),
      grantThread: (chatId, threadId, placementId) =>
        grants.newThread(chatId, threadId, placementId),
      findById: ({ id }) => this.findById({ id }),
      identity: this.module.identity,
      social: this.modules.social,
      subjectsToIdentities: this.module.subjectsToIdentities,
      subjectsToSocialModuleProfiles:
        this.module.subjectsToSocialModuleProfiles,
      resolvePersonalAiAgent: (personalAiAgentProps) =>
        this.telegramPersonalAiAgentEnsure(personalAiAgentProps),
    });
  }

  async telegramPersonalAiAgentEnsure(
    props: ITelegramPersonalAiAgentExecuteProps,
  ): Promise<ITelegramPersonalAiAgentResult> {
    return new TelegramPersonalAiAgent({
      connectProfile: ({ subjectId, profileId, chatId, variant }) =>
        this.repository.withChatSettingsLock(chatId, async () => {
          const relation = this.modules.social.profilesToChats;
          const existing = await relation.find({
            params: {
              filters: {
                and: [
                  { column: "chatId", method: "eq", value: chatId },
                  { column: "profileId", method: "eq", value: profileId },
                ],
              },
            },
          });
          if (!existing.length) {
            const membership = await relation.create({
              data: { chatId, profileId, variant },
            });
            await new ChatGrants(this).telegramMember(
              chatId,
              subjectId,
              membership.id,
            );
          }
        }),
      findSubjects: (findProps) => this.find(findProps),
      social: this.modules.social,
      subjectsToSocialModuleProfiles:
        this.module.subjectsToSocialModuleProfiles,
    }).execute(props);
  }

  async telegramSyncMembership(
    props: ITelegramSyncMembershipExecuteProps,
  ): Promise<ITelegramSyncMembershipResult> {
    return new TelegramSyncMembership({
      role: this.module.role,
      subjectsToRoles: this.module.subjectsToRoles,
      rolesToEcommerceModuleProducts:
        this.module.role.module.rolesToEcommerceModuleProducts,
    }).execute(props);
  }

  protected getChatLifecycleService() {
    return new ChatLifecycleService(this);
  }

  protected getCrmFormRequestCreateService() {
    return new CrmFormRequestCreate(this);
  }

  protected getEcommerceProductCheckoutService() {
    return new EcommerceProductCheckout(this);
  }

  protected getSocialModuleProfileMcpCatalogService() {
    return new ProfileMcpCatalogService();
  }

  protected getSocialModuleProfileAiToolLoopService() {
    return new SocialProfileAiToolLoop();
  }

  protected createSocialModuleProfileAiContextService(
    props: IAiContextServiceProps,
  ): IAiContextService {
    return new AiContextService(props);
  }

  protected createSocialModuleProfileAiExecutionActionReporter(
    props: IAiExecutionActionReporterProps,
  ) {
    return new AiExecutionActionReporter(props);
  }
}

export type {
  ICrmModuleFormRequestCreateProps,
  IEcommerceProductCheckoutProps,
  IAiContextService,
  IAiContextServiceProps,
  IAiContextPrepareProps,
  IAiContextPreparation,
  IAiContextHistoryMessage,
  IAiExecutionActionReporter,
  IAiExecutionActionReporterProps,
  IOpenRouterBillingLedgerEntry,
  IProfileMcpCatalogSession,
  ISocialProfileAiTool,
  ISocialProfileAiToolLoopProps,
  ISocialProfileAiToolLoopResult,
  TOpenRouterBillingPurpose,
} from "./public-contract";
