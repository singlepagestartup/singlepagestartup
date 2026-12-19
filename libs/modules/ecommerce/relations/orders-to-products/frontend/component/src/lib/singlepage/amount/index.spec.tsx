/**
 * @jest-environment jsdom
 *
 * BDD Suite: browser order line amount
 * Given a line with a product and a price attribute
 * When the amount reader loads its dependent records
 * Then every read uses the public API and the displayed amount tracks the quantity
 */
import { act, render, screen, waitFor } from "@testing-library/react";
import {
  consistencyQueryKey,
  queryClient,
} from "@sps/shared-frontend-client-api";
import { Component } from "@sps/ecommerce/relations/orders-to-products/frontend/component";
import type { IModel } from "@sps/ecommerce/relations/orders-to-products/sdk/model";

jest.mock("server-only", () => ({}));
jest.mock("client-only", () => ({}));
jest.mock("@paralleldrive/cuid2", () => ({ createId: () => "line" }));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  NEXT_PUBLIC_API_SERVICE_URL: "https://public.test",
  API_SERVICE_URL: "https://internal.test",
}));
jest.mock("../variants", () => ({
  variants: { amount: jest.requireActual("./index").Component },
}));

afterEach(() => {
  jest.restoreAllMocks();
  queryClient.clear();
});

it("reads the price through the public API and recomputes when the quantity changes", async () => {
  const line = { id: "line", productId: "product", quantity: 2 } as IModel;
  const linePath = "/api/ecommerce/orders-to-products/line";
  const records = new Map<string, unknown>([
    [linePath, line],
    ["/api/ecommerce/attribute-keys", [{ id: "price" }]],
    ["/api/ecommerce/products/product", { id: "product" }],
    ["/api/ecommerce/products-to-attributes", [{ attributeId: "price-1" }]],
    [
      "/api/ecommerce/attribute-keys-to-attributes",
      [{ attributeId: "price-1" }],
    ],
    ["/api/ecommerce/attributes", [{ id: "price-1", number: 7 }]],
  ]);
  const requests: URL[] = [];
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = new URL(String(input));
    requests.push(url);
    return new Response(JSON.stringify({ data: records.get(url.pathname) }));
  });
  const set = jest.fn();
  render(
    <Component
      isServer={false}
      language="en"
      variant="amount"
      data={line}
      set={set}
    >
      {({ data }) => <p>{data}</p>}
    </Component>,
  );
  await screen.findByText("14");
  expect(set).toHaveBeenLastCalledWith("14");
  expect(
    requests.map(({ origin, pathname }) => origin + pathname).sort(),
  ).toEqual(
    [...records.keys()].map((path) => "https://public.test" + path).sort(),
  );
  const attributes = requests.find(({ pathname }) =>
    pathname.endsWith("/attributes"),
  );
  expect(attributes?.searchParams.get("filters[and][0][value][0]")).toBe(
    "price-1",
  );

  act(() => {
    queryClient.setQueryData(
      consistencyQueryKey(linePath, undefined, "https://public.test"),
      { ...line, quantity: 3 },
    );
  });
  await screen.findByText("21");
  expect(set).toHaveBeenLastCalledWith("21");

  act(() => {
    queryClient.setQueriesData(
      { queryKey: ["/api/ecommerce/products-to-attributes"] },
      [],
    );
  });
  await waitFor(() => expect(set).toHaveBeenLastCalledWith(undefined));
  expect(screen.queryByText("21")).toBeNull();
  expect(requests).toHaveLength(records.size);
});
