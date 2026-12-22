/**
 * @jest-environment jsdom
 *
 * BDD Scenario: a buyer views the Subject order widget (#349).
 * Given: a visitor has no active Subject. Two buyers have separate orders;
 * the first has two cart orders of different statuses and an order in history.
 * When: the visitor opens the widget and switches between the buyers' sessions.
 * Then: the visitor without a session sees no orders, and each buyer sees only
 * their cart products with the correct order, quantity and totals. The first
 * buyer's cards disappear while the next buyer's order request is pending.
 * HTTP responses and session tokens are controlled in this integration test.
 */
import "@testing-library/jest-dom";
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { Component as Widget } from "@sps/rbac/models/widget/frontend/component";
import { type IModel as IWidget } from "@sps/rbac/models/widget/sdk/model";
import {
  clearAuthenticationTokens,
  persistAuthenticationTokens,
  queryClient,
} from "@sps/rbac/models/subject/sdk/client";
import {
  clientHost,
  route as subjects,
} from "@sps/rbac/models/subject/sdk/model";
import { route as ecommerceModuleProducts } from "@sps/ecommerce/models/product/sdk/model";
import { route as ecommerceModuleProductsToFileStorageModuleFiles } from "@sps/ecommerce/relations/products-to-file-storage-module-files/sdk/model";
import { globalActionsStore } from "@sps/shared-frontend-client-store";

// Jest loads both halves of the Next.js variant registry.
jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("next/navigation", () => ({
  useRouter: () => ({}),
  usePathname: () => "/en/orders",
  useSearchParams: () => new URLSearchParams(),
}));

const currency = { id: crypto.randomUUID(), symbol: "₽", slug: "rub" };

function order(
  type: "cart" | "history",
  status: "new" | "paid",
  items: [name: string, quantity: number, total: number][],
) {
  const data = { id: crypto.randomUUID(), type, status };
  const products = items.map(([name]) => ({
    id: crypto.randomUUID(),
    slug: name.toLowerCase().replaceAll(" ", "-"),
    title: { en: name },
  }));
  const lines = items.map(([, quantity, total], index) => ({
    id: crypto.randomUUID(),
    orderId: data.id,
    productId: products[index].id,
    quantity,
    total: [{ total, billingModuleCurrency: currency }],
  }));
  return { data, products, lines };
}

function buyer(orders: ReturnType<typeof order>[]) {
  const subject = { id: crypto.randomUUID(), authenticated: true };
  const claims = btoa(
    JSON.stringify({ subject, exp: Math.floor(Date.now() / 1000) + 600 }),
  ).replace(/=+$/, "");
  return { subject, jwt: `test.${claims}.fixture`, orders };
}

function signIn(session: ReturnType<typeof buyer>) {
  act(() => {
    persistAuthenticationTokens({
      jwt: session.jwt,
      sessionId: session.subject.id.replaceAll("-", "").slice(0, 24),
    });
  });
}

function filtered<T extends Record<string, unknown>>(
  rows: T[],
  params: URLSearchParams,
) {
  for (let index = 0; ; index++) {
    const prefix = `filters[and][${index}]`;
    const column = params.get(`${prefix}[column]`);
    if (!column) return rows;
    if (params.get(`${prefix}[method]`) !== "eq") {
      throw new Error("Unsupported fixture filter for " + column);
    }
    rows = rows.filter((row) => row[column] === params.get(`${prefix}[value]`));
  }
}

function serve(
  first: ReturnType<typeof buyer>,
  second: ReturnType<typeof buyer>,
) {
  const buyers = [first, second];
  const unexpected: string[] = [];
  let secondOrdersPending = false;
  let releaseSecondOrders!: () => void;
  const secondOrders = new Promise<void>((resolve) => {
    releaseSecondOrders = resolve;
  });
  const products = buyers.flatMap((buyer) =>
    buyer.orders.flatMap((order) => order.products),
  );
  const json = (data: unknown) => new Response(JSON.stringify({ data }));
  const forbidden = () =>
    new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 });
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
    const { origin, pathname, searchParams } = new URL(String(input));
    const method = options?.method ?? "GET";
    const buyer = buyers.find(
      (buyer) =>
        new Headers(options?.headers).get("Authorization") ===
        `Bearer ${buyer.jwt}`,
    );
    if (buyer && origin === new URL(clientHost).origin && method === "GET") {
      const owner = `${subjects}/${buyer.subject.id}/ecommerce-module`;
      const mismatchedOwner = buyers.some((other) => {
        const otherPath = `${subjects}/${other.subject.id}/ecommerce-module`;
        return (
          other !== buyer &&
          (pathname === `${otherPath}/orders` ||
            pathname === `${otherPath}/orders-to-products`)
        );
      });
      // A refetch for the old Subject during account switching must be denied.
      if (mismatchedOwner) return forbidden();
      if (pathname === `${subjects}/authentication/me`)
        return json(buyer.subject);
      if (pathname === `${owner}/orders`) {
        if (buyer === second) {
          secondOrdersPending = true;
          await secondOrders;
        }
        const orders = buyer.orders.map((order) => order.data);
        // The unfiltered Subject endpoint defaults to active cart orders.
        return json(
          searchParams.has("filters[and][0][column]")
            ? filtered(orders, searchParams)
            : orders.filter(
                (order) => order.type === "cart" && order.status === "new",
              ),
        );
      }
      if (pathname === `${owner}/orders-to-products`) {
        return json(
          filtered(
            buyer.orders.flatMap((order) => order.lines),
            searchParams,
          ),
        );
      }
      if (pathname === ecommerceModuleProducts)
        return json(filtered(products, searchParams));
      if (pathname === ecommerceModuleProductsToFileStorageModuleFiles)
        return json([]);
    }
    unexpected.push(`${method} ${pathname}`);
    return forbidden();
  });
  return {
    unexpected,
    get secondOrdersPending() {
      return secondOrdersPending;
    },
    releaseSecondOrders,
  };
}

