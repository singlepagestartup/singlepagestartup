import { deleteAdminRecord } from "./index";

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
      deleteAdminRecord: (
        props: Parameters<typeof parent.api.deleteAdminRecord>[0],
      ) =>
        parent.api.deleteAdminRecord({
          ...props,
          params: { ...props.params, project: "delete" },
        }),
    },
  };
});

afterEach(() => jest.restoreAllMocks());

it("uses the effective admin deletion through the public Subjects to Identities server SDK", async () => {
  const record = { id: "00000000-0000-4000-8000-000000000001" };
  const fetch = jest.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({ data: record }), {
      headers: { "Content-Type": "application/json" },
    }),
  );
  await expect(deleteAdminRecord({ id: record.id })).resolves.toEqual(record);
  const [request, options] = fetch.mock.calls[0];
  const url = new URL(String(request));
  expect(url.origin).toBe("https://internal.sps.test");
  expect(url.pathname).toBe(
    `/api/rbac/subjects-to-identities/admin-records/${record.id}`,
  );
  expect(url.searchParams.get("project")).toBe("delete");
  expect(options?.method).toBe("DELETE");
});
