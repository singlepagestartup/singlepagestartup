import {
  QueryObserver,
  type QueryObserverOptions,
} from "@tanstack/react-query";
import { queryClient } from "@sps/shared-frontend-client-api";
import { walletCommand, walletRead } from "./wallet-accounts";

const request = jest.fn();

jest.mock("react", () => ({
  ...jest.requireActual("react"),
  useEffect: () => undefined,
}));
jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useQuery: (options: unknown) => options,
}));
jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: { walletCommand: (...args: unknown[]) => request(...args) },
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  saturateHeaders: (headers: unknown) => headers,
}));

afterEach(() => {
  queryClient.clear();
  request.mockReset();
});

it("refreshes the initiating subject's store wallet read on return after confirming a transfer", async () => {
  const data = { operation: "storeWallets", storeId: "store" } as const;
  const readOptions = (id: string) =>
    walletRead({ id, data }) as unknown as QueryObserverOptions;
  const options = readOptions("owner");
  const otherOptions = readOptions("other-owner");
  queryClient.setQueryData(options.queryKey, [{ id: "store-wallet" }]);
  queryClient.setQueryData(otherOptions.queryKey, [{ id: "store-wallet" }]);

  request.mockResolvedValueOnce({ receiptId: "transfer" });
  await walletCommand({
    id: "owner",
    data: {
      operation: "confirm",
      walletId: "owner-wallet",
      quoteId: "quote",
      operationKey: "confirm",
    },
  });
  expect(queryClient.getQueryState(options.queryKey)?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(otherOptions.queryKey)?.isInvalidated).toBe(
    false,
  );

  const updated = [{ id: "store-wallet", balances: [{ available: "12.5" }] }];
  request.mockResolvedValueOnce(updated);
  const observer = new QueryObserver(queryClient, options);
  const read = new Promise((resolve, reject) => {
    const unsubscribe = observer.subscribe((result) => {
      if (result.isFetching) {
        return;
      }
      unsubscribe();
      if (result.isError) {
        reject(result.error);
        return;
      }
      resolve(result.data);
    });
  });
  await expect(read).resolves.toEqual(updated);
  expect(request).toHaveBeenLastCalledWith(
    expect.objectContaining({ id: "owner", data }),
  );
});

it("reconciles the initiating subject's order readers after stopping renewal", async () => {
  const own = ["/api/rbac/subjects/owner/ecommerce-module/orders", "details"];
  const other = ["/api/rbac/subjects/other/ecommerce-module/orders", "details"];
  queryClient.setQueryData(own, [{ id: "order" }]);
  queryClient.setQueryData(other, [{ id: "order" }]);
  request.mockResolvedValueOnce({ orderId: "order" });
  await walletCommand({
    id: "owner",
    data: { operation: "cancelSubscriptionRenewal", orderId: "order" },
  });
  expect(queryClient.getQueryState(own)?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(other)?.isInvalidated).toBe(false);
});
