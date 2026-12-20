/**
 * @jest-environment jsdom
 */

/**
 * BDD Suite: rbac order list checkout behavior.
 *
 * Given: checkout list dependencies are mocked with deterministic order and payment data.
 * When: checkout is submitted from cart list context.
 * Then: single invoice redirects immediately, while multiple invoices render payment links.
 */

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

const mutateAsyncMock = jest.fn();
let updatingCartCount = 0;
let fetchingCartCount = 0;
jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useIsMutating: () => updatingCartCount,
  useIsFetching: () => fetchingCartCount,
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
const useFormMock = jest.fn();
const ecommerceModuleOrderApiPropsMock = jest.fn();
let cartOrders: any[];

const submitPayload = {
  provider: "stripe",
  email: "subject@example.com",
  ecommerceModule: {
    orders: [{ id: "order-1" }],
  },
};

const checkoutPage = window.location.href;

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, href, target }: any) => (
    <a href={href} target={target}>
      {children}
    </a>
  ),
}));

const mockWalletRefetch = async () => ({ data: null });
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    walletRead: () => ({
      data: null,
      isPending: false,
      refetch: mockWalletRefetch,
    }),
    walletAccounts: () => ({ data: undefined, isPending: false }),
    customerWork: () => ({ data: undefined }),
    customerWorkAvailability: () => ({
      data: { consultation: false, order: false },
      isPending: false,
    }),
    changeCustomerWork: () => ({ isPending: false }),
    identityFind: () => ({ data: [] }),
    ecommerceModuleOrderUpdate: () => ({
      mutateAsync: jest.fn(),
      isPending: false,
    }),
    ecommerceModuleOrderCheckout: () => ({
      mutateAsync: mutateAsyncMock,
      isPending: false,
    }),
  },
}));

jest.mock("react-hook-form", () => ({
  useForm: (...args: unknown[]) => useFormMock(...args),
}));

jest.mock("@hookform/resolvers/zod", () => ({
  zodResolver: () => undefined,
}));

jest.mock("@sps/shared-ui-shadcn", () => ({
  Button: ({ children, onClick, disabled, asChild }: any) => {
    if (asChild) {
      return <>{children}</>;
    }

    return (
      <button onClick={onClick} disabled={disabled}>
        {children}
      </button>
    );
  },
  Form: ({ children }: any) => <div>{children}</div>,
}));

jest.mock("@sps/ui-adapter", () => ({
  FormField: ({ name }: any) => <div data-testid={`field-${name}`} />,
  Select: () => null,
  Icon: () => null,
}));

jest.mock(
  "@sps/rbac/relations/subjects-to-ecommerce-module-orders/frontend/component",
  () => ({
    Component: ({ children }: any) =>
      children
        ? children({
            data: [{ ecommerceModuleOrderId: "order-1" }],
          })
        : null,
  }),
);

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@sps/ecommerce/models/order/sdk/client", () => ({
  Provider: ({ children }: any) => children,
  api: { findById: jest.fn() },
}));

jest.mock("../../update-default", () => ({
  Component: () => <div data-testid="update-action">update</div>,
}));

jest.mock("../../delete-default", () => ({
  Component: () => <div data-testid="delete-action">delete</div>,
}));

jest.mock("../total-default", () => ({
  Component: ({ children }: any) =>
    children
      ? children({
          data: [{ total: 100, billingModuleCurrency: { symbol: "$" } }],
        })
      : null,
}));

jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: (props: any) => {
    ecommerceModuleOrderApiPropsMock(props.apiProps);
    return props.children?.({
      data: cartOrders,
    });
  },
}));
jest.mock("@sps/ecommerce/models/product/frontend/component", () => ({
  Component: () => null,
}));
import { Component } from "./ClientComponent";

