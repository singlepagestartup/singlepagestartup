/** @jest-environment jsdom */

import { fireEvent, render, screen } from "@testing-library/react";
import { Component as Orders } from "./client";
import { Component as Order } from "../../detail/customer-default/client";

jest.mock("@sps/ecommerce/models/product/frontend/component", () => ({
  Component: (props: {
    variant: string;
    data: { title: { und: string } };
    quantity: number;
  }) => {
    if (props.variant !== "customer-order-line")
      throw Error("Unexpected product variant");
    return (
      <div>
        {props.data.title.und}
        <span>Qty {props.quantity}</span>
      </div>
    );
  },
}));
jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("../../../../../authentication/me-default/client", () => ({
  __esModule: true,
  default: ({ children }: any) =>
    children({ data: { id: "buyer" }, authenticated: mockAuthenticated }),
}));
let mockAuthenticated = true;
const mockRead = jest.fn();
const mockOpen = jest.fn();
const mockSupport = jest.fn(() => ({
  mutate: mockOpen,
  data: undefined as { chatId: string; threadId: string } | undefined,
}));
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    ecommerceModuleOrderList: (input: unknown) => mockRead(input),
    ecommerceModuleOrderSupport: () => mockSupport(),
    ecommerceModuleStoreFindByIdOrderFindByIdPaymentFind: () => ({ data: [] }),
    ecommerceModuleOrderFindByIdPaymentFind: () => ({
      data: [],
      isPending: false,
    }),
    billingModuleWalletFind: () => ({ data: undefined, isPending: false }),
  },
}));
jest.mock("@sps/shared-ui-shadcn", () => ({
  Button: ({ variant, ...props }: any) => <button {...props} />,
}));

const sample = {
  id: "order-one",
  createdAt: new Date("2026-11-25T12:00:00Z"),
  status: "delivering",
  customerDetails: {
    workState: "awaiting-result",
    lines: [
      {
        id: "line",
        productId: "product",
        title: { und: "Original title" },
        quantity: 2,
      },
    ],
    discussion: { chatId: "chat-id", threadId: "thread-id" },
  },
};

