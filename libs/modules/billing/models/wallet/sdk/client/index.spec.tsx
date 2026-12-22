/** @jest-environment jsdom */
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { useQueryClient } from "@tanstack/react-query";
import {
  consistencyQueryKey,
  queryClient,
} from "@sps/shared-frontend-client-api";
import { Provider, api } from "@sps/billing/models/wallet/sdk/client";
import * as startup from "./src/lib/startup";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  API_SERVICE_URL: "https://internal.sps.test",
  NEXT_PUBLIC_API_SERVICE_URL: "https://public.sps.test",
}));

jest.mock("./src/lib/startup", () => {
  const parent: typeof import("./src/lib/singlepage") = jest.requireActual(
    "./src/lib/singlepage",
  );
  return {
    Provider: parent.Provider,
    queryClient: parent.queryClient,
    api: {
      ...parent.api,
      findByIdPopulate: (
        props: Parameters<typeof parent.api.findByIdPopulate>[0],
      ) =>
        parent.api.findByIdPopulate({
          ...props,
          params: { ...props.params, before: "project-cursor" },
        }),
    },
  };
});

const host = "https://public.sps.test";
const route = "/api/billing/wallets";
const record = { id: "00000000-0000-4000-8000-000000000001" };

afterEach(() => {
  cleanup();
  queryClient.clear();
  jest.restoreAllMocks();
});

it("uses the Startup list hook, populated detail method and shared cache through the public Wallet SDK", async () => {
  const parent = startup.api.find;
  const override = jest
    .spyOn(startup.api, "find")
    .mockImplementation((props) =>
      parent({ ...props, params: { ...props?.params, limit: 3 } }),
    );
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (request) => {
      const url = new URL(String(request));
      return new Response(
        JSON.stringify({ data: url.pathname === route ? [record] : record }),
        { headers: { "Content-Type": "application/json" } },
      );
    });

  const list = renderHook(
    () => ({
      records: api.find({ params: { limit: 1 } }),
      client: useQueryClient(),
    }),
    { wrapper: Provider },
  );
  await waitFor(() =>
    expect(list.result.current.records.data).toEqual([record]),
  );
  expect(override).toHaveBeenCalled();
  expect(list.result.current.client).toBe(queryClient);
  expect(
    queryClient.getQueryData(consistencyQueryKey(route, { limit: 3 }, host)),
  ).toEqual([record]);
  const [listRequest] = fetch.mock.calls[0];
  const listUrl = new URL(String(listRequest));
  expect(listUrl.origin).toBe(host);
  expect(listUrl.pathname).toBe(route);
  expect(listUrl.searchParams.get("limit")).toBe("3");

  const detail = renderHook(() => api.findByIdPopulate({ id: record.id }), {
    wrapper: Provider,
  });
  await waitFor(() => expect(detail.result.current.data).toEqual(record));
  const [detailRequest] = fetch.mock.calls.at(-1)!;
  const detailUrl = new URL(String(detailRequest));
  expect(detailUrl.origin).toBe(host);
  expect(detailUrl.pathname).toBe(`${route}/populate/${record.id}`);
  expect(detailUrl.searchParams.get("before")).toBe("project-cursor");
  const populatedQuery = queryClient.getQueryCache().find({
    queryKey: consistencyQueryKey(
      `${route}/populate/${record.id}`,
      { before: "project-cursor" },
      host,
    ),
  });
  expect(populatedQuery?.meta?.topics).toEqual(
    expect.arrayContaining([
      `billing.wallets.${record.id}`,
      "billing.wallets-to-currencies",
      "billing.currencies",
      "billing.transactions",
      "billing.transactions-to-wallets",
      "billing.transactions-to-currencies",
      "billing.transactions-to-transactions",
    ]),
  );
});

it("keeps the paginated statement in its own cache and requests the selected cursor", async () => {
  const first = { wallet: record, operations: [], nextCursor: "previous" };
  const previous = { wallet: record, operations: [], nextCursor: null };
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (request) => {
      const url = new URL(String(request));
      return new Response(
        JSON.stringify({
          data: url.searchParams.has("before") ? previous : first,
        }),
        { headers: { "Content-Type": "application/json" } },
      );
    });
  const statement = renderHook(
    ({ before }: { before?: string }) =>
      api.findByIdStatement({ id: record.id, params: { before } }),
    {
      wrapper: Provider,
      initialProps: { before: undefined as string | undefined },
    },
  );
  await waitFor(() => expect(statement.result.current.data).toEqual(first));
  statement.rerender({ before: first.nextCursor });
  await waitFor(() => expect(statement.result.current.data).toEqual(previous));
  const [request] = fetch.mock.calls.at(-1)!;
  const url = new URL(String(request));
  expect(url.origin).toBe(host);
  expect(url.pathname).toBe(`${route}/statement/${record.id}`);
  expect(url.searchParams.get("before")).toBe("previous");
  expect(
    queryClient.getQueryData(
      consistencyQueryKey(
        `${route}/populate/${record.id}`,
        { before: "previous" },
        host,
      ),
    ),
  ).toBeUndefined();
  statement.rerender({ before: undefined });
  await waitFor(() => expect(statement.result.current.data).toEqual(first));
});