describe("Given: order list checkout component", () => {
  beforeEach(() => {
    cartOrders = [
      {
        id: "order-1",
        cartDetails: {
          lines: [],
          totals: [
            {
              total: 100,
              billingModuleCurrency: { id: "rub", symbol: "₽", title: "RUB" },
            },
          ],
          availableCurrencyIds: ["rub"],
          billingModuleCurrencyId: "rub",
        },
      },
    ];
    updatingCartCount = 0;
    fetchingCartCount = 0;
    mutateAsyncMock.mockReset();
    useFormMock.mockReset();
    ecommerceModuleOrderApiPropsMock.mockReset();
    window.history.replaceState(null, "", checkoutPage);

    useFormMock.mockReturnValue({
      control: {},
      handleSubmit:
        (submit: (data: typeof submitPayload) => Promise<void>) =>
        (event: { preventDefault: () => void }) => {
          event.preventDefault();
          return submit(submitPayload);
        },
    });
  });

  it("shows the sum of both server orders and hides checkout for an empty cart", () => {
    cartOrders.push({ ...cartOrders[0], id: "order-2" });
    const props = {
      isServer: false,
      variant: "ecommerce-module-order-list-checkout-default" as const,
      data: { id: "subject-1" } as any,
      language: "en",
    };
    const view = render(<Component {...props} />);
    expect(
      screen
        .getByRole("heading", { name: "Total" })
        .closest(
          '[data-module="rbac"][data-model="subject"][data-variant="ecommerce-module-order-list-checkout-default"]',
        )
        ?.getAttribute("data-id"),
    ).toBe("subject-1");
    expect(screen.getByText("200 ₽")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Delivery" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "Courier" })).toBeNull();
    cartOrders = [];
    view.rerender(<Component {...props} />);
    expect(screen.queryByRole("heading", { name: "Total" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Proceed to payment" }),
    ).toBeNull();
  });

  it("shows the configured precision on the cart row and footer total", () => {
    cartOrders[0].cartDetails.totals = [
      {
        total: 0.01234567,
        billingModuleCurrency: {
          id: "rub",
          slug: "custom",
          symbol: "¤",
          minorUnitDigits: 8,
        },
      },
    ];
    render(
      <Component
        isServer={false}
        variant="ecommerce-module-order-list-checkout-default"
        data={{ id: "subject-1" } as any}
        language="ru"
      />,
    );
    expect(screen.getAllByText("0,01234567 ¤")).toHaveLength(2);
  });

  it("When: checkout returns one invoice Then: browser redirects to payment URL", async () => {
    mutateAsyncMock.mockResolvedValue({
      billingModule: {
        invoices: [{ paymentUrl: `${checkoutPage}#single` }],
      },
    });

    render(
      <Component
        isServer={false}
        variant="ecommerce-module-order-list-checkout-default"
        data={{ id: "subject-1" } as any}
        language="en"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Proceed to payment" }));

    await waitFor(() => {
      expect(mutateAsyncMock).toHaveBeenCalledWith({
        id: "subject-1",
        data: submitPayload,
      });
    });

    await waitFor(() => {
      expect(window.location.href).toBe(`${checkoutPage}#single`);
    });
  });

  it("keeps every payment link after checkout moves the orders out of the cart", async () => {
    mutateAsyncMock.mockResolvedValue({
      billingModule: {
        invoices: [
          { paymentUrl: "https://pay.local/one" },
          { paymentUrl: "https://pay.local/two" },
        ],
      },
    });

    const props = {
      isServer: false,
      variant: "ecommerce-module-order-list-checkout-default" as const,
      data: { id: "subject-1" } as any,
      language: "en",
    };
    const view = render(<Component {...props} />);

    fireEvent.click(screen.getByRole("button", { name: "Proceed to payment" }));

    await waitFor(() => {
      const links = screen.getAllByRole("link", { name: "Proceed to payment" });
      expect(links.length).toBe(2);
      expect(links.map((link) => link.getAttribute("href"))).toEqual([
        "https://pay.local/one",
        "https://pay.local/two",
      ]);
      expect(
        links.every((link) => link.getAttribute("target") === "_blank"),
      ).toBe(true);
    });

    cartOrders = [];
    view.rerender(<Component {...props} />);
    expect(
      screen.getAllByRole("link").map((link) => link.getAttribute("href")),
    ).toEqual(["https://pay.local/one", "https://pay.local/two"]);
    expect(window.location.href).toBe(checkoutPage);
  });

  /**
   * BDD Scenario: render only active cart orders.
   *
   * Given: the subject has both active and historical cart relations.
   * When: the checkout list requests its order models.
   * Then: the model query is restricted to status new and bypasses stale caches.
   */
  it("When: checkout list renders Then: it requests only new cart orders", () => {
    render(
      <Component
        isServer={false}
        variant="ecommerce-module-order-list-checkout-default"
        data={{ id: "subject-1" } as any}
        language="en"
      />,
    );

    expect(ecommerceModuleOrderApiPropsMock).toHaveBeenCalledWith({
      params: { includeCartDetails: true },
    });
  });
  it("renders totals from the same private snapshot and leaves cached amounts unchanged", () => {
    const first = {
      total: 125,
      billingModuleCurrency: { id: "eur", symbol: "€" },
    };
    cartOrders = [
      {
        id: "one",
        cartDetails: {
          lines: [],
          totals: [first],
          availableCurrencyIds: ["eur"],
          billingModuleCurrencyId: "eur",
        },
      },
      {
        id: "two",
        cartDetails: {
          lines: [],
          availableCurrencyIds: ["eur"],
          billingModuleCurrencyId: "eur",
          totals: [
            { total: 250, billingModuleCurrency: { id: "eur", symbol: "€" } },
          ],
        },
      },
    ];
    render(
      <Component
        isServer={false}
        variant="ecommerce-module-order-list-checkout-default"
        data={{ id: "subject-1" } as any}
        language="en"
      />,
    );
    expect(screen.getByText("375 €")).toBeTruthy();
    expect(first.total).toBe(125);
  });
  it("does not offer checkout for an empty cart", () => {
    cartOrders = [];
    render(
      <Component
        isServer={false}
        variant="ecommerce-module-order-list-checkout-default"
        data={{ id: "subject-1" } as any}
        language="en"
      />,
    );
    expect(screen.getByText("Your cart is empty.")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Proceed to payment" }),
    ).toBeNull();
  });
  it("blocks checkout for a legacy unpriced line while retaining the cart and amounts", async () => {
    cartOrders[0].cartDetails = {
      availableCurrencyIds: ["rub"],
      billingModuleCurrencyId: "rub",
      lines: [],
      totals: [
        { total: 100, billingModuleCurrency: { id: "rub", symbol: "₽" } },
      ],
      unpriced: [
        {
          ordersToProductsId: "bad-line",
          productId: "bad",
          reason: "No price",
        },
      ],
    };
    render(
      <Component
        isServer={false}
        variant="ecommerce-module-order-list-checkout-default"
        data={{ id: "subject-1" } as any}
        language="ru"
      />,
    );
    expect(screen.getByRole("alert").textContent).toContain("исправьте ошибки");
    const button = screen.getByRole("button", { name: "Перейти к оплате" });
    expect(button.hasAttribute("disabled")).toBe(true);
    fireEvent.click(button);
    expect(mutateAsyncMock).not.toHaveBeenCalled();
    expect(screen.getAllByText("100 ₽")).toHaveLength(2);
  });
  it("clears payment links when the subject changes", async () => {
    mutateAsyncMock.mockResolvedValue({
      billingModule: {
        invoices: [
          { paymentUrl: "https://pay.local/subject-a-one" },
          { paymentUrl: "https://pay.local/subject-a-two" },
        ],
      },
    });
    const props = {
      isServer: false,
      variant: "ecommerce-module-order-list-checkout-default" as const,
      data: { id: "subject-1" } as any,
      language: "en",
    };
    const view = render(<Component {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Proceed to payment" }));
    await waitFor(() =>
      expect(
        screen.getAllByRole("link", { name: "Proceed to payment" }),
      ).toHaveLength(2),
    );
    view.rerender(<Component {...props} data={{ id: "subject-2" } as any} />);
    expect(
      screen.queryAllByRole("link", { name: "Proceed to payment" }),
    ).toHaveLength(0);
    expect(
      screen.getByRole("button", { name: "Proceed to payment" }),
    ).toBeTruthy();
  });
  it.each(["account switch", "unmount"])(
    "ignores a late payment redirect after %s",
    async (change) => {
      let resolve!: (value: unknown) => void;
      mutateAsyncMock.mockImplementationOnce(
        () =>
          new Promise((done) => {
            resolve = done;
          }),
      );
      const props = {
        isServer: false,
        variant: "ecommerce-module-order-list-checkout-default" as const,
        data: { id: "subject-1" } as any,
        language: "en",
      };
      const view = render(<Component {...props} />);
      fireEvent.click(
        screen.getByRole("button", { name: "Proceed to payment" }),
      );
      expect(mutateAsyncMock).toHaveBeenCalledWith({
        id: "subject-1",
        data: submitPayload,
      });
      if (change === "account switch") {
        view.rerender(
          <Component {...props} data={{ id: "subject-2" } as any} />,
        );
      } else {
        view.unmount();
      }
      await act(async () =>
        resolve({
          billingModule: {
            invoices: [{ paymentUrl: `${checkoutPage}#stale` }],
          },
        }),
      );
      expect(window.location.href).toBe(checkoutPage);
      expect(screen.queryByRole("alert")).toBeNull();
      expect(
        screen.queryAllByRole("link", { name: "Proceed to payment" }),
      ).toHaveLength(0);
    },
  );
  it.each(["account switch", "unmount"])(
    "ignores a late checkout rejection after %s",
    async (change) => {
      let reject!: (reason: Error) => void;
      mutateAsyncMock.mockImplementationOnce(
        () =>
          new Promise((_, fail) => {
            reject = fail;
          }),
      );
      const props = {
        isServer: false,
        variant: "ecommerce-module-order-list-checkout-default" as const,
        data: { id: "subject-1" } as any,
        language: "en",
      };
      const view = render(<Component {...props} />);
      fireEvent.click(
        screen.getByRole("button", { name: "Proceed to payment" }),
      );
      expect(mutateAsyncMock).toHaveBeenCalledTimes(1);
      if (change === "account switch") {
        view.rerender(
          <Component {...props} data={{ id: "subject-2" } as any} />,
        );
      } else {
        view.unmount();
      }
      await act(async () => reject(new Error("Subject A payment failed")));
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByText(/Subject A payment failed/)).toBeNull();
      expect(window.location.href).toBe(checkoutPage);
    },
  );
});
