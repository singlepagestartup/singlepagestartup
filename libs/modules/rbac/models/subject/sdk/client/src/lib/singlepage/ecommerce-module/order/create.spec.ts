/**
 * BDD Suite: add-to-cart failure feedback.
 *
 * Given: the add-to-cart mutation calls the subject order create route.
 * When: the route rejects the request, for example because the product has no price in an available currency.
 * Then: the rejection is shown to the visitor as an error toast and still propagates to react-query.
 */

const toastErrorMock = jest.fn();
const ecommerceModuleOrderCreateMock = jest.fn();
const ecommerceModuleOrderUpdateMock = jest.fn();
const ecommerceModuleOrderDeleteMock = jest.fn();
const ecommerceModuleOrderSelectionMock = jest.fn();
let capturedMutationOptions: any;

jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useMutation: (options: unknown) => {
    capturedMutationOptions = options;

    return options;
  },
}));

jest.mock("sonner", () => ({
  toast: {
    error: (...args: unknown[]) => toastErrorMock(...args),
    success: jest.fn(),
  },
}));

jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  route: "/api/rbac/subjects",
  clientHost: "http://localhost:3000",
}));

jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: {
    ecommerceModuleOrderCreate: (...args: unknown[]) =>
      ecommerceModuleOrderCreateMock(...args),
    ecommerceModuleOrderUpdate: (...args: unknown[]) =>
      ecommerceModuleOrderUpdateMock(...args),
    ecommerceModuleOrderDelete: (...args: unknown[]) =>
      ecommerceModuleOrderDeleteMock(...args),
    ecommerceModuleOrderSelection: (...args: unknown[]) =>
      ecommerceModuleOrderSelectionMock(...args),
  },
}));

jest.mock("@sps/shared-frontend-client-store", () => ({
  globalActionsStore: {
    getState: () => ({ addAction: jest.fn() }),
  },
}));

jest.mock("@sps/shared-frontend-client-utils", () => ({
  saturateHeaders: (headers: unknown) => headers,
}));

jest.mock("@paralleldrive/cuid2", () => ({
  createId: () => "request-id",
}));

jest.mock("@sps/shared-frontend-client-api", () => ({
  invalidateRouteQueries: jest.requireActual(
    "../../../../../../../../../../../shared/frontend/client/api/src/lib/cache",
  ).invalidateRouteQueries,
  queryClient: new (jest.requireActual("@tanstack/react-query").QueryClient)(),
}));
import { queryClient } from "@sps/shared-frontend-client-api";
import { action } from "./create";
import { action as update } from "./id/update";
import { action as remove } from "./id/delete";
import { action as selection } from "./selection";

const NO_PRICE_ERROR =
  "Validation error. Product has no price in an available currency";

const subjectResources = "/api/rbac/subjects/subject-1/ecommerce-module";
const cartKeys = [
  [subjectResources + "/orders", "includeCartDetails=true"],
  [subjectResources + "/orders/quantity", ""],
];
const otherKeys = [
  ["/api/rbac/subjects/subject-2/ecommerce-module/orders", ""],
  ["/api/rbac/subjects/subject-2/ecommerce-module/orders/quantity", ""],
  [subjectResources + "/stores", ""],
  [subjectResources + "/products", ""],
];

function expectCartInvalidation(invalidated: boolean) {
  for (const key of cartKeys) {
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(invalidated);
  }
  for (const key of otherKeys) {
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false);
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  capturedMutationOptions = undefined;
  for (const key of [...cartKeys, ...otherKeys]) {
    queryClient.setQueryData(key, []);
  }
});

afterEach(() => {
  jest.restoreAllMocks();
  queryClient.clear();
});

