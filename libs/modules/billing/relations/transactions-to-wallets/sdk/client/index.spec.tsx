/** @jest-environment jsdom */
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { consistencyQueryKey } from "@sps/shared-frontend-client-api";
import {
  api,
  Provider,
  queryClient,
  useAdminRecords,
} from "@sps/billing/relations/transactions-to-wallets/sdk/client";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  API_SERVICE_URL: "https://internal.sps.test",
  NEXT_PUBLIC_API_SERVICE_URL: "https://public.sps.test",
}));

const host = "https://public.sps.test";
const route = "/api/billing/transactions-to-wallets";
const record = {
  id: "00000000-0000-4000-8000-000000000001",
  walletId: "00000000-0000-4000-8000-000000000002",
  transactionId: "00000000-0000-4000-8000-000000000003",
  variant: "sender",
};

afterEach(() => {
  cleanup();
  queryClient.clear();
  jest.restoreAllMocks();
});

it("corrects the wallet association through the public SDK and keeps the admin list reader", async () => {
  let records = [record];
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (request, options) => {
      const url = new URL(String(request));
      const method = options?.method ?? "GET";
      let data: unknown;
      if (method === "POST") {
        records = [record];
        data = record;
      } else if (method === "PATCH") {
        records = [{ ...record, variant: "recipient" }];
        data = records[0];
      } else if (method === "DELETE") {
        data = records[0];
        records = [];
      } else if (url.pathname === `${route}/count`) {
        data = records.length;
      } else if (url.pathname === `${route}/${record.id}`) {
        data = records[0];
      } else {
        data = records;
      }
      return new Response(JSON.stringify({ data }), {
        headers: { "Content-Type": "application/json" },
      });
    });
  const rendered = renderHook(
    () => ({
      list: api.find(),
      count: api.count(),
      detail: api.findById({ id: record.id }),
      admin: useAdminRecords(),
      create: api.create(),
      update: api.update({ id: record.id }),
      remove: api.delete({ id: record.id }),
    }),
    { wrapper: Provider },
  );
  await waitFor(() => {
    expect(rendered.result.current.list.data).toEqual([record]);
    expect(rendered.result.current.count.data).toBe(1);
    expect(rendered.result.current.detail.data).toEqual(record);
    expect(rendered.result.current.admin.data).toEqual([record]);
  });
  await act(async () => {
    await rendered.result.current.update.mutateAsync({
      data: { variant: "recipient" },
    });
  });
  await waitFor(() => {
    expect(
      queryClient.getQueryData(consistencyQueryKey(route, undefined, host)),
    ).toEqual([{ ...record, variant: "recipient" }]);
  });
  rendered.unmount();
  // Recreate and remove the corrected association using the ordinary endpoint.
  const mutations = renderHook(
    () => ({ create: api.create(), remove: api.delete({ id: record.id }) }),
    { wrapper: Provider },
  );
  await act(async () => {
    await mutations.result.current.remove.mutateAsync({});
    await mutations.result.current.create.mutateAsync({ data: record });
  });
  const requests = fetch.mock.calls.map(([url, options]) => ({
    url: new URL(String(url)),
    method: options?.method ?? "GET",
  }));
  expect(requests.every(({ url }) => url.origin === host)).toBe(true);
  expect(
    requests.map(({ method, url }) => `${method} ${url.pathname}`),
  ).toEqual(
    expect.arrayContaining([
      `GET ${route}`,
      `GET ${route}/count`,
      `GET ${route}/${record.id}`,
      `GET ${route}/admin-records`,
      `POST ${route}`,
      `PATCH ${route}/${record.id}`,
      `DELETE ${route}/${record.id}`,
    ]),
  );
});
