/**
 * BDD Suite: factory mutation cache handling.
 *
 * Given: a factory-backed SDK uses React Query mutations.
 * When: create, update, or delete succeeds.
 * Then: internal cache handling runs before the user's onSuccess callback and
 *       the full React Query v5 callback arguments are forwarded.
 */

import { QueryClient, useMutation } from "@tanstack/react-query";
import { factory } from "./index";
import {
  useRecordCreation,
  usePublicReadPermission,
} from "../provider/record-creation";
import { mutation as createMutation } from "./mutations/create";

jest.mock("../provider/record-creation", () => ({
  useRecordCreation: jest.fn(() => null),
  usePublicReadPermission: jest.fn(() => null),
}));
jest.mock("./mutations/create", () => ({ mutation: jest.fn() }));

jest.mock("react", () => {
  const actual = jest.requireActual("react");

  return {
    ...actual,
    useEffect: jest.fn(),
  };
});

jest.mock("@tanstack/react-query", () => {
  const actual = jest.requireActual("@tanstack/react-query");

  return {
    ...actual,
    useMutation: jest.fn((options) => options),
  };
});

jest.mock("@sps/shared-frontend-client-store", () => {
  return {
    globalActionsStore: {
      getState: jest.fn(() => ({
        addAction: jest.fn(),
        getActionsFromStoreByName: jest.fn(() => []),
      })),
      subscribe: jest.fn(() => jest.fn()),
    },
  };
});

type Item = { id: string; name: string };

const ROUTE = "/api/test/items";

function makeClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function makeApi(queryClient: QueryClient) {
  return factory<Item>({
    host: "http://api.test",
    queryClient,
    route: ROUTE,
  });
}

