/** @jest-environment jsdom */
/**
 * BDD Scenario: a catalogue editor updates a product attribute and its placement
 * through the public SDKs (#240, 0390-01 and 0439-01).
 * Given: the editor has open attribute and placement lists and detail readers.
 * When: the editor changes an attribute value and assigns a different attribute
 * to the product.
 * Then: the corresponding open readers show the saved changes independently,
 * and the other attribute and placement retain their original values.
 */
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import {
  api as attributeApi,
  Provider as AttributeProvider,
  queryClient as attributeQueryClient,
} from "@sps/ecommerce/models/attribute/sdk/client";
import {
  clientHost as attributeHost,
  route as attributeRoute,
} from "@sps/ecommerce/models/attribute/sdk/model";
import {
  api,
  Provider,
  queryClient,
} from "@sps/ecommerce/relations/products-to-attributes/sdk/client";
import {
  clientHost as placementHost,
  route as placementRoute,
} from "@sps/ecommerce/relations/products-to-attributes/sdk/model";

interface IRecord {
  id: string;
  [field: string]: unknown;
}

interface ICollection {
  host: string;
  route: string;
  records: Map<string, IRecord>;
}

function serve(collections: ICollection[], authorization: string) {
  const unexpected: string[] = [];
  const json = (data: unknown) => new Response(JSON.stringify({ data }));
  // The HTTP receiver returns persisted input from the real SDK. Both public
  // SDKs, their Providers and their query caches remain active.
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
    const url = new URL(String(input));
    const method = options?.method ?? "GET";
    const collection = collections.find(
      ({ host, route }) =>
        url.origin === new URL(host).origin &&
        (url.pathname === route || url.pathname.startsWith(`${route}/`)),
    );
    if (
      collection &&
      new Headers(options?.headers).get("Authorization") === authorization
    ) {
      const { route, records } = collection;
      if (url.pathname === route && method === "GET") {
        return json([...records.values()]);
      }
      const id = url.pathname.slice(route.length + 1);
      const previous = records.get(id);
      if (previous && method === "GET") return json(previous);
      if (previous && method === "PATCH" && options?.body instanceof FormData) {
        const data = JSON.parse(String(options.body.get("data")));
        const saved = { ...previous, ...data, id };
        records.set(id, saved);
        return json(saved);
      }
    }
    unexpected.push(`${method} ${url.origin}${url.pathname}`);
    throw new Error("Unexpected catalogue request");
  });
  return unexpected;
}

function expectReaders(
  list: unknown,
  detail: unknown,
  selected: IRecord,
  other: IRecord,
) {
  expect(list).toHaveLength(2);
  expect(list).toEqual(
    expect.arrayContaining([
      expect.objectContaining(selected),
      expect.objectContaining(other),
    ]),
  );
  expect(detail).toMatchObject(selected);
}

afterEach(() => {
  cleanup();
  attributeQueryClient.clear();
  queryClient.clear();
  document.cookie = "rbac.subject.jwt=; Max-Age=0; path=/";
  jest.restoreAllMocks();
});

it("updates the corresponding mounted attribute and placement readers without changing unrelated records", async () => {
  const attribute = {
    id: "00000000-0000-4000-8000-000000000001",
    adminTitle: "Cover colour",
    string: { en: "Blue" },
  };
  const otherAttribute = {
    id: "00000000-0000-4000-8000-000000000002",
    adminTitle: "Paper colour",
    string: { en: "Cream" },
  };
  const placement = {
    id: "00000000-0000-4000-8000-000000000003",
    productId: "00000000-0000-4000-8000-000000000004",
    attributeId: attribute.id,
    orderIndex: 0,
  };
  const otherPlacement = {
    id: "00000000-0000-4000-8000-000000000005",
    productId: "00000000-0000-4000-8000-000000000006",
    attributeId: otherAttribute.id,
    orderIndex: 1,
  };
  const updatedAttribute = { ...attribute, string: { en: "Green" } };
  const updatedPlacement = {
    ...placement,
    attributeId: otherAttribute.id,
    orderIndex: 2,
  };
  const editor = btoa(JSON.stringify({ sub: "editor" })).replace(/=+$/, "");
  const session = `test.${editor}.fixture`;
  document.cookie = `rbac.subject.jwt=${session}; path=/`;
  const unexpected = serve(
    [
      {
        host: attributeHost,
        route: attributeRoute,
        records: new Map([
          [attribute.id, attribute],
          [otherAttribute.id, otherAttribute],
        ]),
      },
      {
        host: placementHost,
        route: placementRoute,
        records: new Map([
          [placement.id, placement],
          [otherPlacement.id, otherPlacement],
        ]),
      },
    ],
    `Bearer ${session}`,
  );

  const attributes = renderHook(() => attributeApi.find(), {
    wrapper: AttributeProvider,
  });
  const attributeDetail = renderHook(
    () => attributeApi.findById({ id: attribute.id }),
    { wrapper: AttributeProvider },
  );
  const editAttribute = renderHook(
    () => attributeApi.update({ id: attribute.id }),
    { wrapper: AttributeProvider },
  );
  const placements = renderHook(() => api.find(), { wrapper: Provider });
  const placementDetail = renderHook(() => api.findById({ id: placement.id }), {
    wrapper: Provider,
  });
  const editPlacement = renderHook(() => api.update({ id: placement.id }), {
    wrapper: Provider,
  });

  const expectAttributes = (selected: IRecord) =>
    expectReaders(
      attributes.result.current.data,
      attributeDetail.result.current.data,
      selected,
      otherAttribute,
    );
  const expectPlacements = (selected: IRecord) =>
    expectReaders(
      placements.result.current.data,
      placementDetail.result.current.data,
      selected,
      otherPlacement,
    );

  await waitFor(() => {
    expectAttributes(attribute);
    expectPlacements(placement);
  });

  await act(async () => {
    await editAttribute.result.current.mutateAsync({
      data: { string: updatedAttribute.string },
    });
  });
  await waitFor(() => {
    expectAttributes(updatedAttribute);
    expectPlacements(placement);
  });

  await act(async () => {
    await editPlacement.result.current.mutateAsync({
      data: { attributeId: updatedPlacement.attributeId, orderIndex: 2 },
    });
  });
  await waitFor(() => {
    expectAttributes(updatedAttribute);
    expectPlacements(updatedPlacement);
  });

  await act(async () => {
    const [savedAttribute, savedPlacement] = await Promise.all([
      attributeDetail.result.current.refetch(),
      placementDetail.result.current.refetch(),
    ]);
    expect(savedAttribute).toMatchObject({
      status: "success",
      data: updatedAttribute,
    });
    expect(savedPlacement).toMatchObject({
      status: "success",
      data: updatedPlacement,
    });
  });
  expectAttributes(updatedAttribute);
  expectPlacements(updatedPlacement);
  expect(unexpected).toEqual([]);
});
