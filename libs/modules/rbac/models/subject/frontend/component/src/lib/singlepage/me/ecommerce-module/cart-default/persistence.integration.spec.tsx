/**
 * @jest-environment jsdom
 *
 * BDD Suite: closing a shopper's cart during quantity changes (#414).
 * Given: a shopper has a chair priced at 100 RUB in their cart.
 * When: they change the quantity and dismiss checkout while a save is pending.
 * Then: the cart waits, returns focus and reopens with the last saved quantity.
 * A late response cannot close or change another shopper's cart.
 */
import "@testing-library/jest-dom";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  act,
  waitFor,
} from "@testing-library/react";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import {
  queryClient,
  persistAuthenticationTokens,
  clearAuthenticationTokens,
} from "@sps/rbac/models/subject/sdk/client";
import {
  clientHost,
  route,
  ecommerceCartSelectionSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { globalActionsStore } from "@sps/shared-frontend-client-store";

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("next/navigation", () => ({
  useRouter: () => ({}),
  usePathname: () => "/en/ecommerce",
  useSearchParams: () => new URLSearchParams(),
}));

const currency = {
  id: crypto.randomUUID(),
  slug: "rub",
  symbol: "₽",
  title: "Ruble",
  precision: 2,
};
const offer = {
  id: crypto.randomUUID(),
  productId: crypto.randomUUID(),
  storeId: crypto.randomUUID(),
  variant: "default",
  store: { title: { en: "Store" } },
};
function quote(quantity: number) {
  return {
    offerId: offer.id,
    productId: offer.productId,
    storeId: offer.storeId,
    currencyId: currency.id,
    currencyIds: [currency.id],
    quantity,
    version: "terms",
    amount: String(quantity * 100),
    issues: [],
    availableQuantity: 5,
    serviceOptions: [],
    charges: [
      {
        offerId: offer.id,
        role: "product",
        quantity,
        amount: String(quantity * 100),
      },
    ],
  };
}

function json(data: unknown) {
  return new Response(JSON.stringify({ data }));
}

// The only data boundary is HTTP. Each shopper has an independent revision.
// A held request commits only what the real selection editor sent.
function signIn(quantity = 1, { missing = false } = {}) {
  const subject = { id: crypto.randomUUID(), authenticated: true };
  const claims = btoa(
    JSON.stringify({ subject, exp: Math.floor(Date.now() / 1000) + 600 }),
  ).replace(/=+$/, "");
  const jwt = "test." + claims + ".fixture";
  const buyer = route + "/" + subject.id;
  const orders = buyer + "/ecommerce-module/orders";
  const orderId = crypto.randomUUID();
  const lineId = crypto.randomUUID();
  let selectionUpdatedAt = "2026-11-17T00:00:00.000Z";
  let sessionStatus: number | undefined;
  const submitted: number[] = [];
  const pending: ((ok: boolean) => void)[] = [];
  function order() {
    return {
      id: orderId,
      cartDetails: {
        maxLineQuantity: 5,
        lines: [
          {
            id: lineId,
            offerId: offer.id,
            productId: offer.productId,
            quantity,
            quoteVersion: "terms",
            selectionUpdatedAt,
            product: {
              id: offer.productId,
              slug: "chair",
              title: { en: "Chair" },
              kind: "physical",
            },
          },
        ],
        billingModuleCurrencyId: currency.id,
        availableCurrencyIds: [currency.id],
        offerQuotes: [quote(quantity)],
        offers: [offer],
        totals: [{ billingModuleCurrency: currency, total: quantity * 100 }],
        unpriced: [],
      },
    };
  }
  jest.mocked(globalThis.fetch).mockImplementation(async (input, options) => {
    const { origin, pathname } = new URL(String(input));
    const method = options?.method ?? "GET";
    if (origin !== new URL(clientHost).origin)
      throw new Error("Unexpected API origin");
    if (
      pathname.startsWith(route) &&
      new Headers(options?.headers).get("Authorization") !== "Bearer " + jwt
    )
      return new Response(null, { status: 401 });
    if (method === "GET") {
      if (pathname === route + "/authentication/me") {
        const response = missing
          ? new Response(JSON.stringify({ error: "Subject not found" }), {
              status: 404,
            })
          : json(subject);
        sessionStatus = response.status;
        return response;
      }
      if (pathname === orders + "/" + orderId + "/wallet-options")
        return json({ wallets: [] });
      if (pathname === orders + "/quantity") return json(quantity);
      if (pathname === orders) return json(quantity ? [order()] : []);
      if (pathname === "/api/billing/currencies") return json([currency]);
      if (
        pathname === buyer + "/identities" ||
        pathname === "/api/ecommerce/products-to-file-storage-module-files"
      )
        return json([]);
    }
    if (method === "POST") {
      if (
        pathname ===
        "/api/ecommerce/stores-to-products/" + offer.id + "/quote"
      )
        return json(quote(JSON.parse(String(options?.body)).quantity));
      if (
        pathname === orders + "/" + orderId + "/selection" &&
        options?.body instanceof FormData
      ) {
        const data = ecommerceCartSelectionSchema.parse(
          JSON.parse(String(options.body.get("data"))),
        );
        const [item] = data.selections;
        submitted.push(item.quantity);
        if (
          data.action !== "save" ||
          data.lineId !== lineId ||
          item.offerId !== offer.id ||
          item.currencyId !== currency.id ||
          data.expectedSelectionUpdatedAt !== selectionUpdatedAt
        )
          return new Response(null, { status: 409 });
        const accepted = await new Promise<boolean>((resolve) =>
          pending.push(resolve),
        );
        if (!accepted) throw new TypeError("Network unavailable");
        quantity = item.quantity;
        selectionUpdatedAt = new Date(
          Date.parse(selectionUpdatedAt) + 1000,
        ).toISOString();
        return json({
          applied: true,
          orderIds: [orderId],
          quotes: [quote(quantity)],
          selectionUpdatedAt,
        });
      }
    }
    throw new Error("Unexpected request " + method + " " + pathname);
  });
  persistAuthenticationTokens({
    jwt,
    sessionId: subject.id.replaceAll("-", "").slice(0, 24),
  });
  return {
    get sessionStatus() {
      return sessionStatus;
    },
    submitted,
    async respond(ok = true) {
      const reply = pending.shift();
      if (!reply) throw new Error("No pending cart update");
      await act(async () => {
        reply(ok);
      });
      await advance();
    },
  };
}

function mount() {
  render(
    <Subject
      isServer={false}
      variant="me-ecommerce-module-cart-default"
      language="en"
    />,
  );
}

async function advance() {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1000);
  });
}

