/** @jest-environment jsdom */
import { act, cleanup, renderHook } from "@testing-library/react";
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
      update: (props: Parameters<typeof parent.api.update>[0]) =>
        parent.api.update({
          ...props,
          id: props?.id,
          params: { ...props?.params, project: "update" },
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

it("runs the effective CRUD mutation hooks through the public Execution SDK", async () => {
  const record = { id: "00000000-0000-4000-8000-000000000001" };
  const fetch = jest.spyOn(globalThis, "fetch").mockImplementation(
    async () =>
      new Response(JSON.stringify({ data: record }), {
        headers: { "Content-Type": "application/json" },
      }),
  );
  const { result } = renderHook(
    () => ({
      update: api.update(),
      delete: api.delete(),
    }),
    { wrapper: Provider },
  );

  await act(async () => {
    await expect(
      result.current.update.mutateAsync({
        id: record.id,
        data: { decisionInput: null },
      }),
    ).resolves.toEqual(record);
    await expect(
      result.current.delete.mutateAsync({ id: record.id }),
    ).resolves.toEqual(record);
  });

  expect(
    fetch.mock.calls.map(([url, options]) => ({
      origin: new URL(String(url)).origin,
      pathname: new URL(String(url)).pathname,
      marker: new URL(String(url)).searchParams.get("project"),
      method: options?.method,
    })),
  ).toEqual([
    {
      origin: "https://public.sps.test",
      pathname: `/api/rbac/executions/${record.id}`,
      marker: "update",
      method: "PATCH",
    },
    {
      origin: "https://public.sps.test",
      pathname: `/api/rbac/executions/${record.id}`,
      marker: "delete",
      method: "DELETE",
    },
  ]);
});
