/**
 * BDD Suite for checkout revalidation.
 * Given two clients observing the same cart
 * When the buyer checks out a specific offer
 * Then both clients refresh the affected records.
 */
import { Hono, type Context } from "hono";
import { RBAC_PUBLIC_CONTEXT_KEY } from "@sps/shared-utils";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import type * as SharedFrontendClientApi from "@sps/shared-frontend-client-api";
import { Service } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/product/checkout";
import { route as productRoute } from "@sps/ecommerce/models/product/sdk/model";
import { route as offerRoute } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import {
  createConsistencyRuntime,
  consistencyContext,
} from "@sps/shared-backend-api";
import { Middleware as RevalidationMiddleware } from "@sps/revalidation";

interface ICacheKey {
  prefix: string;
  key: string;
}

let mockApp: Hono;
let mockSubscribers: Array<(state: unknown) => void> = [];
function mockBroadcast(event: unknown) {
  for (const callback of mockSubscribers)
    callback({ getActionsFromStoreByName: () => [{ result: event }] });
}
const mockValues = new Map<string, string>();
jest.mock("@sps/providers-kv", () => ({
  Provider: class {
    async get({ prefix, key }: ICacheKey) {
      return mockValues.get(prefix + key);
    }
    async set({ prefix, key, value }: ICacheKey & { value: string }) {
      mockValues.set(prefix + key, value);
    }
  },
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "test-secret",
}));
jest.mock("@sps/backend-utils", () => ({
  ...jest.requireActual("@sps/backend-utils"),
  logger: {
    warn: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
  websocketManager: {
    broadcastMessage: (event: unknown) => mockBroadcast(event),
  },
}));
jest.mock("@sps/shared-frontend-client-store", () => ({
  globalActionsStore: {
    subscribe: (callback: (state: unknown) => void) => {
      mockSubscribers.push(callback);
      return () => {
        mockSubscribers = mockSubscribers.filter((value) => value !== callback);
      };
    },
    getState: () => ({ addAction: jest.fn() }),
  },
}));
it("reconciles both legacy clients after exact-offer Product checkout through the API", async () => {
  mockValues.clear();
  const dependency = "public.fixture|collection|0";
  let generation = "0";
  type Store = NonNullable<
    Parameters<typeof createConsistencyRuntime>[0]["store"]
  >;
  const store: Pick<Store, "status" | "versions" | "covered" | "register"> = {
    status: async () => ({
      epoch: "test",
      cursor: "0",
      oldest: "0",
      lagMs: 0,
      degraded: false,
    }),
    versions: async () => ({ [dependency]: generation }),
    covered: async () => true,
    register: async () => ({
      protocol: 1,
      ref: "ref",
      epoch: "test",
      cursor: "0",
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    }),
  };
  const runtime = createConsistencyRuntime({
    store: store as Store,
    verifyAuthorization: async () => {},
  });
  const revalidation = new RevalidationMiddleware();
  revalidation.revalidateTags = jest.fn();
  mockApp = new Hono();
  mockApp.use(runtime.middleware());
  mockApp.use(revalidation.init());
  mockApp.use(async (c: Context, next) => {
    c.set(RBAC_PUBLIC_CONTEXT_KEY, true);
    await next();
  });
  mockApp.use(runtime.cache());
  const id = "303302a0-4eb7-4cef-af04-74d7e8e72442";
  const subjectId = "303302a0-4eb7-4cef-af04-74d7e8e72443";
  const productId = "303302a0-4eb7-4cef-af04-74d7e8e72444";
  const offerId = "303302a0-4eb7-4cef-af04-74d7e8e72445";
  const orders: { id: string }[] = [];
  mockApp.get("/api/ecommerce/orders", (c: Context) => {
    consistencyContext.getStore()!.dependencies.set(dependency, generation);
    return c.json({ data: [...orders] });
  });

  const route = "/api/ecommerce/orders";
  const rpc = `/api/rbac/subjects/${subjectId}/ecommerce-module/products/${productId}/checkout`;
  mockApp.post(rpc, async (c) => {
    const result = await service.execute({
      id: subjectId,
      productId,
      data: {
        provider: "dummy",
        storeId: "store",
        offerId,
        billingModule: { currency: { id: "currency" } },
      },
    });
    return c.json({ data: result });
  });

  const clients = [new QueryClient(), new QueryClient()];
  const cleanups: Array<() => void> = [];
  const refreshed: Promise<void>[] = [];
  for (const client of clients) {
    const options = {
      queryKey: [route],
      queryFn: async () => {
        const response = await mockApp.request(route);
        const result: { data: typeof orders } = await response.json();
        return result.data;
      },
      staleTime: Infinity,
      meta: { topics: ["ecommerce.orders"] },
    };
    await client.prefetchQuery(options);
    refreshed.push(
      new Promise<void>((resolve) => {
        const observer = new QueryObserver(client, options);
        cleanups.push(
          observer.subscribe(({ data }) => {
            if (data?.some((order) => order.id === id)) resolve();
          }),
        );
      }),
    );
    // Browsers have separate module runtimes, so each client owns its subscription registry.
    jest.isolateModules(() => {
      const { subscription } = jest.requireActual<
        typeof SharedFrontendClientApi
      >("@sps/shared-frontend-client-api");
      cleanups.push(subscription(route, client));
    });
  }
  const grantedPaths = new Set([
    `${productRoute}/${productId}`,
    `${offerRoute}/${offerId}`,
  ]);
  const service = new Service({
    findById: jest.fn(async () => ({ id: subjectId })),
    isAuthorizedService: {
      canReadRecords: jest.fn(
        async (callerId: string, paths: string[]) =>
          new Set(
            callerId === subjectId
              ? paths.filter((path) => grantedPaths.has(path))
              : [],
          ),
      ),
    },
    ecommerceModuleOrderCreate: jest.fn(async () => {
      orders.push({ id });
      generation = String(Number(generation) + 1);
      return { orderId: id, lineId: "line" };
    }),
    ecommerceOrderCheckout: jest.fn(async () => ({
      billingModule: { invoices: [] },
    })),
    module: {
      subjectsToIdentities: {
        find: jest.fn(async () => [{ identityId: "identity" }]),
      },
    },
    modules: {
      ecommerce: {
        product: {
          findById: jest.fn(async () => ({
            id: productId,
            slug: "fixture-product",
            type: "one_off",
            kind: "physical",
          })),
        },
        storesToProducts: {
          find: jest.fn().mockResolvedValue([]),
          offersForProduct: jest.fn(async () => [
            { id: offerId, productId, storeId: "store" },
          ]),
          quote: jest.fn(async () => ({
            amount: "100",
            offerId,
            productId,
            currencyIds: ["currency"],
            issues: [],
            charges: [],
            serviceOptions: [],
          })),
        },
        order: {
          paymentIntent: {
            isProviderAllowed: jest.fn(() => true),
            paymentProviderPrecision: jest.fn(() => 2),
          },
        },
      },
      billing: {
        currency: {
          findById: jest.fn(async () => ({
            id: "currency",
            slug: "usd",
            minorUnitDigits: 2,
          })),
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  try {
    for (const client of clients)
      expect(client.getQueryData([route])).toEqual([]);
    const cached = await mockApp.request(route);
    expect(cached.headers.get("X-SPS-Cache")).toBe("hit");
    expect(await cached.json()).toEqual({ data: [] });
    const response = await mockApp.request(rpc, { method: "POST" });
    expect(response.status).toBe(200);
    await Promise.all(refreshed);
    for (const client of clients)
      expect(client.getQueryData([route])).toEqual([{ id }]);
    expect(await (await mockApp.request(route)).json()).toEqual({
      data: [{ id }],
    });
  } finally {
    cleanups.forEach((cleanup) => cleanup());
    clients.forEach((client) => client.clear());
  }
});
