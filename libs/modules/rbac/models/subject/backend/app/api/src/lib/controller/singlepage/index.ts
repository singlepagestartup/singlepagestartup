import { Handler as AuthorPublications } from "../startup/blog/article/publications";
import { Handler as AuthorPublicationProducts } from "../startup/ecommerce-module/publication-products";
import { Handler as BlogArticlePrivateFiles } from "../startup/blog/article/private-files";
import { RequestBodyFitsUploadLimit } from "@sps/file-storage/models/file/backend/app/middlewares";
import { Handler as ProtectedFile } from "../startup/protected-file";
import { Handler as OrderPaymentProvider } from "../startup/ecommerce-module/order/payment-intent/provider";
import { Handler as OrderPaymentCheck } from "../startup/ecommerce-module/order/payment-intent/check";
import { Handler as OrderPaymentWebhook } from "../startup/ecommerce-module/order/payment-intent/provider-webhook";
import { Handler as ProviderConnections } from "../startup/provider-connections";
import { Handler as CustomerWork } from "../startup/ecommerce-module/customer-work";
import { Handler as EcommerceCatalog } from "../startup/ecommerce-module/catalog";
import { Handler as StoreCatalogDirectories } from "../startup/ecommerce-module/catalog/directories";
import { Handler as StoreProducts } from "../startup/ecommerce-module/product/store-management";
import { Handler as BlogArticleCreate } from "../startup/blog/article/create";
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
import { publicationInlineImageLimits } from "@sps/rbac/models/subject/sdk/model";
import { Service } from "../../service";
import { Context } from "hono";
import {
  RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ACCOUNT,
  RBAC_RATE_LIMIT_CREDENTIAL_ATTEMPTS_PER_ADDRESS,
  RBAC_RATE_LIMIT_SESSION_ATTEMPTS_PER_ADDRESS,
} from "@sps/shared-utils";
import {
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
import { Handler as CrmWorkspace } from "../startup/crm-module/workspace";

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
import { Handler as CreateStoreRevenueAccount } from "../startup/ecommerce-module/store/id/billing-module/revenue-account/create";
import { Handler as AssignStoreWallet } from "../startup/ecommerce-module/store/id/billing-module/wallet-assignment/create";
import { Handler as EndStoreWalletAssignment } from "../startup/ecommerce-module/store/id/billing-module/wallet-assignment/id/end";
import { Handler as PublishOfferPrice } from "../startup/ecommerce-module/store/id/offer/id/price/create";
import { Handler as OfferPriceHistory } from "../startup/ecommerce-module/store/id/offer/id/price-history";
import { Handler as Wallet } from "../startup/billing-module/wallet/find-by-id";
import { Handler as WalletHistory } from "../startup/billing-module/wallet/id/history";
import { Handler as UpdateWalletCurrencyPolicy } from "../startup/billing-module/wallet/id/currency-policy/update";
import { Handler as StartWalletServicing } from "../startup/billing-module/wallet/id/servicing/start";
import { Handler as EndWalletServicing } from "../startup/billing-module/wallet/id/servicing/id/end";
import { Handler as QuoteWalletTransfer } from "../startup/billing-module/wallet/id/transfer/quote";
import { Handler as ConfirmWalletTransfer } from "../startup/billing-module/wallet/id/transfer/confirm";
import { Handler as QuoteWalletExchange } from "../startup/billing-module/wallet/id/exchange/quote";
import { Handler as ConfirmWalletExchange } from "../startup/billing-module/wallet/id/exchange/confirm";
import { Handler as QuoteWalletFunding } from "../startup/billing-module/wallet/id/store-funding/id/quote";
import { Handler as ConfirmWalletFunding } from "../startup/billing-module/wallet/id/store-funding/id/confirm";
import { Handler as PrepareWalletPayment } from "../startup/billing-module/wallet/id/order/id/payment/prepare";
import { Handler as ConfirmWalletPayment } from "../startup/billing-module/wallet/id/order/id/payment/confirm";
import { Handler as StoreWallet } from "../startup/ecommerce-module/store/id/billing-module/wallet/find-by-id";
import { Handler as StoreWalletHistory } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/history";
import { Handler as UpdateStoreWalletCurrencyPolicy } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/currency-policy/update";
import { Handler as StartStoreWalletServicing } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/servicing/start";
import { Handler as EndStoreWalletServicing } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/servicing/id/end";
import { Handler as QuoteStoreWalletTransfer } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/transfer/quote";
import { Handler as ConfirmStoreWalletTransfer } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/transfer/confirm";
import { Handler as QuoteStoreWalletExchange } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/exchange/quote";
import { Handler as ConfirmStoreWalletExchange } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/exchange/confirm";
import { Handler as QuoteStoreWalletFunding } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/store-funding/id/quote";
import { Handler as ConfirmStoreWalletFunding } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/store-funding/id/confirm";
import { Handler as QuoteStoreWalletPayout } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/payout/quote";
import { Handler as ConfirmStoreWalletPayout } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/payout/confirm";
import { Handler as PrepareStoreWalletPayment } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/order/id/payment/prepare";
import { Handler as ConfirmStoreWalletPayment } from "../startup/ecommerce-module/store/id/billing-module/wallet/id/order/id/payment/confirm";
import { Handler as CheckoutWalletOptions } from "../startup/ecommerce-module/order/id/wallet-option";
import { Handler as CancelSubscriptionRenewal } from "../startup/ecommerce-module/order/id/subscription-renewal/cancel";
import { Handler as OrderPayments } from "../startup/ecommerce-module/order/id/payment/find";
import { Handler as StoreOrderPayments } from "../startup/ecommerce-module/store/id/order/id/payment/find";
import { Handler as AllocateOrderPayout } from "../startup/ecommerce-module/store/id/order/id/payout-allocation/create";
import { Handler as RecordOrderWorkExpense } from "../startup/ecommerce-module/store/id/order/id/work-expense/create";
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
    const personalProfileOwner = new RequestProfileSubjectIdOwner().init({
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
    const crmSignedInSubject = signedInSubject;
    const profilePath = "/:id/social-module/profiles/:profileId";
    const publications = profilePath + "/publications";
    const publicationBodyLimit = new RequestBodyFitsLimitMiddleware({
      maxBytes: publicationInlineImageLimits.maxMediaBytes + 1024 * 1024,
      limitName: "publication upload limit",
    }).init();
    const publicationProducts = profilePath + "/publication-products";
    const crmStores = {
      method: "GET" as const,
      path: "/:id/crm-module/workspace/stores",
      handler: (c: Context) =>
        new CrmWorkspace(this.service.crmWorkspace, "stores").execute(c),
      middlewares: [crmSignedInSubject],
    };
    const crmOptions = {
      method: "GET" as const,
      path: "/:id/crm-module/workspace/options",
      handler: (c: Context) =>
        new CrmWorkspace(this.service.crmWorkspace, "options").execute(c),
      middlewares: [crmSignedInSubject],
    };
    const crmOverview = {
      method: "GET" as const,
      path: "/:id/crm-module/workspace/overview",
      handler: (c: Context) =>
        new CrmWorkspace(this.service.crmWorkspace, "overview").execute(c),
      middlewares: [crmSignedInSubject],
    };
    const crmOrders = {
      method: "GET" as const,
      path: "/:id/crm-module/workspace/orders",
      handler: (c: Context) =>
        new CrmWorkspace(this.service.crmWorkspace, "orders").execute(c),
      middlewares: [crmSignedInSubject],
    };
    const crmOrder = {
      method: "GET" as const,
      path: "/:id/crm-module/workspace/order",
      handler: (c: Context) =>
        new CrmWorkspace(this.service.crmWorkspace, "order").execute(c),
      middlewares: [crmSignedInSubject],
    };
    const customerRoutes = (["customers", "customer"] as const).map(
      (operation) => ({
        method: "GET" as const,
        path: `/:id/crm-module/workspace/${operation}`,
        handler: (c: Context) =>
          new CrmWorkspace(this.service.crmWorkspace, operation).execute(c),
        middlewares: [crmSignedInSubject],
      }),
    );
    const crmEmployees = {
      method: "GET" as const,
      path: "/:id/crm-module/workspace/employees",
      handler: (c: Context) =>
        new CrmWorkspace(this.service.crmWorkspace, "employees").execute(c),
      middlewares: [crmSignedInSubject],
    };
    const crmEmployee = {
      method: "GET" as const,
      path: "/:id/crm-module/workspace/employee",
      handler: (c: Context) =>
        new CrmWorkspace(this.service.crmWorkspace, "employee").execute(c),
      middlewares: [crmSignedInSubject],
    };
    const crmFunnels = {
      method: "GET" as const,
      path: "/:id/crm-module/workspace/funnels",
      handler: (c: Context) =>
        new CrmWorkspace(this.service.crmWorkspace, "funnels").execute(c),
      middlewares: [crmSignedInSubject],
    };
    const crmFunnel = {
      method: "GET" as const,
      path: "/:id/crm-module/workspace/funnel",
      handler: (c: Context) =>
        new CrmWorkspace(this.service.crmWorkspace, "funnel").execute(c),
      middlewares: [crmSignedInSubject],
    };
    const crmTasks = {
      method: "GET" as const,
      path: "/:id/crm-module/workspace/tasks",
      handler: (c: Context) =>
        new CrmWorkspace(this.service.crmWorkspace, "tasks").execute(c),
      middlewares: [crmSignedInSubject],
    };
    const crmDetail = {
      method: "GET" as const,
      path: "/:id/crm-module/workspace/detail",
      handler: (c: Context) =>
        new CrmWorkspace(this.service.crmWorkspace, "detail").execute(c),
      middlewares: [crmSignedInSubject],
    };
    const crmCommand = {
      method: "POST" as const,
      path: "/:id/crm-module/workspace/command",
      handler: (c: Context) =>
        new CrmWorkspace(this.service.crmWorkspace, "command").execute(c),
      middlewares: [crmSignedInSubject],
    };
    const crmTaskRoutes = [
      { method: "GET", path: "intake", operation: "intake" },
      { method: "GET", path: "thread", operation: "thread" },
      { method: "POST", path: "thread", operation: "send" },
      { method: "GET", path: "attachment", operation: "attachment" },
      { method: "HEAD", path: "attachment", operation: "attachment" },
      { method: "GET", path: "artifact", operation: "artifact" },
      { method: "HEAD", path: "artifact", operation: "artifact" },
    ] as const;
    const orderWorkRoutes = [
      {
        method: "GET" as const,
        path: "/:id/ecommerce-module/orders/:orderId/work",
      },
      {
        method: "GET" as const,
        path: "/:id/ecommerce-module/orders/:orderId/work/artifacts/:artifactId",
      },
      {
        method: "HEAD" as const,
        path: "/:id/ecommerce-module/orders/:orderId/work/artifacts/:artifactId",
      },
      {
        method: "POST" as const,
        path: "/:id/ecommerce-module/orders/:orderId/work/artifacts/:artifactId/knowledge",
      },
      {
        method: "DELETE" as const,
        path: "/:id/ecommerce-module/orders/:orderId/work/artifacts/:artifactId/knowledge",
      },
      {
        method: "POST" as const,
        path: "/:id/ecommerce-module/orders/:orderId/work/fulfillment",
      },
    ].map(({ method, path }) => ({
      method,
      path,
      handler: (c: Context) => new OrderWork(this.service.orderWork).execute(c),
      middlewares: [crmSignedInSubject],
    }));
    const modelFavoritesPath =
      "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/openrouter/model-favorites";
    const authenticatedProfileOwner = new RequestProfileSubjectIdOwner().init({
      requireJwt: true,
      activeSubjectId: (token) =>
        this.service.isAuthorizedService.getSubjectId(token),
    });
    const typingPath =
      "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/typing";
    const threadReadPath =
      "/:id/social-module/chats/:socialModuleChatId/threads/:socialModuleThreadId/read";
    const routes: Parameters<typeof this.bindHttpRoutes>[0] = [
      ...orderWorkRoutes,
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
      ...(["GET", "POST"] as const).map((method) => ({
        method,
        path: "/:id/ecommerce-module/stores/:store/conversations",
        handler: (c: Context) => new CustomerWork(this.service).storefront(c),
        middlewares: [customerSession],
      })),
      ...(["GET", "POST"] as const).map((method) => ({
        method,
        path: "/:id/stores/:storeId/customer-work",
        handler: (c: Context) => new CustomerWork(this.service).execute(c),
        middlewares: [customerSession],
      })),
      crmStores,
      // The app registers middleware by path for every method. Bind each shared chain once.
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
        method: "PATCH",
        path: "/:id/billing-module/wallets/:walletId/currency-policy",
        middlewares: [signedInSubject, personal],
        handler: (c: Context) =>
          new UpdateWalletCurrencyPolicy(
            this.service.billingModuleWalletIdCurrencyPolicyUpdate,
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
        path: "/:id/billing-module/wallets/:walletId/store-funding/:fundingStoreId/quote",
        middlewares: [signedInSubject, personal],
        handler: (c: Context) =>
          new QuoteWalletFunding(
            this.service.billingModuleWalletIdStoreFundingIdQuote,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/billing-module/wallets/:walletId/store-funding/:fundingStoreId/confirm",
        middlewares: [signedInSubject, personal],
        handler: (c: Context) =>
          new ConfirmWalletFunding(
            this.service.billingModuleWalletIdStoreFundingIdConfirm,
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
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/history",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new StoreWalletHistory(
            this.service.ecommerceModuleStoreIdBillingModuleWalletIdHistory,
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
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/exchanges/quote",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new QuoteStoreWalletExchange(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletIdExchangeQuote,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/exchanges/confirm",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new ConfirmStoreWalletExchange(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletIdExchangeConfirm,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/store-funding/:fundingStoreId/quote",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new QuoteStoreWalletFunding(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletIdStoreFundingIdQuote,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/store-funding/:fundingStoreId/confirm",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new ConfirmStoreWalletFunding(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletIdStoreFundingIdConfirm,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/payouts/quote",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new QuoteStoreWalletPayout(
            this.service.ecommerceModuleStoreIdBillingModuleWalletIdPayoutQuote,
          ).execute(c),
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/billing-module/wallets/:walletId/payouts/confirm",
        middlewares: [signedInSubject, settlement],
        handler: (c: Context) =>
          new ConfirmStoreWalletPayout(
            this.service
              .ecommerceModuleStoreIdBillingModuleWalletIdPayoutConfirm,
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
      crmOptions,
      crmOverview,
      ...customerRoutes,
      crmOrders,
      crmOrder,
      crmEmployees,
      crmEmployee,
      crmFunnels,
      crmFunnel,
      crmTasks,
      crmDetail,
      crmCommand,
      ...crmTaskRoutes.map(({ method, path, operation }) => ({
        method,
        path: `/:id/crm-module/workspace/${path}`,
        handler: (c: Context) =>
          new CrmWorkspace(this.service.crmWorkspace, operation).execute(c),
        middlewares: [crmSignedInSubject],
      })),
      ...(["GET", "POST"] as const).map((method) => ({
        method,
        path: "/:id/provider-connections",
        handler: (c: Context) =>
          new ProviderConnections(this.service).execute(c),
        middlewares: [authenticatedAdmin],
      })),
      ...(["GET", "POST"] as const).map((method) => ({
        method,
        path: "/:id/stores/:storeId/provider-connections",
        handler: (c: Context) =>
          new ProviderConnections(this.service).execute(c),
        middlewares: [new RequestSubjectIdOwner().init({ requireJwt: true })],
      })),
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
        path: "/:id/ecommerce-module/catalogue-mutations",
        handler: (c) =>
          new EcommerceCatalog(this.service, "mutation").execute(c),
        middlewares: [new RequestSubjectIdOwner().init({ requireJwt: true })],
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/catalogue-context",
        handler: (c) =>
          new EcommerceCatalog(this.service, "context").execute(c),
        middlewares: [new RequestSubjectIdOwner().init({ requireJwt: true })],
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/offers",
        handler: (c) => new EcommerceCatalog(this.service, "offer").execute(c),
        middlewares: [new RequestSubjectIdOwner().init({ requireJwt: true })],
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/catalogue-attributes",
        handler: (c) =>
          new EcommerceCatalog(this.service, "attribute").execute(c),
        middlewares: [new RequestSubjectIdOwner().init({ requireJwt: true })],
      },
      ...(["GET", "PATCH"] as const).map((method) => ({
        method,
        path: "/:id/ecommerce-module/stores/:storeId/directories/:kind/:recordId",
        handler: (c: Context) =>
          new StoreCatalogDirectories(
            this.service.storeCatalogDirectories,
          ).execute(c),
        middlewares: [crmSignedInSubject],
      })),
      ...(["GET", "POST"] as const).map((method) => ({
        method,
        path: "/:id/ecommerce-module/stores/:storeId/directories/:kind",
        handler: (c: Context) =>
          new StoreCatalogDirectories(
            this.service.storeCatalogDirectories,
          ).execute(c),
        middlewares: [crmSignedInSubject],
      })),
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/products",
        handler: (c) =>
          new StoreProducts(this.service.storeProducts, "list").execute(c),
        middlewares: [crmSignedInSubject],
      },
      {
        method: "GET",
        path: "/:id/ecommerce-module/stores/:storeId/products/:productId",
        handler: (c) =>
          new StoreProducts(this.service.storeProducts, "detail").execute(c),
        middlewares: [crmSignedInSubject],
      },
      {
        method: "PATCH",
        path: "/:id/ecommerce-module/stores/:storeId/products/:productId",
        handler: (c) =>
          new StoreProducts(this.service.storeProducts, "update").execute(c),
        middlewares: [crmSignedInSubject],
      },
      {
        method: "POST",
        path: "/:id/ecommerce-module/stores/:storeId/products/:productId/images",
        handler: (c) =>
          new StoreProducts(this.service.storeProducts, "upload-image").execute(
            c,
          ),
        middlewares: [crmSignedInSubject],
      },
      {
        method: "GET",
        path: "/:id/blog-module/publications",
        handler: (c) =>
          new AuthorPublications(this.service.authorPublications).workspace(c),
        middlewares: [signedInSubject],
      },
      {
        method: "POST",
        path: publications,
        handler: (c) =>
          new AuthorPublications(this.service.authorPublications).create(c),
        middlewares: [signedInSubject, publicationBodyLimit],
      },
      {
        method: "PATCH",
        path: publications + "/:articleId",
        handler: (c) =>
          new AuthorPublications(this.service.authorPublications).update(c),
        middlewares: [signedInSubject, publicationBodyLimit],
      },
      {
        method: "DELETE",
        path: publications + "/:articleId",
        handler: (c) =>
          new AuthorPublications(this.service.authorPublications).delete(c),
        middlewares: [signedInSubject],
      },
      {
        method: "POST",
        path: publications + "/:articleId/widgets",
        handler: (c) =>
          new AuthorPublications(this.service.authorPublications).widget(c),
        middlewares: [signedInSubject],
      },
      {
        method: "POST",
        path: publications + "/:articleId/files",
        handler: (c) =>
          new AuthorPublications(this.service.authorPublications).file(c),
        middlewares: [signedInSubject, new RequestBodyFitsUploadLimit().init()],
      },
      {
        method: "GET",
        path: publicationProducts,
        handler: (c) =>
          new AuthorPublicationProducts(
            this.service.authorPublicationProducts,
          ).list(c),
        middlewares: [signedInSubject],
      },
      {
        method: "POST",
        path: publicationProducts,
        handler: (c) =>
          new AuthorPublicationProducts(
            this.service.authorPublicationProducts,
          ).create(c),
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
          new BlogArticlePrivateFiles(
            this.service.blogArticlePrivateFiles,
          ).execute(c),
        middlewares: [authenticatedAdmin],
      },
      {
        method: "POST",
        path: "/blog-module/articles/:articleId/private-files",
        handler: (c) =>
          new BlogArticlePrivateFiles(
            this.service.blogArticlePrivateFiles,
          ).execute(c),
        middlewares: [
          authenticatedAdmin,
          new RequestBodyFitsUploadLimit().init(),
        ],
      },
      {
        method: "POST",
        path: "/:id/blog-module/articles",
        handler: (c) => new BlogArticleCreate(this.service).execute(c),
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
        middlewares: [new RequestSubjectIdOwner().init()],
      },
      {
        method: "POST",
        path: "/:id/identities/:identityId/email-change/verify",
        handler: (c) =>
          new IdentityChangeEmail(this.service).execute(c, "verify"),
        middlewares: [new RequestSubjectIdOwner().init()],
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
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/avatar",
        handler: (c) => new SubjectProfileAvatarFind(this.service).execute(c),
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/profiles/:socialModuleProfileId",
        handler: (c, next) => new SubjectProfileUpdate().execute(c),
        middlewares: [new RequestProfileSubjectIdOwner().init()],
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
          new RequestProfileSubjectIdOwner().init(),
          new RequestSubjectOwnsSocialModuleChat(this.service).init(),
        ],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/skills/available",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillAvailable,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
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
          new RequestSubjectIdOwner().init(),
          new RequestSubjectCanManageChatAgentProfile(this.service).init({
            requireLinkedSkill: false,
          }),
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
          new RequestSubjectIdOwner().init(),
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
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
        middlewares: [
          new RequestSubjectOwnsIdentity(
            () => this.service.module.subjectsToIdentities,
          ).init(),
        ],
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
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats",
        handler: this.socialModuleProfileFindByIdChatFind,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId",
        handler: this.socialModuleProfileFindByIdChatFindById,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/cover",
        handler: this.socialModuleChatCoverContent,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "POST",
        path: "/:id/social-module/chats",
        handler: this.socialModuleChatCreate,
        middlewares: [new RequestSubjectIdOwner().init()],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/chats/:socialModuleChatId",
        handler: this.socialModuleChatFindByIdUpdate,
        middlewares: [new RequestSubjectIdOwner().init()],
      },
      {
        method: "GET",
        path: "/:id/social-module/chats/:socialModuleChatId/threads",
        handler: this.socialModuleChatFindByIdThreadFind,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectOwnsSocialModuleChat(this.service).init(),
        ],
      },
      {
        method: "POST",
        path: "/:id/social-module/chats/:socialModuleChatId/threads",
        handler: this.socialModuleChatFindByIdThreadCreate,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectOwnsSocialModuleChat(this.service).init(),
        ],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/chats/:socialModuleChatId/threads/:socialModuleThreadId",
        handler: this.socialModuleChatFindByIdThreadUpdate,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectOwnsSocialModuleChat(this.service).init(),
          new RequestSocialModuleThreadBelongsToChat(this.service).init(),
        ],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/presence",
        handler: (c: Context) => new ChatPresence(this.service).execute(c),
        middlewares: [authenticatedProfileOwner],
      },
      {
        method: "POST",
        path: typingPath,
        handler: (c: Context) => new ChatTyping(this.service).execute(c),
        middlewares: [
          authenticatedProfileOwner,
          new RequestSocialModuleThreadBelongsToChat(this.service).init(),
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
          new RequestSubjectOwnsSocialModuleChat(this.service).init(),
          new RequestSocialModuleThreadBelongsToChat(this.service).init(),
        ],
      },
      {
        method: "DELETE",
        path: "/:id/social-module/chats/:socialModuleChatId/threads/:socialModuleThreadId",
        handler: this.socialModuleChatFindByIdThreadDelete,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectOwnsSocialModuleChat(this.service).init(),
          new RequestSocialModuleThreadBelongsToChat(this.service).init(),
        ],
      },
      {
        method: "POST",
        path: "/:id/social-module/chats/:socialModuleChatId/profiles",
        handler: this.socialModuleChatFindByIdProfileCreate,
        middlewares: [new RequestSubjectIdOwner().init()],
      },
      {
        method: "GET",
        path: "/:id/social-module/chats/:socialModuleChatId/profiles/search",
        handler: this.socialModuleChatFindByIdProfileSearch,
        middlewares: [new RequestSubjectIdOwner().init()],
      },
      {
        method: "GET",
        path: "/:id/social-module/chats/:socialModuleChatId/agent-subjects/search",
        handler: this.socialModuleChatFindByIdAgentSubjectSearch,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectOwnsSocialModuleChat(this.service).init(),
        ],
      },
      {
        method: "DELETE",
        path: "/:id/social-module/chats/:socialModuleChatId/profiles/:socialModuleProfileId",
        handler: this.socialModuleChatFindByIdProfileDelete,
        middlewares: [new RequestSubjectIdOwner().init()],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/messages",
        handler: this.socialModuleProfileFindByIdChatFindByIdMessageFind,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/messages",
        handler: this.socialModuleProfileFindByIdChatFindByIdMessageCreate,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/messages",
        handler:
          this.socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageFind,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/messages",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/skills/:socialModuleSkillId/run",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdThreadFindByIdSkillFindByIdRun,
        middlewares: [
          new RequestProfileSubjectIdOwner().init(),
          new RequestSocialModuleThreadBelongsToChat(this.service).init(),
        ],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/messages/:socialModuleMessageId",
        handler: this.socialModuleProfileFindByIdChatFindByIdMessageUpdate,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "DELETE",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/messages/:socialModuleMessageId",
        handler: this.socialModuleProfileFindByIdChatFindByIdMessageDelete,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/actions",
        handler: this.socialModuleProfileFindByIdChatFindByIdActionFind,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/actions",
        handler: this.socialModuleProfileFindByIdChatFindByIdActionCreate,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/openrouter/models",
        handler:
          this.socialModuleProfileFindByIdChatFindByIdOpenrouterModelFind,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "GET",
        path: modelFavoritesPath,
        handler:
          this.socialModuleProfileFindByIdChatFindByIdOpenrouterModelFavorites,
        middlewares: [authenticatedProfileOwner],
      },
      {
        method: "PATCH",
        path: modelFavoritesPath,
        handler:
          this.socialModuleProfileFindByIdChatFindByIdOpenrouterModelFavorites,
        middlewares: [authenticatedProfileOwner],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId",
        handler:
          this.socialModuleProfileFindByIdChatFindByIdProfileFindByIdUpdate,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
        ],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/avatar",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdAvatarUpdate,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
        ],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/skills",
        handler:
          this.socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillFind,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
        ],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/skills",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillCreate,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
        ],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/skills/:socialModuleSkillId",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdSkillUpdate,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
        ],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/knowledge/sources",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFind,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
        ],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/knowledge/sources",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceCreate,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
        ],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdUpdate,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
        ],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId/reindex",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdReindex,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
        ],
      },
      {
        method: "DELETE",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId",
        handler:
          this
            .socialModuleProfileFindByIdChatFindByIdProfileFindByIdKnowledgeSourceFindByIdDelete,
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
        ],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId/files",
        handler: (c) => new KnowledgeSourceFiles(this.service).execute(c),
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
        ],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId/files",
        handler: (c) => new KnowledgeSourceFiles(this.service).execute(c),
        middlewares: [
          new RequestSubjectIdOwner().init(),
          new RequestSubjectCanManageChatAgentProfile(this.service).init(),
        ],
      },
      {
        method: "GET",
        path: "/:id/social-module/profiles/:socialModuleProfileId/mcp/servers",
        handler: this.socialModuleProfileFindByIdMcpServerFind,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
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
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources",
        handler: this.socialModuleProfileFindByIdKnowledgeSourceCreate,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "PATCH",
        path: "/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId",
        handler: this.socialModuleProfileFindByIdKnowledgeSourceFindByIdUpdate,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId/reindex",
        handler: this.socialModuleProfileFindByIdKnowledgeSourceFindByIdReindex,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "DELETE",
        path: "/:id/social-module/profiles/:socialModuleProfileId/knowledge/sources/:knowledgeModuleSourceId",
        handler: this.socialModuleProfileFindByIdKnowledgeSourceFindByIdDelete,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "POST",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats",
        handler: this.socialModuleProfileFindByIdChatCreate,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
      {
        method: "DELETE",
        path: "/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId",
        handler: this.socialModuleProfileFindByIdChatFindByIdDelete,
        middlewares: [new RequestProfileSubjectIdOwner().init()],
      },
    ];
    const customerChat = new RequestCustomerWorkChat(this.service.customerWork);
    const chatPath = "/:id/social-module/chats/:socialModuleChatId";
    const threadPath = chatPath + "/threads/:socialModuleThreadId";
    const chatSettingsOperations = new Map([
      [
        "GET /:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId",
        "detail",
      ],
      ["PATCH " + chatPath, "update-chat"],
      [
        "DELETE /:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId",
        "delete-chat",
      ],
      ["POST " + chatPath + "/threads", "create-thread"],
      ["GET " + chatPath + "/threads", "threads"],
      [
        "GET /:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/actions",
        "actions",
      ],
      ["PATCH " + threadPath, "update-thread"],
      ["DELETE " + threadPath, "delete-thread"],
      ["GET " + chatPath + "/profiles/search", "members"],
      ["GET " + chatPath + "/agent-subjects/search", "members"],
      ["POST " + chatPath + "/profiles", "members"],
      ["DELETE " + chatPath + "/profiles/:socialModuleProfileId", "members"],
    ]);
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
        if (!route.path.includes(":socialModuleChatId")) {
          return route;
        }
        const read = route.method === "GET" || route.method === "HEAD";
        const postMessage =
          route.method === "POST" && route.path.endsWith("/messages");
        const markThreadRead =
          route.method === "POST" && route.path === threadReadPath;
        const updateOwnFavorites =
          route.method === "PATCH" && route.path === modelFavoritesPath;
        return {
          ...route,
          middlewares: [
            ...(route.middlewares ?? []),
            customerChat.init(
              !read &&
                !postMessage &&
                !markThreadRead &&
                !updateOwnFavorites &&
                route.path !== typingPath,
              chatSettingsOperations.get(route.method + " " + route.path),
            ),
          ],
        };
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
