import type { ITopicRule } from "./index";

/**
 * Framework-default realtime TOPIC rules (singlepage layer).
 *
 * Maps specific routes — parent scopes and RPC/action endpoints the canonical
 * `deriveTopicsFromPath` cannot describe — to the explicit topics their readers
 * subscribe to. Shipped with the framework. Projects OVERRIDE or extend these
 * in `./startup.ts` (evaluated BEFORE this layer, so a startup rule with
 * `stop: true` for the same route wins).
 *
 * These rules map revalidation WebSocket broadcasts to their browser reader
 * subscriptions through the shared resolver in `./index`.
 */
export const topicRules: ITopicRule[] = [
  {
    routeTemplate: "/api/billing/wallets/populate/[billing.wallets.id]",
    topics: [
      "billing.wallets",
      "billing.wallets.[billing.wallets.id]",
      "billing.currencies",
      "billing.wallets-to-currencies",
      "billing.transactions",
      "billing.transactions-to-wallets",
      "billing.transactions-to-currencies",
      "billing.transactions-to-transactions",
    ],
    stop: true,
  },
  {
    routeTemplate: "/api/billing/wallets/statement/[billing.wallets.id]",
    topics: [
      "billing.wallets.[billing.wallets.id]",
      "billing.currencies",
      "billing.wallets-to-currencies",
      "billing.transactions",
      "billing.transactions-to-wallets",
      "billing.transactions-to-currencies",
      "billing.transactions-to-transactions",
    ],
    stop: true,
  },
  {
    routeTemplate:
      "/api/billing/transactions/populate/[billing.transactions.id]",
    topics: [
      "billing.transactions",
      "billing.transactions.[billing.transactions.id]",
      "billing.wallets",
      "billing.currencies",
      "billing.transactions-to-wallets",
      "billing.transactions-to-currencies",
      "billing.transactions-to-transactions",
    ],
    stop: true,
  },
  {
    routeTemplate: "/api/billing/transactions/populate",
    topics: [
      "billing.transactions",
      "billing.wallets",
      "billing.currencies",
      "billing.transactions-to-wallets",
      "billing.transactions-to-currencies",
      "billing.transactions-to-transactions",
    ],
    stop: true,
  },
  {
    routeTemplate:
      "/api/billing/transactions/receipts/[billing.transactions.id]",
    topics: [
      "billing.transactions",
      "billing.transactions.[billing.transactions.id]",
      "billing.transactions-to-wallets",
      "billing.transactions-to-currencies",
      "billing.transactions-to-transactions",
    ],
    stop: true,
  },
  {
    routeTemplate: "/api/rbac/identities/[rbac.identities.id]/change-password",
    topics: ["rbac.identities", "rbac.identities.[rbac.identities.id]"],
    stop: true,
  },
  {
    routeTemplate:
      "/api/rbac/subjects-to-billing-module-transactions/participants",
    topics: [
      "rbac.subjects-to-billing-module-transactions",
      "rbac.subjects-to-billing-module-wallets",
      "billing.transactions",
      "billing.transactions-to-wallets",
      "billing.transactions-to-transactions",
      "rbac.executions",
      "rbac.executions-to-billing-module-transactions",
      "rbac.executions-to-crm-module-tasks-to-stages",
      "rbac.executions-to-social-module-messages",
      "crm.tasks-to-stages",
      "crm.stages",
      "crm.funnels-to-tasks",
      "ecommerce.orders",
      "ecommerce.orders-to-billing-module-transactions",
      "ecommerce.stores-to-crm-module-funnels",
    ],
    stop: true,
  },
  ...["find-by-url", "url-segment-value", "urls"].map(
    (operation): ITopicRule => ({
      routeTemplate: `/api/host/pages/${operation}`,
      topics: ["host.pages"],
      stop: true,
    }),
  ),
  {
    // Order totals are an aggregate over quantities, product price attributes
    // and currencies. Browser subscribers observe those collections rather
    // than the literal RPC name `total`.
    routeTemplate: "/api/ecommerce/orders/[ecommerce.orders.id]/total",
    topics: [
      "ecommerce.orders",
      "ecommerce.orders-to-products",
      "ecommerce.products",
      "ecommerce.products-to-attributes",
      "ecommerce.attribute-keys",
      "ecommerce.attribute-keys-to-attributes",
      "ecommerce.attributes",
      "ecommerce.attributes-to-billing-module-currencies",
      "billing.currencies",
    ],
    stop: true,
  },
  {
    routeTemplate: "/api/knowledge/sources-to-file-storage-module-files",
    topics: [
      "knowledge.sources-to-file-storage-module-files",
      "knowledge.sources",
      "knowledge.chunks",
      "knowledge.sources-to-chunks",
    ],
    stop: true,
  },
  {
    routeTemplate: "/api/knowledge/sources",
    topics: [
      "knowledge.sources",
      "knowledge.sources-to-file-storage-module-files",
      "knowledge.chunks",
      "knowledge.sources-to-chunks",
    ],
    stop: true,
  },
  {
    routeTemplate: "/api/file-storage/files",
    topics: [
      "file-storage.files",
      "knowledge.sources-to-file-storage-module-files",
      "knowledge.sources",
      "knowledge.chunks",
      "knowledge.sources-to-chunks",
    ],
    stop: true,
  },

  {
    routeTemplate:
      "/api/rbac/subjects/[rbac.subjects.id]/social-module/profiles/[social.profiles.id]/chats/[social.chats.id]/threads/[social.threads.id]/typing",
    topics: ["social.threads.[social.threads.id].actions"],
    stop: true,
  },
  {
    routeTemplate:
      "/api/rbac/subjects/[rbac.subjects.id]/social-module/chats/[social.chats.id]/threads/[social.threads.id]/read",
    topics: ["rbac.subjects.[rbac.subjects.id].social-read"],
    stop: true,
  },
  {
    // Thread-scoped message mutations (the chat send path). Without this rule
    // the generic fallback broadcasts broad topics (social.chats.[id],
    // social.profiles.[id]) that invalidate the chat findById query and
    // rerender the whole chat page on every send (issue #195). These topics
    // exactly match the thread timeline query meta, so only the timeline
    // boundary reconciles.
    routeTemplate:
      "/api/rbac/subjects/[rbac.subjects.id]/social-module/profiles/[social.profiles.id]/chats/[social.chats.id]/threads/[social.threads.id]/messages",
    topics: [
      "social.chats.[social.chats.id].threads.[social.threads.id].messages",
      "social.threads.[social.threads.id].messages",
      "social.messages",
    ],
    stop: true,
  },
  {
    // Profile Knowledge is a composite RBAC read over both the Social-owned
    // profile-Source relation and Knowledge Sources. Canonical derivation
    // sees only the trailing `sources` segment and therefore cannot identify
    // either collection that actually changes.
    routeTemplate:
      "/api/rbac/subjects/[rbac.subjects.id]/social-module/profiles/[social.profiles.id]/chats/[social.chats.id]/profiles/[social.target-profiles.id]/knowledge/sources",
    topics: [
      "social.profiles-to-knowledge-module-sources",
      "knowledge.sources",
      "knowledge.chunks",
      "knowledge.sources-to-chunks",
      "knowledge.sources-to-file-storage-module-files",
    ],
    stop: true,
  },
  {
    routeTemplate:
      "/api/rbac/subjects/[rbac.subjects.id]/social-module/profiles/[social.profiles.id]/knowledge/sources/personal",
    topics: [
      "social.profiles-to-knowledge-module-sources",
      "knowledge.sources",
    ],
    stop: true,
  },
  {
    routeTemplate:
      "/api/rbac/subjects/[rbac.subjects.id]/social-module/profiles/[social.profiles.id]/knowledge/sources/personal/[knowledge.sources.id]",
    topics: [
      "social.profiles-to-knowledge-module-sources",
      "knowledge.sources",
    ],
    stop: true,
  },
  {
    // Profile-scoped variant of the same composite Knowledge Source read.
    routeTemplate:
      "/api/rbac/subjects/[rbac.subjects.id]/social-module/profiles/[social.profiles.id]/knowledge/sources",
    topics: [
      "social.profiles-to-knowledge-module-sources",
      "knowledge.sources",
      "knowledge.chunks",
      "knowledge.sources-to-chunks",
      "knowledge.sources-to-file-storage-module-files",
    ],
    stop: true,
  },
  {
    routeTemplate:
      "/api/rbac/subjects/[rbac.subjects.id]/social-module/profiles/[social.profiles.id]/chats/[social.chats.id]/messages",
    topics: [
      "social",
      "social.chats.[social.chats.id].messages",
      "social.messages",
    ],
    stop: true,
  },
  {
    routeTemplate:
      "/api/rbac/subjects/[rbac.subjects.id]/social-module/profiles/[social.profiles.id]/chats/[social.chats.id]/actions",
    topics: [
      "social",
      "social.chats.[social.chats.id].actions",
      "social.actions",
    ],
    stop: true,
  },
  {
    // Ecommerce checkout RPC endpoint (issue #195 F3): a POST whose trailing
    // `checkout` verb the canonical deriver would emit as `ecommerce.checkout`
    // — a topic no order reader subscribes to. Checkout mutates the subject's
    // order(s), so emit the orders collection topic (reaches the subject order
    // list / cart, which derives `ecommerce.orders`) plus a subject-scoped
    // chain for projects that subscribe per subject.
    routeTemplate:
      "/api/rbac/subjects/[rbac.subjects.id]/ecommerce-module/orders/checkout",
    topics: [
      "ecommerce.orders",
      "ecommerce.subjects.[rbac.subjects.id].orders",
    ],
    stop: true,
  },
  {
    routeTemplate:
      "/api/rbac/subjects/[rbac.subjects.id]/ecommerce-module/products/[ecommerce.products.id]/checkout",
    topics: [
      "ecommerce.orders",
      "ecommerce.orders-to-products",
      "ecommerce.subjects.[rbac.subjects.id].orders",
    ],
    stop: true,
  },
  {
    routeTemplate:
      "/api/rbac/subjects/[rbac.subjects.id]/ecommerce-module/orders/[ecommerce.orders.id]/selection",
    topics: [
      "ecommerce.orders",
      "ecommerce.orders-to-products",
      "ecommerce.stores-to-orders",
      "ecommerce.orders-to-billing-module-currencies",
      "ecommerce.subjects.[rbac.subjects.id].orders",
    ],
    stop: true,
  },
];
