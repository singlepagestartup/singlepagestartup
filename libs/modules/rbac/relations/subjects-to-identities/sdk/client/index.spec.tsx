/** @jest-environment jsdom */
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { Provider, queryClient, api } from "./index";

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
      find: (props: Parameters<typeof parent.api.find>[0]) =>
        parent.api.find({
          ...props,
          params: { ...props?.params, limit: 3 },
        }),
      delete: (props: Parameters<typeof parent.api.delete>[0]) =>
        parent.api.delete({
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

it("runs the effective collection and deletion hooks through the public Subjects to Identities SDK", async () => {
  const record = { id: "00000000-0000-4000-8000-000000000001" };
  const route = "/api/rbac/subjects-to-identities";
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (request) => {
      const url = new URL(String(request));
      return new Response(
        JSON.stringify(
          url.pathname === route
            ? { data: [record], metadataOnly: true }
            : { data: record },
        ),
        {
          headers: { "Content-Type": "application/json" },
        },
      );
    });
  const { result } = renderHook(
    () => ({
      list: api.find({ params: { limit: 1 } }),
      delete: api.delete(),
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
  const deletions = fetch.mock.calls.filter(
    ([, options]) => options?.method === "DELETE",
  );
  expect(deletions).toHaveLength(1);
  const [deleteRequest, options] = deletions[0];
  const deleteUrl = new URL(String(deleteRequest));
  expect(deleteUrl.origin).toBe("https://public.sps.test");
  expect(deleteUrl.pathname).toBe(`${route}/${record.id}`);
  expect(deleteUrl.searchParams.get("project")).toBe("delete");
  expect(options?.method).toBe("DELETE");
});
