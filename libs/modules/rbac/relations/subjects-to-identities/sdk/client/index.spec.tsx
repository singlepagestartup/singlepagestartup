/** @jest-environment jsdom */
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import {
  Provider,
  queryClient,
  useAdminRecords,
  useDeleteAdminRecord,
} from "./index";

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
      findAdminRecords: (
        props: Parameters<typeof parent.api.findAdminRecords>[0],
      ) =>
        parent.api.findAdminRecords({
          ...props,
          params: { ...props?.params, limit: 3 },
        }),
      deleteAdminRecord: (
        props: Parameters<typeof parent.api.deleteAdminRecord>[0],
      ) =>
        parent.api.deleteAdminRecord({
          ...props,
          params: { ...props?.params, project: "delete" },
        }),
    },
  };
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  jest.restoreAllMocks();
});

it("runs the effective admin collection and deletion hooks through the public Subjects to Identities SDK", async () => {
  const record = { id: "00000000-0000-4000-8000-000000000001" };
  const route = "/api/rbac/subjects-to-identities/admin-records";
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (request) => {
      const url = new URL(String(request));
      return new Response(
        JSON.stringify({ data: url.pathname === route ? [record] : record }),
        {
          headers: { "Content-Type": "application/json" },
        },
      );
    });
  const { result } = renderHook(
    () => ({
      list: useAdminRecords({ params: { limit: 1 } }),
      delete: useDeleteAdminRecord(),
    }),
    { wrapper: Provider },
  );
  await waitFor(() => expect(result.current.list.data).toEqual([record]));

  await act(async () => {
    await expect(
      result.current.delete.mutateAsync({ id: record.id }),
    ).resolves.toEqual(record);
  });

  const listUrl = new URL(String(fetch.mock.calls[0][0]));
  expect(listUrl.origin).toBe("https://public.sps.test");
  expect(listUrl.pathname).toBe(route);
  expect(listUrl.searchParams.get("limit")).toBe("3");
  const [deleteRequest, options] = fetch.mock.calls.at(-1)!;
  const deleteUrl = new URL(String(deleteRequest));
  expect(deleteUrl.origin).toBe("https://public.sps.test");
  expect(deleteUrl.pathname).toBe(`${route}/${record.id}`);
  expect(deleteUrl.searchParams.get("project")).toBe("delete");
  expect(options?.method).toBe("DELETE");
});
