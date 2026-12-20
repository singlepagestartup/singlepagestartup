import { api } from "@sps/billing/relations/transactions-to-wallets/sdk/server";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  API_SERVICE_URL: "https://internal.sps.test",
  NEXT_PUBLIC_API_SERVICE_URL: "https://public.sps.test",
}));

const host = "https://internal.sps.test";
const route = "/api/billing/transactions-to-wallets";
const record = {
  id: "00000000-0000-4000-8000-000000000001",
  walletId: "00000000-0000-4000-8000-000000000002",
  transactionId: "00000000-0000-4000-8000-000000000003",
  variant: "recipient",
};

afterEach(() => jest.restoreAllMocks());

it("executes the standard server operations and retains the private admin projection", async () => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (request, options) => {
      const url = new URL(String(request));
      const data = url.pathname.endsWith("/count")
        ? 1
        : url.pathname.endsWith("/bulk") ||
            (options?.method === undefined &&
              [route, `${route}/admin-records`].includes(url.pathname))
          ? [record]
          : record;
      return new Response(JSON.stringify({ data }), {
        headers: { "Content-Type": "application/json" },
      });
    });
  await expect(api.find()).resolves.toEqual([record]);
  await expect(api.count()).resolves.toBe(1);
  await expect(api.findById({ id: record.id })).resolves.toEqual(record);
  await expect(api.create({ data: record })).resolves.toEqual(record);
  await expect(
    api.update({ id: record.id, data: { variant: "recipient" } }),
  ).resolves.toEqual(record);
  await expect(api.findOrCreate({ data: record })).resolves.toEqual(record);
  await expect(api.bulkCreate({ data: [{ data: record }] })).resolves.toEqual([
    record,
  ]);
  await expect(
    api.bulkUpdate({ data: [{ id: record.id, data: record }] }),
  ).resolves.toEqual([record]);
  await expect(api.delete({ id: record.id })).resolves.toEqual(record);
  await expect(api.findAdminRecords()).resolves.toEqual([record]);
  for (const [, request] of fetch.mock.calls.filter(([url]) =>
    new URL(String(url)).pathname.endsWith("/bulk"),
  )) {
    expect(
      JSON.parse((request?.body as FormData).get("data") as string),
    ).toEqual(
      request?.method === "POST"
        ? [{ data: record }]
        : [{ id: record.id, data: record }],
    );
  }
  const requests = fetch.mock.calls.map(([request, options]) => ({
    url: new URL(String(request)),
    method: options?.method ?? "GET",
    cache: options?.cache,
  }));
  expect(
    requests.every(
      ({ url, cache }) => url.origin === host && cache === "no-store",
    ),
  ).toBe(true);
  expect(
    requests.map(({ method, url }) => `${method} ${url.pathname}`),
  ).toEqual([
    `GET ${route}`,
    `GET ${route}/count`,
    `GET ${route}/${record.id}`,
    `POST ${route}`,
    `PATCH ${route}/${record.id}`,
    `POST ${route}/find-or-create`,
    `POST ${route}/bulk`,
    `PATCH ${route}/bulk`,
    `DELETE ${route}/${record.id}`,
    `GET ${route}/admin-records`,
  ]);
});
