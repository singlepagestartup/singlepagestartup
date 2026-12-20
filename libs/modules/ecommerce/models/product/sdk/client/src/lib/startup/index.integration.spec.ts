/** @jest-environment jsdom */
/**
 * BDD Scenario: a project edits a product through its public SDK.
 * Given: a signed-in editor is reading the catalogue and a product detail.
 * When: the editor saves a new title in the same session.
 * Then: both readers show the saved title and the other product stays unchanged.
 */
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import {
  api as productApi,
  Provider,
  queryClient,
} from "@sps/ecommerce/models/product/sdk/client";
import { clientHost, route } from "@sps/ecommerce/models/product/sdk/model";

afterEach(() => {
  cleanup();
  queryClient.clear();
  document.cookie = "rbac.subject.jwt=; Max-Age=0; path=/";
  jest.restoreAllMocks();
});

it("keeps the mounted catalogue and product detail in sync after a title edit", async () => {
  const id = "493904ae-5cef-4962-87f0-56a41dda3107";
  const other = {
    id: "08d6b468-4093-4f2c-9f2f-76f563b7e744",
    title: { en: "Notebook" },
  };
  let product = { id, title: { en: "Graphite pencil" } };
  const editor = btoa(JSON.stringify({ sub: "editor" })).replace(/=+$/, "");
  const session = `test.${editor}.fixture`;
  document.cookie = `rbac.subject.jwt=${session}; path=/`;

  // Only HTTP is simulated. The API returns what the SDK actually submitted.
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
    const url = new URL(String(input));
    const method = options?.method ?? "GET";
    const json = (data: unknown) => new Response(JSON.stringify({ data }));
    if (
      new Headers(options?.headers).get("Authorization") !== `Bearer ${session}`
    )
      return new Response(null, { status: 401 });
    if (url.origin === new URL(clientHost).origin) {
      if (url.pathname === route && method === "GET")
        return json([product, other]);
      if (url.pathname === `${route}/${id}`) {
        if (method === "GET") return json(product);
        if (method === "PATCH" && options?.body instanceof FormData) {
          product = {
            ...product,
            ...JSON.parse(String(options.body.get("data"))),
          };
          return json(product);
        }
      }
    }
    throw new Error(`Unexpected request: ${method} ${url.pathname}`);
  });

  const catalogue = renderHook(() => productApi.find(), { wrapper: Provider });
  const detail = renderHook(() => productApi.findById({ id }), {
    wrapper: Provider,
  });
  const edit = renderHook(() => productApi.update({ id }), {
    wrapper: Provider,
  });

  function expectTitle(title: string) {
    const selected = { id, title: { en: title } };
    expect(catalogue.result.current.data).toHaveLength(2);
    expect(catalogue.result.current.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining(selected),
        expect.objectContaining(other),
      ]),
    );
    expect(detail.result.current.data).toMatchObject(selected);
  }

  await waitFor(() => expectTitle("Graphite pencil"));
  await act(async () => {
    await edit.result.current.mutateAsync({
      data: { title: { en: "Ink pen" } },
    });
  });
  await waitFor(() => expectTitle("Ink pen"));
});