function button(name: string) {
  return screen.getByRole("button", { name });
}

function change(value: string) {
  fireEvent.change(screen.getByRole("spinbutton", { name: "Quantity" }), {
    target: { value },
  });
}

async function open(quantity: number) {
  const trigger = await screen.findByRole("button", { name: "Open cart" });
  await waitFor(() => expect(trigger).toHaveTextContent(String(quantity)));
  fireEvent.click(trigger);
  const field = await screen.findByRole("spinbutton", { name: "Quantity" });
  expect(field).toHaveValue(quantity);
  expect(screen.getByRole("link", { name: "Chair" })).toBeVisible();
  expect(screen.getAllByText(quantity * 100 + " ₽")[0]).toBeVisible();
  return trigger;
}

function close(dismiss = "button") {
  const action = button("Close cart");
  action.focus();
  if (dismiss === "Escape") fireEvent.keyDown(action, { key: "Escape" });
  else fireEvent.click(action);
  return action;
}

function saving() {
  expect(screen.getByRole("dialog", { name: "Cart" })).toBeVisible();
  expect(screen.getByText("Saving changes…")).toHaveAttribute("role", "status");
}

async function closed(trigger: HTMLElement) {
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(trigger).toHaveFocus());
}

beforeEach(() => {
  jest.useFakeTimers();
  jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("No active session"));
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  clearAuthenticationTokens();
  globalActionsStore.getState().reset();
  localStorage.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it("hides checkout without a session and when the next session has no known shopper", async () => {
  mount();
  await advance();
  expect(screen.queryByRole("button", { name: "Open cart" })).toBeNull();
  act(() => {
    signIn();
  });
  const button = await screen.findByRole("button", { name: "Open cart" });
  await waitFor(() => expect(button).toHaveTextContent("1"));
  let unknown!: ReturnType<typeof signIn>;
  act(() => {
    unknown = signIn(1, { missing: true });
  });
  await waitFor(() => expect(unknown.sessionStatus).toBe(404));
  await advance();
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Open cart" })).toBeNull(),
  );
});

it("opens the empty checkout without a zero badge", async () => {
  signIn(0);
  mount();
  const trigger = await screen.findByRole("button", { name: "Open cart" });
  fireEvent.click(trigger);
  expect(await screen.findByText("Your cart is empty.")).toBeVisible();
  close();
  await closed(trigger);
  expect(trigger).not.toHaveTextContent("0");
});

it.each(["button", "Escape"])(
  "waits for the last edit before dismissing via %s and restoring focus",
  async (dismiss) => {
    const cart = signIn();
    mount();
    const trigger = await open(1);
    change("2");
    const action = close(dismiss);
    saving();
    expect(action).toHaveFocus();
    await advance();
    expect(cart.submitted).toEqual([2]);
    saving();
    await cart.respond();
    await closed(trigger);
    await open(2);
    expect(cart.submitted).toEqual([2]);
  },
);

it("waits for both edits and reopens with the latest saved quantity", async () => {
  const cart = signIn();
  mount();
  const trigger = await open(1);
  change("2");
  await advance();
  expect(cart.submitted).toEqual([2]);
  change("3");
  close();
  await advance();
  saving();
  expect(cart.submitted).toEqual([2]);
  await cart.respond();
  expect(cart.submitted).toEqual([2, 3]);
  saving();
  await cart.respond();
  await closed(trigger);
  await open(3);
  expect(cart.submitted).toEqual([2, 3]);
});

it("discards an invalid quantity without sending an edit", async () => {
  const cart = signIn();
  mount();
  const trigger = await open(1);
  change("");
  close();
  await closed(trigger);
  await advance();
  await open(1);
  expect(cart.submitted).toEqual([]);
});

it("closes after a rejected edit without retrying and shows the previous quantity", async () => {
  const cart = signIn();
  mount();
  const trigger = await open(1);
  change("2");
  close();
  await advance();
  saving();
  await cart.respond(false);
  await closed(trigger);
  await open(1);
  await advance();
  expect(cart.submitted).toEqual([2]);
});

it("keeps the new shopper's cart independent of a late response for the previous shopper", async () => {
  const first = signIn();
  mount();
  await open(1);
  change("2");
  close();
  await advance();
  saving();
  act(() => {
    signIn(3);
  });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  const trigger = await open(3);
  await first.respond();
  expect(screen.getByRole("spinbutton", { name: "Quantity" })).toHaveValue(3);
  close();
  await closed(trigger);
});
