import { api } from "@sps/billing/models/wallet/sdk/server";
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

const host = "https://internal.sps.test";
const route = "/api/billing/wallets";
const record = { id: "00000000-0000-4000-8000-000000000001" };

afterEach(() => jest.restoreAllMocks());

it("uses the Startup server list and preserves the populated Wallet detail request", async () => {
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

  await expect(api.find({ params: { limit: 1 } })).resolves.toEqual([record]);
  expect(override).toHaveBeenCalledTimes(1);
  const [listRequest, listOptions] = fetch.mock.calls[0];
  const listUrl = new URL(String(listRequest));
  expect(listUrl.origin).toBe(host);
  expect(listUrl.pathname).toBe(route);
  expect(listUrl.searchParams.get("limit")).toBe("3");
  expect(listOptions?.cache).toBe("no-store");

  await expect(api.findByIdPopulate({ id: record.id })).resolves.toEqual(
    record,
  );
  const [detailRequest, detailOptions] = fetch.mock.calls.at(-1)!;
  const detailUrl = new URL(String(detailRequest));
  expect(detailUrl.origin).toBe(host);
  expect(detailUrl.pathname).toBe(`${route}/populate/${record.id}`);
  expect(detailUrl.searchParams.get("before")).toBe("project-cursor");
  expect(detailOptions?.cache).toBe("no-store");
});

it("requests the statement from its separately authorized, non-cacheable route", async () => {
  const statement = { wallet: record, operations: [], nextCursor: null };
  const fetch = jest.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({ data: statement }), {
      headers: { "Content-Type": "application/json" },
    }),
  );
  await expect(
    api.findByIdStatement({ id: record.id, params: { before: "cursor" } }),
  ).resolves.toEqual(statement);
  const [request, options] = fetch.mock.calls[0];
  const url = new URL(String(request));
  expect(url.origin).toBe(host);
  expect(url.pathname).toBe(`${route}/statement/${record.id}`);
  expect(url.searchParams.get("before")).toBe("cursor");
  expect(options?.cache).toBe("no-store");
});
