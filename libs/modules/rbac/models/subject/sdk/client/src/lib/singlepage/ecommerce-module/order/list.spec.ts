const mockUseQuery = jest.fn((options) => options);
const mockOrderList = jest.fn().mockResolvedValue([]);
jest.mock("react", () => ({
  ...jest.requireActual("react"),
  useEffect: jest.fn(),
}));
jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useQuery: (options: unknown) => mockUseQuery(options),
}));
jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  route: "/api/rbac/subjects",
  clientHost: "http://localhost:4000",
}));
jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: {
    ecommerceModuleOrderList: (...args: unknown[]) => mockOrderList(...args),
  },
}));
jest.mock("@paralleldrive/cuid2", () => ({ createId: jest.fn() }));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  saturateHeaders: () => ({}),
}));
jest.mock("@sps/shared-frontend-client-api", () => ({
  consistencyQueryKey: jest.requireActual(
    "../../../../../../../../../../../shared/frontend/client/api/src/lib/consistency",
  ).consistencyQueryKey,
  queryClient: {},
  subscription: jest.fn(),
}));
import { action } from "./list";

describe("Subject order collection cache", () => {
  beforeEach(() => jest.clearAllMocks());
  it("keeps cart and paid history queries in different cache entries", () => {
    const { QueryClient } = jest.requireActual<
      typeof import("@tanstack/query-core")
    >("@tanstack/query-core");
    const queryClient = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity } },
    });
    const cartOrders = [{ id: "cart-order" }];
    const historyOrders = [{ id: "paid-order" }];
    action({ id: "subject" });
    action({
      id: "subject",
      params: {
        filters: { and: [{ column: "type", method: "eq", value: "history" }] },
      },
    });
    const [cart, history] = mockUseQuery.mock.calls.map(([options]) => options);
    queryClient.setQueryData(cart.queryKey, cartOrders);
    queryClient.setQueryData(history.queryKey, historyOrders);

    expect(queryClient.getQueryData(cart.queryKey)).toEqual(cartOrders);
    expect(queryClient.getQueryData(history.queryKey)).toEqual(historyOrders);
  });
  it("preserves order invalidation when the caller supplies other topics", async () => {
    const { QueryClient, QueryObserver } = jest.requireActual<
      typeof import("@tanstack/query-core")
    >("@tanstack/query-core");
    const { subscription } = jest.requireActual<
      Pick<typeof import("@sps/shared-frontend-client-api"), "subscription">
    >(
      "../../../../../../../../../../../shared/frontend/client/api/src/lib/factory",
    );
    const { globalActionsStore } = jest.requireActual<
      typeof import("@sps/shared-frontend-client-store")
    >("@sps/shared-frontend-client-store");
    const queryClient = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity, retry: false } },
    });
    action({
      id: "subject",
      reactQueryOptions: {
        meta: { topics: ["billing.payment-intents"], source: "purchases" },
      },
    });
    const [options] = mockUseQuery.mock.calls[0];
    const observer = new QueryObserver(queryClient, options);
    jest.useFakeTimers();
    const dispose = subscription(options.queryKey[0], queryClient);
    const unsubscribe = observer.subscribe(() => {});
    try {
      await observer.refetch();
      expect(observer.getCurrentResult().data).toEqual([]);
      expect(
        queryClient.getQueryCache().find({ queryKey: options.queryKey })?.meta
          ?.source,
      ).toBe("purchases");

      for (const [payload, topic, orders] of [
        ["/api/ecommerce/orders", "ecommerce.orders", [{ id: "new-order" }]],
        [
          "/api/billing/payment-intents",
          "billing.payment-intents",
          [{ id: "paid-order" }],
        ],
      ] as const) {
        mockOrderList.mockResolvedValue(orders);
        globalActionsStore.getState().addAction({
          type: "query",
          name: "revalidation",
          requestId: topic,
          timestamp: Date.now(),
          props: {},
          result: {
            payload,
            topics: [topic],
            createdAt: new Date(Date.now() + 1).toISOString(),
          },
        });
        await jest.advanceTimersByTimeAsync(200);
        expect(observer.getCurrentResult().data).toEqual(orders);
      }
    } finally {
      unsubscribe();
      dispose();
      queryClient.clear();
      globalActionsStore.setState({ stores: {} });
      mockOrderList.mockResolvedValue([]);
      jest.useRealTimers();
    }
  });
  it("refreshes customer lines and discussion membership without replacing caller topics", async () => {
    const { QueryClient, QueryObserver } = jest.requireActual<
      typeof import("@tanstack/query-core")
    >("@tanstack/query-core");
    const { subscription } = jest.requireActual<
      Pick<typeof import("@sps/shared-frontend-client-api"), "subscription">
    >(
      "../../../../../../../../../../../shared/frontend/client/api/src/lib/factory",
    );
    const { globalActionsStore } = jest.requireActual<
      typeof import("@sps/shared-frontend-client-store")
    >("@sps/shared-frontend-client-store");
    const queryClient = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity, retry: false } },
    });
    action({
      id: "subject",
      params: {
        includeCustomerDetails: true,
        filters: { and: [{ column: "id", method: "eq", value: "order" }] },
      },
      reactQueryOptions: { meta: { topics: ["custom.order"] } },
    });
    const [options] = mockUseQuery.mock.calls[0];
    const observer = new QueryObserver(queryClient, options);
    jest.useFakeTimers();
    const dispose = subscription(options.queryKey[0], queryClient);
    const unsubscribe = observer.subscribe(() => {});
    try {
      await observer.refetch();
      expect(observer.getCurrentResult().data).toEqual([]);

      for (const topic of [
        "unrelated.topic",
        "ecommerce.orders",
        "ecommerce.orders-to-products",
        "ecommerce.products",
        "ecommerce.products-to-file-storage-module-files",
        "file-storage.files",
        "billing.invoices",
        "ecommerce.orders-to-billing-module-payment-intents",
        "rbac.subjects-to-ecommerce-module-orders",
        "crm.tasks",
        "social.threads-to-crm-module-tasks",
        "social.chats-to-ecommerce-module-orders",
        "ecommerce.stores-to-orders",
        "rbac.subjects-to-ecommerce-module-stores",
        "social.chats-to-threads",
        "social.profiles-to-chats",
        "rbac.subjects-to-social-module-profiles",
        "custom.order",
      ]) {
        const createdAt = new Date(Date.now() + 1).toISOString();
        const orders = [{ id: "order", updatedAt: createdAt }];
        mockOrderList.mockResolvedValue(orders);
        globalActionsStore.getState().addAction({
          type: "query",
          name: "revalidation",
          requestId: topic,
          timestamp: Date.now(),
          props: {},
          result: { payload: "/api", topics: [topic], createdAt },
        });
        await jest.advanceTimersByTimeAsync(200);
        expect(observer.getCurrentResult().data).toEqual(
          topic === "unrelated.topic" ? [] : orders,
        );
      }
    } finally {
      unsubscribe();
      dispose();
      queryClient.clear();
      globalActionsStore.setState({ stores: {} });
      mockOrderList.mockResolvedValue([]);
      jest.useRealTimers();
    }
  });
  it("refreshes purchase payment eligibility when Billing changes", async () => {
    const { QueryClient, QueryObserver } = jest.requireActual<
      typeof import("@tanstack/query-core")
    >("@tanstack/query-core");
    const { subscription } = jest.requireActual<
      Pick<typeof import("@sps/shared-frontend-client-api"), "subscription">
    >(
      "../../../../../../../../../../../shared/frontend/client/api/src/lib/factory",
    );
    const { globalActionsStore } = jest.requireActual<
      typeof import("@sps/shared-frontend-client-store")
    >("@sps/shared-frontend-client-store");
    const queryClient = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity, retry: false } },
    });
    action({
      id: "subject",
      params: { includePurchaseDetails: true },
      reactQueryOptions: {
        meta: { topics: ["custom.purchase"], source: "purchases" },
      },
    });
    const [options] = mockUseQuery.mock.calls[0];
    const observer = new QueryObserver(queryClient, options);
    jest.useFakeTimers();
    const dispose = subscription(options.queryKey[0], queryClient);
    const unsubscribe = observer.subscribe(() => {});
    try {
      await observer.refetch();
      expect(observer.getCurrentResult().data).toEqual([]);
      expect(
        queryClient.getQueryCache().find({ queryKey: options.queryKey })?.meta
          ?.source,
      ).toBe("purchases");

      for (const topic of [
        "ecommerce.orders",
        "rbac.subjects-to-ecommerce-module-orders",
        "ecommerce.orders-to-billing-module-payment-intents",
        "billing.payment-intents",
        "billing.payment-intents-to-invoices",
        "billing.invoices",
        "ecommerce.orders-to-file-storage-module-files",
        "file-storage.files",
        "custom.purchase",
      ]) {
        const createdAt = new Date(Date.now() + 1).toISOString();
        const orders = [{ id: "order", updatedAt: createdAt }];
        mockOrderList.mockResolvedValue(orders);
        globalActionsStore.getState().addAction({
          type: "query",
          name: "revalidation",
          requestId: topic,
          timestamp: Date.now(),
          props: {},
          result: { payload: "/api", topics: [topic], createdAt },
        });
        await jest.advanceTimersByTimeAsync(200);
        expect(observer.getCurrentResult().data).toEqual(orders);
      }
    } finally {
      unsubscribe();
      dispose();
      queryClient.clear();
      globalActionsStore.setState({ stores: {} });
      mockOrderList.mockResolvedValue([]);
      jest.useRealTimers();
    }
  });
});
