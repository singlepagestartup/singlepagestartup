/** @jest-environment jsdom */
import { act, render, screen, waitFor } from "@testing-library/react";
import {
  queryClient,
  consistencyQueryKey,
} from "@sps/shared-frontend-client-api";
import { Component } from "@sps/ecommerce/relations/orders-to-products/frontend/component";
import { globalActionsStore } from "@sps/shared-frontend-client-store";
import {
  api,
  Provider,
} from "@sps/ecommerce/relations/orders-to-products/sdk/client";
import type { IModel } from "@sps/ecommerce/relations/orders-to-products/sdk/model";
import Server from "./server";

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
  document.cookie = "rbac.subject.jwt=; Max-Age=0; path=/";
});

const line = { id: "line", productId: "product", quantity: 2 } as IModel;
const linePath = "/api/ecommerce/orders-to-products/line";
const totalPath = `${linePath}/total`;
const currency = { id: "currency", symbol: "$" };

it("uses the owning public total and refreshes it after a quantity mutation", async () => {
  let quantity = 2;
  const requests: URL[] = [];
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
    const url = new URL(String(input));
    requests.push(url);
    if (url.pathname === linePath && options?.method === "PATCH") {
      quantity = 3;
      return new Response(JSON.stringify({ data: { ...line, quantity } }));
    }
    if (url.pathname === totalPath) {
      return new Response(
        JSON.stringify({
          data: [{ total: quantity * 7, billingModuleCurrency: currency }],
        }),
      );
    }
    throw new Error(`Unexpected request ${url.pathname}`);
  });
  const set = jest.fn();
  function Harness() {
    const update = api.update();
    return (
      <>
        <button
          onClick={() => update.mutate({ id: line.id, data: { quantity: 3 } })}
        >
          Update
        </button>
        <Component
          isServer={false}
          language="en"
          variant="amount"
          data={line}
          set={set}
        >
          {({ data }) => <p>{data}</p>}
        </Component>
      </>
    );
  }
  render(
    <Provider>
      <Harness />
    </Provider>,
  );
  await screen.findByText("14");
  expect(set).toHaveBeenLastCalledWith("14");
  act(() => screen.getByText("Update").click());
  await screen.findByText("21");
  expect(set).toHaveBeenLastCalledWith("21");
  expect(requests.map(({ origin, pathname }) => origin + pathname)).toEqual([
    `https://public.test${totalPath}`,
    `https://public.test${linePath}`,
    `https://public.test${totalPath}`,
  ]);
  const key = consistencyQueryKey(totalPath, undefined, "https://public.test");
  act(() => {
    queryClient.setQueryData(key, [
      { total: 21, billingModuleCurrency: currency },
      { total: 30, billingModuleCurrency: { id: "other" } },
    ]);
  });
  await waitFor(() => expect(set).toHaveBeenLastCalledWith(undefined));
  expect(screen.queryByText("21")).toBeNull();
});

it("uses the server total and returns a scalar only for an unambiguous currency", async () => {
  const request = jest.spyOn(globalThis, "fetch");
  const children = jest.fn(({ data }) => <p>{data}</p>);
  request.mockResolvedValueOnce(
    new Response(
      JSON.stringify({
        data: [{ total: 14, billingModuleCurrency: currency }],
      }),
    ),
  );
  await Server({
    isServer: true,
    language: "en",
    variant: "amount",
    data: line,
    children,
  });
  expect(new URL(String(request.mock.calls[0][0])).origin).toBe(
    "https://internal.test",
  );
  expect(new URL(String(request.mock.calls[0][0])).pathname).toBe(totalPath);
  expect(children).toHaveBeenLastCalledWith({ data: "14" });
  children.mockClear();
  request.mockResolvedValueOnce(new Response(JSON.stringify({ data: [] })));
  expect(
    await Server({
      isServer: true,
      language: "en",
      variant: "amount",
      data: line,
      children,
    }),
  ).toBeNull();
  expect(children).not.toHaveBeenCalled();
});

it("loads a fresh total for a new authenticated principal", async () => {
  const token = (subject: string) =>
    `eyJhbGciOiJub25lIn0.${btoa(JSON.stringify({ sub: subject, exp: 9999999999 })).replace(/=+$/, "")}.signature`;
  const request = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (_input, options) => {
      const authorization = new Headers(options?.headers).get("Authorization");
      const total = authorization === `Bearer ${token("first")}` ? 14 : 21;
      return new Response(
        JSON.stringify({ data: [{ total, billingModuleCurrency: currency }] }),
      );
    });
  const view = () => (
    <Component data={line} variant="amount" language="en" isServer={false}>
      {({ data }) => <p>{data}</p>}
    </Component>
  );
  document.cookie = `rbac.subject.jwt=${token("first")}; path=/`;
  const { rerender } = render(view());
  await screen.findByText("14");
  document.cookie = `rbac.subject.jwt=${token("second")}; path=/`;
  rerender(view());
  await screen.findByText("21");
  expect(screen.queryByText("14")).toBeNull();
  expect(request).toHaveBeenCalledTimes(2);
});

it("refreshes the total when a price attribute changes through legacy revalidation", async () => {
  let price = 7;
  const request = jest.spyOn(globalThis, "fetch").mockImplementation(
    async () =>
      new Response(
        JSON.stringify({
          data: [
            { total: price * line.quantity, billingModuleCurrency: currency },
          ],
        }),
      ),
  );
  render(
    <Component data={line} variant="amount" language="en" isServer={false}>
      {({ data }) => <p>{data}</p>}
    </Component>,
  );
  await screen.findByText("14");
  price = 9;
  act(() => {
    globalActionsStore.getState().addAction({
      type: "query",
      name: "revalidation",
      requestId: "issue-481-price-change",
      result: {
        slug: "revalidation",
        payload: "/api/ecommerce/attributes",
        topics: ["ecommerce.attributes"],
        createdAt: new Date(Date.now() + 1).toISOString(),
      },
      props: {},
      timestamp: Date.now(),
    });
  });
  await screen.findByText("18");
  expect(request).toHaveBeenCalledTimes(2);
});
