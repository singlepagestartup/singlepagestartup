import {
  adminRecord,
  adminRecords,
} from "@sps/billing/models/wallet/sdk/server";
import * as startup from "./src/lib/startup";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  API_SERVICE_URL: "https://internal.sps.test",
  NEXT_PUBLIC_API_SERVICE_URL: "https://public.sps.test",
}));

const host = "https://internal.sps.test";
const route = "/api/billing/wallets/admin-records";
const record = { id: "00000000-0000-4000-8000-000000000001" };

afterEach(() => jest.restoreAllMocks());

it("uses the Startup server list and preserves the named Wallet detail request", async () => {
  const parent = startup.adminRecords;
  const override = jest
    .spyOn(startup, "adminRecords")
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

  await expect(adminRecords({ params: { limit: 1 } })).resolves.toEqual([
    record,
  ]);
  expect(override).toHaveBeenCalledTimes(1);
  const [listRequest, listOptions] = fetch.mock.calls[0];
  const listUrl = new URL(String(listRequest));
  expect(listUrl.origin).toBe(host);
  expect(listUrl.pathname).toBe(route);
  expect(listUrl.searchParams.get("limit")).toBe("3");
  expect(listOptions?.cache).toBe("no-store");

  await expect(adminRecord({ id: record.id })).resolves.toEqual(record);
  const [detailRequest, detailOptions] = fetch.mock.calls.at(-1)!;
  const detailUrl = new URL(String(detailRequest));
  expect(detailUrl.origin).toBe(host);
  expect(detailUrl.pathname).toBe(`${route}/${record.id}`);
  expect(detailOptions?.cache).toBe("no-store");
});