describe("factory mutation onSuccess merge", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("uses a separate DELETE path only when the hook or mutation opts into cascade", async () => {
    const id = "32f2a40f-10c8-4992-b29a-f37743c717ed";
    const client = makeClient();
    const api = makeApi(client);
    const request = jest
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => Response.json({ data: { id } }));
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { cookie: "" },
    });
    try {
      const byId = api.delete({ id, cascade: true }) as any;
      const ordinary = api.delete() as any;
      await ordinary.mutationFn({ id });
      await ordinary.mutationFn({ id, cascade: true });
      await byId.mutationFn({});
      await byId.mutationFn({ cascade: false });
      const active = ROUTE + "/" + id;
      const cascade = ROUTE + "/cascade/" + id;
      expect(
        request.mock.calls.map(([url, init]) => {
          const target = new URL(String(url));
          return [init?.method, target.pathname, target.search];
        }),
      ).toEqual([
        ["DELETE", active, ""],
        ["DELETE", cascade, ""],
        ["DELETE", cascade, ""],
        ["DELETE", active, ""],
      ]);
    } finally {
      request.mockRestore();
      Reflect.deleteProperty(globalThis, "document");
      client.clear();
    }
  });

  it.each([true, false])(
    "requests a public GET permission only for the selected collection (checked=%s)",
    async (publicRead) => {
      const send = jest.fn().mockResolvedValue({ id: "saved" });
      const grantPublicRead = jest.fn();
      jest.mocked(usePublicReadPermission).mockReturnValue(grantPublicRead);
      jest.mocked(createMutation).mockReturnValue(send);
      const client = makeClient();
      const api = makeApi(client);
      const data = { name: "Test" };
      const params = { locale: "ru" };
      const choice = { route: ROUTE, publicRead, setPublicRead: jest.fn() };
      jest.mocked(useRecordCreation).mockReturnValueOnce(choice);
      await (api.create({ params }) as any).mutationFn({ data });
      expect(send).toHaveBeenLastCalledWith({ data });
      if (publicRead)
        expect(grantPublicRead).toHaveBeenCalledWith({
          route: ROUTE,
          id: "saved",
        });
      jest
        .mocked(useRecordCreation)
        .mockReturnValueOnce({ ...choice, route: "/api/other" });
      await (api.create() as any).mutationFn({ data });
      expect(send).toHaveBeenLastCalledWith({ data });
      await (api.create() as any).mutationFn({ data });
      expect(send).toHaveBeenLastCalledWith({ data });
      expect(grantPublicRead).toHaveBeenCalledTimes(publicRead ? 1 : 0);
    },
  );

  /**
   * BDD Scenario: Create patches list cache before user onSuccess.
   *
   * Given: a factory list query is cached and a user onSuccess callback exists.
   * When:  the create mutation succeeds.
   * Then:  the item is appended before the user callback receives all args.
   */
  it("runs create cache handling before forwarding user onSuccess args", async () => {
    const queryClient = makeClient();
    const listKey = [ROUTE, undefined];
    queryClient.setQueryData<Item[]>(listKey, [{ id: "1", name: "Alice" }]);
    const userOnSuccess = jest.fn(() => {
      expect(queryClient.getQueryData<Item[]>(listKey)).toEqual([
        { id: "1", name: "Alice" },
        { id: "2", name: "Bob" },
      ]);
    });

    const mutation = makeApi(queryClient).create({
      reactQueryOptions: {
        onSuccess: userOnSuccess,
      },
    }) as any;

    const data = { id: "2", name: "Bob" };
    const variables = { data: { name: "Bob" } };
    const onMutateResult = { optimistic: true };
    const context = { client: queryClient };

    await mutation.onSuccess(data, variables, onMutateResult, context);

    expect(userOnSuccess).toHaveBeenCalledWith(
      data,
      variables,
      onMutateResult,
      context,
    );
    expect(useMutation).toHaveBeenCalledTimes(1);
  });

  /**
   * BDD Scenario: Update patches list and detail cache before user onSuccess.
   *
   * Given: list and findById query data are cached for the same item.
   * When:  the update mutation succeeds.
   * Then:  both caches are patched before the user callback receives all args.
   */
  it("runs update cache handling before forwarding user onSuccess args", async () => {
    const queryClient = makeClient();
    const listKey = [ROUTE, undefined];
    const detailKey = [`${ROUTE}/1`, undefined];
    queryClient.setQueryData<Item[]>(listKey, [{ id: "1", name: "Alice" }]);
    queryClient.setQueryData<Item>(detailKey, { id: "1", name: "Alice" });
    const userOnSuccess = jest.fn(() => {
      expect(queryClient.getQueryData<Item[]>(listKey)?.[0]).toEqual({
        id: "1",
        name: "Alice Updated",
      });
      expect(queryClient.getQueryData<Item>(detailKey)).toEqual({
        id: "1",
        name: "Alice Updated",
      });
    });

    const mutation = makeApi(queryClient).update({
      id: "1",
      reactQueryOptions: {
        onSuccess: userOnSuccess,
      },
    }) as any;

    const data = { id: "1", name: "Alice Updated" };
    const variables = { data: { name: "Alice Updated" } };
    const onMutateResult = { optimistic: true };
    const context = { client: queryClient };

    await mutation.onSuccess(data, variables, onMutateResult, context);

    expect(userOnSuccess).toHaveBeenCalledWith(
      data,
      variables,
      onMutateResult,
      context,
    );
  });

  it.each(["update", "delete"] as const)(
    "keeps both records intact when %s returns another ID",
    async (operation) => {
      const client = makeClient();
      const items = [
        { id: "1", name: "Alice" },
        { id: "2", name: "Bob" },
      ];
      client.setQueryData([ROUTE], items);
      for (const item of items)
        client.setQueryData([ROUTE + "/" + item.id], item);
      const onSuccess = jest.fn();
      const mutation = makeApi(client)[operation]({
        id: "1",
        reactQueryOptions: { onSuccess },
      }) as any;
      const other = { id: "2", name: "Unexpected" };
      await mutation.onSuccess(other, {}, undefined, { client });
      expect(client.getQueryData([ROUTE])).toEqual(items);
      for (const item of items)
        expect(client.getQueryData([ROUTE + "/" + item.id])).toEqual(item);
      expect(onSuccess).toHaveBeenCalledWith(other, {}, undefined, { client });
      client.clear();
    },
  );

  /**
   * BDD Scenario: Delete removes item before user onSuccess.
   *
   * Given: list and findById query data are cached for an item.
   * When:  the delete mutation succeeds.
   * Then:  list/detail caches are updated before the user callback receives all
   *        React Query callback args.
   */
  it("runs delete cache handling before forwarding user onSuccess args", async () => {
    const queryClient = makeClient();
    const listKey = [ROUTE, undefined];
    const detailKey = [`${ROUTE}/1`, undefined];
    queryClient.setQueryData<Item[]>(listKey, [{ id: "1", name: "Alice" }]);
    queryClient.setQueryData<Item>(detailKey, { id: "1", name: "Alice" });
    const userOnSuccess = jest.fn(() => {
      expect(queryClient.getQueryData<Item[]>(listKey)).toEqual([]);
      expect(queryClient.getQueryData<Item>(detailKey)).toBeUndefined();
    });

    const mutation = makeApi(queryClient).delete({
      id: "1",
      reactQueryOptions: {
        onSuccess: userOnSuccess,
      },
    }) as any;

    const data = { id: "1", name: "Alice" };
    const variables = { id: "1" };
    const onMutateResult = { optimistic: true };
    const context = { client: queryClient };

    await mutation.onSuccess(data, variables, onMutateResult, context);

    expect(userOnSuccess).toHaveBeenCalledWith(
      data,
      variables,
      onMutateResult,
      context,
    );
  });
});

it.each(["restore", "destroy"] as const)(
  "reconciles both views and counters after %s",
  async (operation) => {
    const client = makeClient();
    const api = makeApi(client);
    const { adminRecords } = api.find;
    const removed = { id: "1", name: "Removed" };
    const deleted = [ROUTE, "deleted=only"];
    const active = [ROUTE, undefined];
    const count = [ROUTE + "/count", undefined];
    client.setQueryData(deleted, [removed]);
    client.setQueryData(active, [{ id: "2", name: "Another" }]);
    client.setQueryData(count, 1);
    client.setQueryData([ROUTE + "/1", "deleted=only"], removed);
    const mutation = adminRecords[operation]() as any;
    await mutation.onSuccess({ id: "1" }, { id: "1" });
    expect(client.getQueryData(deleted)).toEqual([]);
    expect(client.getQueryData(active)).toEqual([{ id: "2", name: "Another" }]);
    expect(client.getQueryData([ROUTE + "/1", "deleted=only"])).toBeUndefined();
    for (const key of [active, deleted, count]) {
      expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    }
    client.clear();
  },
);