const orderSelector = '[data-module="ecommerce"][data-model="order"]';
const productSelector = `${orderSelector} [data-module="ecommerce"][data-model="product"]`;

function checkVisibleList(orderIds: string[], productNames: string[]) {
  const orderNumbers = screen
    .queryAllByRole("heading", { name: /^Order #/ })
    .map((heading) => heading.textContent);
  expect([...new Set(orderNumbers)].sort()).toEqual(
    orderIds.map((id) => `Order #${id}`).sort(),
  );
  const products = screen
    .queryAllByRole("heading")
    .filter((heading) => heading.closest(productSelector));
  expect(products.map((heading) => heading.textContent).sort()).toEqual(
    [...productNames].sort(),
  );
  expect(
    screen
      .queryAllByText(/^Quantity: /)
      .filter((label) => label.closest(orderSelector)),
  ).toHaveLength(productNames.length);
}

async function checkLine(
  name: string,
  orderId: string,
  quantity: number,
  total: number,
) {
  const link = await screen.findByRole("link", { name });
  expect(link).toBeVisible();
  expect(link.closest(orderSelector)?.getAttribute("data-id")).toBe(orderId);
  const card = link.closest<HTMLElement>(
    '[data-module="ecommerce"][data-relation="orders-to-products"]',
  );
  if (!card) throw new Error("Missing order card for " + name);
  expect(
    within(card).getByRole("heading", { name: `Order #${orderId}` }),
  ).toBeVisible();
  expect(within(card).getByText(`Quantity: ${quantity}`)).toBeVisible();
  expect(within(card).getByText(`${total} ₽`)).toBeVisible();
}

afterEach(() => {
  cleanup();
  queryClient.clear();
  clearAuthenticationTokens();
  globalActionsStore.getState().reset();
  localStorage.clear();
  jest.restoreAllMocks();
});

it("shows no orders without a session and groups cart items under the current buyer's orders", async () => {
  const open = order("cart", "new", [
    ["Pencil", 2, 20],
    ["Notebook", 3, 45],
  ]);
  const paid = order("cart", "paid", [["Desk lamp", 1, 150]]);
  const history = order("history", "paid", [["Old journal", 1, 80]]);
  const otherCart = order("cart", "new", [["Chair", 4, 560]]);
  const first = buyer([open, paid, history]);
  const second = buyer([otherCart]);
  const transport = serve(first, second);
  const widget: IWidget = {
    id: crypto.randomUUID(),
    variant: "subject-ecommerce-order",
    title: { en: "Orders", ru: "Заказы" },
    subtitle: {},
    description: {},
    className: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    adminTitle: "Orders",
    slug: "orders",
  };
  const widgetView = (
    <Widget
      data={widget}
      dataSource="props"
      variant="subject-ecommerce-order"
      isServer={false}
      language="en"
    />
  );

  render(widgetView);
  checkVisibleList([], []);
  expect(transport.unexpected).toEqual([]);

  signIn(first);
  await checkLine("Pencil", open.data.id, 2, 20);
  await checkLine("Notebook", open.data.id, 3, 45);
  await checkLine("Desk lamp", paid.data.id, 1, 150);
  checkVisibleList(
    [open.data.id, paid.data.id],
    ["Pencil", "Notebook", "Desk lamp"],
  );

  signIn(second);
  try {
    await waitFor(() => expect(transport.secondOrdersPending).toBe(true));
    checkVisibleList([], []);
  } finally {
    await act(async () => transport.releaseSecondOrders());
  }
  await checkLine("Chair", otherCart.data.id, 4, 560);
  checkVisibleList([otherCart.data.id], ["Chair"]);
  expect(transport.unexpected).toEqual([]);
});
