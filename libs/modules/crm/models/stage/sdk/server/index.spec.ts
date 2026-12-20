import { api } from "@sps/crm/models/stage/sdk/server";
import * as startup from "./src/lib/startup";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  API_SERVICE_URL: "https://internal.sps.test",
  NEXT_PUBLIC_API_SERVICE_URL: "https://public.sps.test",
}));

afterEach(() => jest.restoreAllMocks());

it("uses the effective Startup Stage SDK for both detail and administrative list requests", async () => {
  const record = {
    id: "00000000-0000-4000-8000-000000000001",
    key: "review",
    name: "Review",
  };
  const route = "/api/crm/stages";
  const parent = startup.api.findById;
  const override = jest
    .spyOn(startup.api, "findById")
    .mockImplementation((props) =>
      parent({ ...props, params: { scope: "project" } }),
    );
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (request) => {
      const url = new URL(String(request));
      return new Response(
        JSON.stringify({
          data: url.pathname.endsWith("/admin-records") ? [record] : record,
        }),
        { headers: { "Content-Type": "application/json" } },
      );
    });
  await expect(api.findById({ id: record.id })).resolves.toEqual(record);
  expect(override).toHaveBeenCalledTimes(1);
  await expect(api.findAdminRecords()).resolves.toEqual([record]);
  const [[request, options], [adminRequest, adminOptions]] = fetch.mock.calls;
  const detail = new URL(String(request));
  const admin = new URL(String(adminRequest));
  expect(detail.origin).toBe("https://internal.sps.test");
  expect(detail.pathname).toBe(`${route}/${record.id}`);
  expect(detail.searchParams.get("scope")).toBe("project");
  expect(options?.cache).toBe("no-store");
  expect(admin.origin).toBe(detail.origin);
  expect(admin.pathname).toBe(`${route}/admin-records`);
  expect(adminOptions?.cache).toBe("no-store");
});
