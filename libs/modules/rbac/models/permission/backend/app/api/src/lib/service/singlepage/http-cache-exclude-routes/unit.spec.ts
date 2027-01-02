/**
 * BDD Suite: Protected HTTP cache exclusions.
 * Given: a protected route and a public route.
 * When: the response cache matches the request path and method.
 * Then: sensitive reads bypass the cache without changing unrelated requests.
 */
import { RouteMatcher } from "@sps/shared-utils";
import { rbacHttpCacheExcludeRoutes } from "./index";

const matcher = new RouteMatcher(rbacHttpCacheExcludeRoutes);
const subject = "/api/rbac/subjects/3f2504e0-4f89-11d3-9a0c-0305e82c3301";
const commerce = `${subject}/ecommerce-module`;
const stores = `${commerce}/stores`;
const store = `${stores}/shop`;
const crm = `${store}/crm-module`;
const thread = `${crm}/tasks/task/social-module/chats/chat/threads/thread`;

it.each([
  subject,
  "/api/rbac/subjects/authentication/me",
  "/api/rbac/subjects/diagnostics/events",
  "/api/rbac/subjects/diagnostics/summary",
  "/api/rbac/subjects/diagnostics/events/ca95b5fa-69a5-43af-99d7-d0ad3bb0277f",
  "/api/rbac/subjects/blog-module/articles/3f2504e0-4f89-11d3-9a0c-0305e82c3301/private-files",
  `${subject}/social-module/profiles/profile-id/chats/chat-id/messages`,
  `${subject}/social-module/profiles/profile-id/chats/chat-id/threads/thread-id/messages`,
  `${subject}/social-module/profiles/profile-id/chats/chat-id/threads/thread-id/presence`,
  `${subject}/social-module/profiles/profile-id/chats/chat-id/openrouter/model-favorites`,
  `${subject}/blog-module/articles/article-id/content`,
  stores,
  store,
  `${store}/product-count`,
  `${store}/order-count`,
  `${crm}/task-count`,
  `${store}/orders`,
  `${store}/orders/order`,
  `${store}/customers`,
  `${store}/customers/customer`,
  `${store}/employees`,
  `${store}/employees/employee`,
  `${crm}/task-options`,
  `${crm}/task-offers`,
  `${crm}/funnels`,
  `${crm}/funnels/by-slug`,
  `${crm}/tasks`,
  `${crm}/tasks/task`,
  thread,
  `${thread}/messages/message/attachments/file`,
  `${thread}/artifacts/file`,
  "/api/billing/invoices",
  "/api/billing/payment-intents",
  "/api/ecommerce/orders",
  "/api/rbac/subjects-to-ecommerce-module-orders",
  "/api/rbac/subjects-to-file-storage-module-files",
  "/api/rbac/subjects-to-billing-module-transactions",
  "/api/rbac/executions",
  "/api/rbac/subjects-to-executions",
  "/api/rbac/executions-to-billing-module-transactions",
  "/api/rbac/executions-to-crm-module-tasks-to-stages",
  "/api/billing/transactions-to-transactions",
  "/api/billing/transactions",
  "/api/billing/transactions/receipts/3f2504e0-4f89-11d3-9a0c-0305e82c3301",
  "/api/billing/transactions-to-wallets",
  "/api/rbac/subjects-to-identities",
  "/api/rbac/subjects-to-identities/count",
  "/api/rbac/subjects-to-identities/3f2504e0-4f89-11d3-9a0c-0305e82c3301",
  "/api/billing/wallets",
  "/api/billing/wallets/populate/3f2504e0-4f89-11d3-9a0c-0305e82c3301",
  "/api/ecommerce/stores-to-billing-module-wallets",
  "/api/rbac/subjects-to-billing-module-wallets",
  "/api/ecommerce/orders-to-billing-module-payment-intents-to-billing-module-wallets",
  `${commerce}/catalogue-context`,
  `${commerce}/orders-to-products`,
  `${commerce}/orders`,
  `${commerce}/orders/quantity`,
  `${commerce}/orders/total`,
  `${commerce}/orders/order-id/quantity`,
  `${commerce}/orders/order-id/total`,
  `${commerce}/orders/order-id/work`,
  `${commerce}/orders/order-id/work/artifacts/artifact-id`,
  `${commerce}/stores/store-id/products`,
  `${commerce}/stores/store-id/products/product-id`,
  `${commerce}/stores/store-id/directories/categories/category-id`,
  `${subject}/provider-connections`,
  `${subject}/stores/store-id/provider-connections`,
])("bypasses the HTTP cache for GET %s", (path) => {
  expect(matcher.matches(path, "GET")).toBe(true);
});

it("bypasses the HTTP cache for task result file headers", () => {
  expect(matcher.matches(`${thread}/artifacts/file`, "HEAD")).toBe(true);
});

it.each([
  ["/api/rbac/subjects/diagnostics/events", "POST"],
  ["/api/rbac/subjects/diagnostics/purge", "GET"],
  ["/api/ecommerce/products", "GET"],
  [`${commerce}/other`, "GET"],
  [`${commerce}/orders/order-id/total/extra`, "GET"],
  [`${commerce}/orders`, "POST"],
  [`${commerce}/orders/order-id/work`, "POST"],
  [`${commerce}/stores/store-id/products/product-id`, "PATCH"],
  [`${subject}/host-cache/revalidate`, "POST"],
  ["/api/website-builder/widgets-to-features", "GET"],
  ["/api/blog/articles", "GET"],
  ["/api/website-builder/widgets", "GET"],
  ["/api/blog/articles-to-file-storage-module-files/count", "GET"],
])("leaves %s (%s) outside the RBAC cache exclusions", (path, method) => {
  expect(matcher.matches(path, method)).toBe(false);
});

it.each(["GET", "HEAD"])("never caches %s of a role or chat file", (method) => {
  const fileId = "9131b327-24f3-484b-8c77-a4380f7d8c02";
  for (const prefix of [subject, "/api/rbac/subjects/me"]) {
    expect(
      matcher.matches(
        `${prefix}/file-storage-module/files/${fileId}/content`,
        method,
      ),
    ).toBe(true);
  }
});

it.each(["GET", "HEAD"] as const)(
  "bypasses shared caches for %s publication reads",
  (method) => {
    const profile = "2f0d0a4b-25af-43d6-a6f2-5a425784895c";
    for (const path of [
      `${subject}/blog-module/articles/workspace`,
      `${subject}/social-module/profiles/${profile}/blog-module/article-access-products`,
    ]) {
      expect(matcher.matches(path, method)).toBe(true);
    }
  },
);