describe("Given: a visitor adds a product the API refuses to put in the cart", () => {
  /**
   * BDD Scenario: the refusal reaches the visitor.
   *
   * Given: the create route answers with a validation error.
   * When: the add-to-cart mutation runs.
   * Then: the error message is toasted and rethrown for react-query to record.
   */
  it("When: the create route rejects Then: the message is toasted and rethrown", async () => {
    ecommerceModuleOrderCreateMock.mockRejectedValue(new Error(NO_PRICE_ERROR));

    action({});

    await expect(
      capturedMutationOptions.mutationFn({
        id: "subject-1",
        data: { productId: "product-unpriced", quantity: 1 },
      }),
    ).rejects.toThrow(NO_PRICE_ERROR);

    expect(toastErrorMock).toHaveBeenCalledWith(NO_PRICE_ERROR);
    expectCartInvalidation(false);
  });

  it("refreshes only the acting Subject's cart when another tab already added the same offer", async () => {
    const duplicate = new Error(
      "Conflict error. Product is already in the cart",
    );
    ecommerceModuleOrderCreateMock.mockRejectedValue(duplicate);
    action({});
    await expect(
      capturedMutationOptions.mutationFn({
        id: "subject-1",
        data: { productId: "product", offerId: "offer", quantity: 1 },
      }),
    ).rejects.toBe(duplicate);
    expect(ecommerceModuleOrderCreateMock).toHaveBeenCalledTimes(1);
    expectCartInvalidation(true);
  });

  it("preserves the duplicate conflict when its cart refresh fails", async () => {
    const duplicate = new Error(
      "Conflict error. Product is already in the cart",
    );
    ecommerceModuleOrderCreateMock.mockRejectedValue(duplicate);
    const refresh = jest
      .spyOn(queryClient, "invalidateQueries")
      .mockRejectedValue(new Error("Refresh failed"));
    action({});
    await expect(
      capturedMutationOptions.mutationFn({
        id: "subject-1",
        data: { productId: "product", quantity: 1 },
      }),
    ).rejects.toBe(duplicate);
    expect(refresh).toHaveBeenCalledWith(
      { queryKey: cartKeys[0], exact: true, refetchType: "active" },
      { cancelRefetch: false },
    );
  });

  it("does not refresh an ordinary stale-price conflict", async () => {
    ecommerceModuleOrderCreateMock.mockRejectedValue(
      new Error("Conflict error. Offer terms changed. Review the new price"),
    );
    action({});
    await expect(
      capturedMutationOptions.mutationFn({
        id: "subject-1",
        data: { productId: "product", quantity: 1 },
      }),
    ).rejects.toThrow("Offer terms changed");
    expectCartInvalidation(false);
  });

  /**
   * BDD Scenario: a successful add-to-cart stays quiet.
   *
   * Given: the create route answers with the updated subject.
   * When: the add-to-cart mutation runs.
   * Then: no error toast is raised.
   */
  it("When: the create route succeeds Then: no error toast is raised", async () => {
    ecommerceModuleOrderCreateMock.mockResolvedValue({ id: "subject-1" });

    action({});

    await expect(
      capturedMutationOptions.mutationFn({
        id: "subject-1",
        data: { productId: "product-priced", quantity: 1 },
      }),
    ).resolves.toEqual({ id: "subject-1" });

    expect(toastErrorMock).not.toHaveBeenCalled();
    expectCartInvalidation(true);
  });
});

describe("cart aggregate cache reconciliation", () => {
  it.each([
    ["create", action, ecommerceModuleOrderCreateMock],
    ["remove", remove, ecommerceModuleOrderDeleteMock],
    ["change quantity", update, ecommerceModuleOrderUpdateMock],
    ["apply offer quantity", selection, ecommerceModuleOrderSelectionMock],
  ] as const)(
    "%s reconciles both list and quantity before the consumer callback",
    async (_name, useAction, request) => {
      const result = { id: "subject-1", applied: true, orderIds: ["order"] };
      request.mockResolvedValue(result);
      const consumer = jest.fn(() => expectCartInvalidation(true));
      useAction({ reactQueryOptions: { onSuccess: consumer } });
      const value = await capturedMutationOptions.mutationFn({
        id: "subject-1",
        orderId: "order",
        data: { quantity: 2, action: "apply" },
      });
      await capturedMutationOptions.onSuccess(value, {}, undefined, {});
      expect(consumer).toHaveBeenCalledTimes(1);
    },
  );
  it("keeps preview read-only without invalidating cart readers", async () => {
    ecommerceModuleOrderSelectionMock.mockResolvedValue({
      applied: false,
      orderIds: [],
    });
    selection();
    await capturedMutationOptions.mutationFn({
      id: "subject-1",
      orderId: "order",
      data: { action: "preview" },
    });
    expectCartInvalidation(false);
  });
});
