/**
 * @jest-environment jsdom
 *
 * BDD Suite: browser order creation
 * Given different public and internal API origins and a cached order list
 * When a visitor adds an order to the cart
 * Then the public API receives the order and the list updates before the callback
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  consistencyQueryKey,
  queryClient,
} from "@sps/shared-frontend-client-api";
import { Component } from "@sps/ecommerce/models/order/frontend/component";
import type { ComponentProps } from "react";

const mockRefresh = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));
jest.mock("server-only", () => ({}));
jest.mock("client-only", () => ({}));
jest.mock("@paralleldrive/cuid2", () => ({ createId: () => "order" }));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  NEXT_PUBLIC_API_SERVICE_URL: "https://public.test",
  API_SERVICE_URL: "https://internal.test",
}));
jest.mock("../variants", () => ({
  variants: { create: jest.requireActual("./index").Component },
}));
jest.mock("@sps/shared-ui-shadcn", () => ({
  Form: ({ children }: ComponentProps<"form">) => <form>{children}</form>,
  Button: ({ children, onClick, disabled }: ComponentProps<"button">) => (
    <button type="button" onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
}));

afterEach(() => {
  jest.restoreAllMocks();
  queryClient.clear();
});

it("posts to the public API and refreshes the route with the order in cache", async () => {
  const order = { id: "created" };
  const key = consistencyQueryKey(
    "/api/ecommerce/orders",
    undefined,
    "https://public.test",
  );
  queryClient.setQueryData(key, []);
  const success = jest.fn(() => queryClient.getQueryData(key));
  const request = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response(JSON.stringify({ data: order })));

  render(
    <Component
      isServer={false}
      language="en"
      variant="create"
      successCallback={success}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Add to cart" }));

  await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
  expect(request).toHaveBeenCalledTimes(1);
  const [url, options] = request.mock.calls[0];
  const { origin, pathname } = new URL(String(url));
  expect(origin + pathname).toBe("https://public.test/api/ecommerce/orders");
  expect(options?.method).toBe("POST");
  expect(success).toHaveBeenCalledWith(order);
  expect(success).toHaveReturnedWith([order]);
});
