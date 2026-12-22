/**
 * @jest-environment jsdom
 *
 * BDD Suite: cart items for a buyer and a standalone order reader (#303, #349).
 * Given: a buyer can see their own order, but cannot read the admin order endpoints.
 * When: the buyer switches to euros for both products.
 * Then: each card shows the right quantity and amount, with one shared action.
 * A standalone reader with order access can also open a cart by ID.
 */
import { useState } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import {
  Component as Order,
  type IComponentProps,
} from "@sps/ecommerce/models/order/frontend/component";
import { queryClient } from "@sps/ecommerce/models/order/sdk/client";
import {
  clientHost,
  route as orders,
  type IModel as IOrder,
} from "@sps/ecommerce/models/order/sdk/model";
import { route as products } from "@sps/ecommerce/models/product/sdk/model";
import { route as ordersToProducts } from "@sps/ecommerce/relations/orders-to-products/sdk/model";
import { route as productsToFileStorageModuleFiles } from "@sps/ecommerce/relations/products-to-file-storage-module-files/sdk/model";
import { Button } from "@sps/shared-ui-shadcn";

// Jest loads both halves of the Next.js variant registry.
jest.mock("server-only", () => ({}));

const order = {
  id: "6eed945f-0860-4bdb-a451-442bba29629e",
  type: "cart",
  status: "new",
} as IOrder;
const pencil = {
  id: "cb5f343e-61d9-4c45-87b8-8d5d9ba4f4d4",
  title: { en: "Graphite pencil" },
  slug: "pencil",
};
const notebook = {
  id: "dc05a904-2f21-43a6-a8f7-b920e96ab962",
  title: { en: "Pocket notebook" },
  slug: "notebook",
};
const usd = { id: "1348e239-961f-4451-b96b-eb72d83c5e46", symbol: "$" };
const eur = { id: "b642378a-25eb-448a-8be3-84a4faa95800", symbol: "€" };
type CartProps = Extract<IComponentProps, { variant: "cart-default" }>;
const lines = [
  {
    id: "bccf00e8-dbb8-4305-99ad-57115e82adae",
    orderId: order.id,
    productId: pencil.id,
    quantity: 2,
    total: [
      { total: 20, billingModuleCurrency: usd },
      { total: 18, billingModuleCurrency: eur },
    ],
  },
  {
    id: "56f44f14-6c8d-4c23-9ce2-85a36b5f9915",
    orderId: order.id,
    productId: notebook.id,
    quantity: 3,
    total: [
      { total: 45, billingModuleCurrency: usd },
      { total: 39, billingModuleCurrency: eur },
    ],
  },
] as NonNullable<CartProps["ordersToProducts"]>;

function serve(access: "buyer" | "order-reader") {
  const denied: string[] = [];
  const ordersRead = new Set<string>();
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
    const { origin, pathname, searchParams } = new URL(String(input));
    const reply = (data: unknown) => new Response(JSON.stringify({ data }));
    const filter = (column: string) =>
      searchParams.get("filters[and][0][column]") === column &&
      searchParams.get("filters[and][0][method]") === "eq"
        ? searchParams.get("filters[and][0][value]")
        : null;
    if (
      origin === new URL(clientHost).origin &&
      (options?.method ?? "GET") === "GET"
    ) {
      if (pathname === products)
        return reply(
          [pencil, notebook].filter(({ id }) => id === filter("id")),
        );
      if (pathname === productsToFileStorageModuleFiles) return reply([]);
      if (access === "order-reader") {
        const { total, ...item } = lines[0];
        if (pathname === orders + "/" + order.id) {
          ordersRead.add(order.id);
          return reply(order);
        }
        if (pathname === ordersToProducts && filter("orderId") === order.id)
          return reply([item]);
        if (pathname === ordersToProducts + "/" + item.id + "/total")
          return reply(total);
      }
    }
    denied.push(pathname);
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
    });
  });
  return { denied, ordersRead };
}

afterEach(() => {
  cleanup();
  queryClient.clear();
  jest.restoreAllMocks();
});

function BuyerCart() {
  const [currency, setCurrency] = useState<string>();
  return (
    <Order
      isServer={false}
      language="en"
      variant="cart-default"
      dataSource="props"
      data={order}
      ordersToProducts={lines}
      billingModuleCurrencyId={currency}
    >
      <Button onClick={() => setCurrency(eur.id)}>Show prices in euros</Button>
    </Order>
  );
}

async function card(name: string) {
  const link = await screen.findByRole("link", { name });
  const row = link.closest<HTMLElement>('[data-relation="orders-to-products"]');
  if (!row) throw new Error("Missing order for " + name);
  return within(row);
}

it("shows each owned item once and switches both prices without requesting private order data", async () => {
  const { denied } = serve("buyer");
  render(<BuyerCart />);
  const first = await card("Graphite pencil");
  const second = await card("Pocket notebook");
  expect(screen.getAllByRole("article")).toHaveLength(2);
  expect(screen.getAllByRole("button", { name: "Show prices in euros" })).toHaveLength(1);
  for (const [product, line] of [[pencil, lines[0]], [notebook, lines[1]]] as const) {
    const link = screen.getByRole("link", { name: product.title.en });
    const row = link.closest('[data-relation="orders-to-products"][data-variant="cart-default"]');
    expect(row?.getAttribute("data-id")).toBe(line.id);
    expect(row?.closest('[data-model="order"]')?.getAttribute("data-id")).toBe(order.id);
  }
  expect(first.getByText("Order #" + order.id)).toBeTruthy();
  expect(first.getByText("Quantity: 2")).toBeTruthy();
  expect(first.getByText("20 $")).toBeTruthy();
  expect(first.getByText("18 €")).toBeTruthy();
  expect(second.getByText("Quantity: 3")).toBeTruthy();
  expect(second.getByText("45 $")).toBeTruthy();
  expect(second.getByText("39 €")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Show prices in euros" }));
  expect(screen.queryAllByText(/\$/)).toHaveLength(0);
  expect(screen.getByText("Quantity: 2").closest('[data-relation="orders-to-products"]')?.getAttribute("data-available")).toBe("true");
  expect(screen.getByText("18 €")).toBeTruthy();
  expect(screen.getByText("39 €")).toBeTruthy();
  expect(denied).toEqual([]);
});

it("loads the requested order, its line and its prices for a standalone reader", async () => {
  const { denied, ordersRead } = serve("order-reader");
  render(
    <Order
      isServer={false}
      language="en"
      variant="cart-default"
      data={{ id: order.id } as IOrder}
    />,
  );
  const row = await card("Graphite pencil");
  expect(row.getByText("Order #" + order.id)).toBeTruthy();
  expect(row.getByText("Quantity: 2")).toBeTruthy();
  expect(row.getByText("20 $")).toBeTruthy();
  expect(row.getByText("18 €")).toBeTruthy();
  expect(ordersRead).toContain(order.id);
  expect(denied).toEqual([]);
});