it("paginates the current buyer's history and keeps the lookahead off the page", () => {
  mockRead.mockImplementation(({ params }) => ({
    data: params.offset
      ? [{ ...sample, id: "last-page" }]
      : Array.from({ length: 21 }, (_, i) => ({ ...sample, id: "order-" + i })),
  }));
  render(
    <Orders
      isServer={false}
      language="en"
      variant="me-ecommerce-module-order-list-customer-default"
    />,
  );
  expect(screen.getAllByRole("link")).toHaveLength(20);
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(mockRead).toHaveBeenLastCalledWith(
    expect.objectContaining({
      id: "buyer",
      params: expect.objectContaining({
        offset: 20,
        limit: 21,
        includeCustomerDetails: true,
        filters: { and: [{ column: "type", method: "eq", value: "history" }] },
      }),
    }),
  );
  expect(screen.getByRole("link").getAttribute("href")).toBe(
    "/en/rbac/subjects/orders/last-page",
  );
  expect(
    (screen.getByRole("button", { name: "Next" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Previous" }));
  expect(screen.getAllByRole("link")).toHaveLength(20);
});

it("uses the exact order and thread, including historical titles and fulfillment status", () => {
  const renderDiscussion = jest.fn(() => <div>Existing discussion</div>);
  const props = {
    isServer: false,
    language: "en",
    variant: "me-ecommerce-module-order-detail-customer-default",
    ecommerceModuleOrderId: sample.id,
    renderDiscussion,
  } as const;
  mockRead.mockReturnValue({ data: [sample] });
  const view = render(<Order {...props} />);
  expect(mockRead).toHaveBeenLastCalledWith(
    expect.objectContaining({
      id: "buyer",
      params: {
        includeCustomerDetails: true,
        includePurchaseDetails: true,
        limit: 1,
        filters: {
          and: [
            { column: "type", method: "eq", value: "history" },
            { column: "id", method: "eq", value: sample.id },
          ],
        },
      },
    }),
  );
  expect(screen.getByText("Original title")).toBeTruthy();
  expect(screen.getByText("Qty 2")).toBeTruthy();
  expect(screen.getByText("Preparing the result")).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Open in chats" })).toBeNull();
  expect(screen.queryByRole("link", { name: "All orders" })).toBeNull();
  expect(
    screen.queryByRole("heading", { name: "Order discussion" }),
  ).toBeNull();
  expect(renderDiscussion).toHaveBeenCalledWith(
    sample.customerDetails.discussion,
  );
  mockRead.mockReturnValue({
    data: [
      {
        ...sample,
        status: "canceled",
        customerDetails: {
          ...sample.customerDetails,
          workState: "awaiting-payment",
        },
      },
    ],
  });
  view.rerender(<Order {...props} />);
  expect(screen.getByText("Canceled")).toBeTruthy();
  expect(screen.queryByText("Awaiting payment")).toBeNull();
  mockRead.mockReturnValue({
    data: [{ ...sample, customerDetails: { lines: [] } }],
  });
  view.rerender(<Order {...props} />);
  expect(
    screen.getByText("There is no discussion for this order."),
  ).toBeTruthy();
  expect(screen.queryByText("Existing discussion")).toBeNull();
  view.rerender(<Order {...props} ecommerceModuleOrderId="unavailable" />);
  expect(screen.getByText("Order unavailable.")).toBeTruthy();
  expect(screen.queryByText("Original title")).toBeNull();
});

it("presents a paid subscription and opens seller support only on request", () => {
  const order = {
    ...sample,
    subscriptionPeriodInvoiceId: "invoice",
    subscriptionPeriodEndsAt: new Date("2027-01-14T19:27:27Z"),
    purchaseDetails: { canCancelSubscriptionRenewal: true },
    customerDetails: {
      lines: sample.customerDetails.lines,
      canOpenOrderSupport: true,
    },
  };
  mockRead.mockReturnValue({ data: [order] });
  const renderDiscussion = jest.fn(() => <div>Support thread</div>);
  const props = {
    isServer: false,
    language: "ru",
    variant: "me-ecommerce-module-order-detail-customer-default",
    ecommerceModuleOrderId: order.id,
    renderDiscussion,
  } as const;
  const view = render(<Order {...props} />);
  expect(screen.getByText("Подписка оплачена")).toBeTruthy();
  expect(screen.queryByText("В пути")).toBeNull();
  expect(
    screen.getByRole("button", { name: "Отключить автопродление" }),
  ).toBeTruthy();
  expect(mockOpen).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Написать продавцу" }));
  expect(mockOpen).toHaveBeenCalledWith({ id: "buyer", orderId: order.id });
  const discussion = { chatId: "seller", threadId: "support" };
  mockRead.mockReturnValue({
    data: [
      {
        ...order,
        status: "requested_cancelation",
        purchaseDetails: {},
        customerDetails: { ...order.customerDetails, discussion },
      },
    ],
  });
  view.rerender(<Order {...props} />);
  expect(screen.getByText("Продление отключено")).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Отключить автопродление" }),
  ).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Написать продавцу" }),
  ).toBeNull();
  expect(renderDiscussion).toHaveBeenCalledWith(discussion);
});

it("retains the last page on transient errors, clears restricted data, and offers sign-in for guests without orders", () => {
  const props = {
    isServer: false,
    language: "en",
    variant: "me-ecommerce-module-order-list-customer-default",
  } as const;
  mockRead.mockReturnValue({
    data: [sample],
    isError: true,
    error: { status: 503 },
  });
  const view = render(<Orders {...props} />);
  expect(screen.getByText("Original title")).toBeTruthy();
  mockRead.mockReturnValue({
    data: [sample],
    isError: true,
    error: { status: 403 },
  });
  view.rerender(<Orders {...props} />);
  expect(screen.queryByText("Original title")).toBeNull();
  mockAuthenticated = false;
  mockRead.mockReturnValue({ data: [] });
  view.rerender(<Orders {...props} />);
  expect(
    screen
      .getByRole("link", { name: "Sign in to your account" })
      .getAttribute("href"),
  ).toBe("/en/rbac/subject/authentication/email-and-password");
  mockRead.mockReturnValue({ data: [sample] });
  view.rerender(<Orders {...props} />);
  expect(screen.getByText("Original title")).toBeTruthy();
  mockAuthenticated = true;
});

it.each([
  ["ru", "С кошелька"],
  ["en", "Wallet payment"],
])("labels a wallet-funded order in %s", (language, label) => {
  mockRead.mockReturnValue({
    data: [
      {
        ...sample,
        customerDetails: {
          ...sample.customerDetails,
          checkout: { paymentProvider: "wallet" },
        },
      },
    ],
  });
  render(
    <Order
      isServer={false}
      language={language}
      variant="me-ecommerce-module-order-detail-customer-default"
      ecommerceModuleOrderId={sample.id}
      renderDiscussion={() => null}
    />,
  );
  expect(screen.getByText(label)).toBeTruthy();
  expect(screen.queryByText("wallet")).toBeNull();
});

it("shows the buyer's saved checkout and receipt on the detail only", () => {
  const order = {
    ...sample,
    comment: "Ring the bell",
    customerDetails: {
      ...sample.customerDetails,
      checkout: {
        email: "buyer@example.test",
        paymentProvider: "dummy",
        paidAt: "2026-11-26T12:00:00Z",
        total: { amount: 25, symbol: "₽", precision: 2 },
        receipts: [{ id: "receipt-id" }],
        delivery: [
          { method: "Courier", address: "Example street 1" },
          { kind: "digital" },
        ],
      },
    },
  };
  mockRead.mockReturnValue({ data: [order] });
  const detail = render(
    <Order
      isServer={false}
      language="en"
      variant="me-ecommerce-module-order-detail-customer-default"
      ecommerceModuleOrderId={order.id}
      renderDiscussion={() => null}
    />,
  );
  expect(screen.getByText("buyer@example.test")).toBeTruthy();
  expect(screen.getByText("Test payment")).toBeTruthy();
  expect(screen.getByText("25 ₽", { exact: false })).toBeTruthy();
  expect(screen.getByText(/Example street 1/)).toBeTruthy();
  expect(screen.getByText("File in the order chat")).toBeTruthy();
  expect(screen.getByText("Ring the bell")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Download receipt" })).toBeTruthy();
  detail.unmount();
  render(
    <Orders
      isServer={false}
      language="en"
      variant="me-ecommerce-module-order-list-customer-default"
    />,
  );
  expect(screen.queryByText("buyer@example.test")).toBeNull();
  expect(screen.queryByRole("button", { name: "Download receipt" })).toBeNull();
});

it("links a compact order summary to the full details without nesting product links", () => {
  mockRead.mockReturnValue({
    data: [
      {
        ...sample,
        customerDetails: {
          ...sample.customerDetails,
          lines: [
            {
              ...sample.customerDetails.lines[0],
              title: { en: "Notebook", ru: "Блокнот" },
            },
            {
              id: "extra",
              productId: "extra",
              title: { ru: "Ручка" },
              quantity: 1,
            },
          ],
        },
      },
    ],
  });
  render(
    <Orders
      isServer={false}
      language="ru"
      variant="me-ecommerce-module-order-list-customer-default"
    />,
  );
  const row = screen.getByRole("link", {
    name: /Заказ №order-on.*Блокнот и ещё 1.*Нет данных/,
  });
  expect(row.getAttribute("href")).toBe("/ru/rbac/subjects/orders/order-one");
  expect(row.closest("article")?.getAttribute("data-id")).toBe("order-one");
  expect(screen.queryByText("Ручка")).toBeNull();
  expect(screen.queryByText("Qty 2")).toBeNull();
});

it("shows the saved total in the list without recomputing it from historical items", () => {
  mockRead.mockReturnValue({
    data: [
      {
        ...sample,
        customerDetails: {
          ...sample.customerDetails,
          checkout: {
            total: {
              amount: 1,
              exactAmount: "1.000000000000001",
              symbol: "USD",
            },
          },
        },
      },
    ],
  });
  render(
    <Orders
      isServer={false}
      language="en"
      variant="me-ecommerce-module-order-list-customer-default"
    />,
  );
  expect(screen.getAllByText("Order total")).toHaveLength(1);
  expect(screen.getByText("1.000000000000001 USD")).toBeTruthy();
});
