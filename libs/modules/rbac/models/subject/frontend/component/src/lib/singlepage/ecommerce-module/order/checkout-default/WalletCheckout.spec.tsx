/**
 * @jest-environment jsdom
 *
 * BDD Suite: wallet checkout
 * Given a buyer can pay for an order from a wallet
 * When they review the terms and the order changes
 * Then they must review the new terms before confirming payment
 */
import "@testing-library/jest-dom";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type {
  IAccountPaymentPreview,
  IWalletResults,
  IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WalletCheckout } from "./WalletCheckout";

const mockIds = {
  buyer: "00000000-0000-4000-8000-000000000001",
  store: "00000000-0000-4000-8000-000000000002",
  order: "00000000-0000-4000-8000-000000000003",
  wallet: "00000000-0000-4000-8000-000000000004",
  currency: "00000000-0000-4000-8000-000000000005",
  bankWallet: "00000000-0000-4000-8000-000000000006",
  offer: "00000000-0000-4000-8000-000000000007",
  quote: "00000000-0000-4000-8000-000000000008",
  receipt: "00000000-0000-4000-8000-000000000009",
  newQuote: "00000000-0000-4000-8000-000000000010",
};
const originalUUID = Object.getOwnPropertyDescriptor(crypto, "randomUUID");
beforeAll(() => {
  Object.defineProperty(crypto, "randomUUID", {
    configurable: true,
    value: () => "11111111-1111-4111-8111-111111111111",
  });
});
afterAll(() => {
  if (originalUUID) Object.defineProperty(crypto, "randomUUID", originalUUID);
  else Reflect.deleteProperty(crypto, "randomUUID");
});
const mockOrderList = jest.fn();
const mockRead = jest.fn();
const mockCommand = jest.fn();
beforeEach(() => {
  mockOrderList.mockReset();
  mockRead.mockReset();
  mockCommand.mockReset();
});
jest.mock("next/navigation", () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock("../../../variants", () => ({
  variants: {
    "ecommerce-module-order-list-default": jest.requireActual(
      "../list/default/client",
    ).Component,
    "ecommerce-module-order-list-checkout-default": jest.requireActual(
      "../list/checkout-default/Component",
    ).Component,
    "ecommerce-module-order-checkout-default":
      jest.requireActual("./Component").Component,
  },
}));
jest.mock("../create-default/ProductWithOfferPrice", () => ({}));
jest.mock("@sps/social/models/profile/frontend/component", () => ({}));
jest.mock("../list/checkout-default/Row", () => ({
  Component: ({ children }: React.PropsWithChildren) => <li>{children}</li>,
}));
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    ecommerceModuleOrderList: () => mockOrderList(),
    ecommerceModuleOrderCheckout: () => ({ isPending: false }),
    identityFind: () => ({ data: [] }),
    ecommerceModuleStoreFindByIdBillingModuleWalletFind: () => ({ data: [] }),
    ecommerceModuleOrderFindByIdWalletOptions: (input: unknown) =>
      mockRead(input),
    billingModuleWalletFindByIdOrderFindByIdPaymentPrepare: (input: unknown) =>
      mockCommand(input),
    billingModuleWalletFindByIdOrderFindByIdPaymentConfirm: (input: unknown) =>
      mockCommand(input),
    billingModuleWalletFind: () => ({
      data: {
        wallets: [
          {
            id: mockIds.wallet,
            title: "Everyday",
            currencyIds: [mockIds.currency],
            primary: true,
            bank: null,
            balances: [
              {
                currencyId: mockIds.currency,
                available: "200",
                total: "200",
                held: "0",
              },
            ],
          },
        ],
        currencies: [
          { id: mockIds.currency, code: "USD", title: "Dollar", precision: 2 },
        ],
        offers: [],
        stores: [],
      } satisfies IWalletOverview,
    }),
  },
}));
jest.mock("@sps/ui-adapter", () => ({
  FormField: () => null,
  Select: ({
    value,
    options,
    onValueChange,
    disabled,
    ...props
  }: {
    value: string;
    options: { value: string; label: string }[];
    onValueChange: (v: string) => void;
    disabled?: boolean;
    "aria-label": string;
  }) => (
    <select
      aria-label={props["aria-label"]}
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
      disabled={disabled}
    >
      {options.map((o) => (
        <option value={o.value} key={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  ),
}));
const fees = [
  {
    amount: "2",
    currencyId: mockIds.currency,
    payer: "sender",
    recipientWalletId: mockIds.bankWallet,
  },
] satisfies IAccountPaymentPreview["fees"];
const direct = {
  walletId: mockIds.wallet,
  totalDebit: "100",
  netCredit: "100",
  fees: [],
  bankOffers: [{ offerId: mockIds.offer, sku: "PAY-USD" }],
} satisfies IAccountPaymentPreview;
const priced = {
  ...direct,
  totalDebit: "102",
  fees,
} satisfies IAccountPaymentPreview;
const order = {
  storeId: mockIds.store,
  storeTitle: "Merchant",
  currencyId: mockIds.currency,
  amount: "100",
} satisfies Omit<NonNullable<IWalletResults["checkoutOptions"]>, "wallets">;
const props = {
  subjectId: mockIds.buyer,
  orderId: mockIds.order,
  currencyId: mockIds.currency,
  checkoutVersion: "cart-v1",
  language: "en",
};

it("prepares the selected service, then retries a lost payment response with the accepted quote and the same key", async () => {
  mockRead.mockImplementation(({ params }) => ({
    data: { ...order, wallets: [params.offerId ? priced : direct] },
  }));
  mockCommand
    .mockResolvedValueOnce({
      ...order,
      ...priced,
      orderId: mockIds.order,
      paymentIntentId: mockIds.quote,
      expiresAt: "2100-01-01T00:00:00Z",
    } satisfies IWalletResults["preparePayment"])
    .mockRejectedValueOnce(new Error("Connection lost"))
    .mockResolvedValueOnce({ receiptId: mockIds.receipt });
  render(<WalletCheckout {...props} />);
  fireEvent.click(screen.getByText(/Pay from wallet/));
  expect(screen.getByText(/Total debit/)).toHaveTextContent("100 USD");
  fireEvent.change(screen.getByLabelText("Bank service"), {
    target: { value: mockIds.offer },
  });
  expect(screen.getByText(/Total debit/)).toHaveTextContent("102 USD");
  expect(screen.getByText(/paid by buyer/)).toHaveTextContent(
    mockIds.bankWallet,
  );
  fireEvent.click(screen.getByText("Review payment terms"));
  await screen.findByText("Confirm payment");
  expect(mockCommand).toHaveBeenLastCalledWith({
    id: mockIds.buyer,
    billingModuleWalletId: mockIds.wallet,
    ecommerceModuleOrderId: mockIds.order,
    data: {
      currencyId: mockIds.currency,
      offerId: mockIds.offer,
    },
  });
  fireEvent.click(screen.getByText("Confirm payment"));
  await screen.findByText("Connection lost");
  const pay = mockCommand.mock.calls[1][0];
  expect(pay).toMatchObject({
    billingModuleWalletId: mockIds.wallet,
    ecommerceModuleOrderId: mockIds.order,
  });
  expect(pay.data).toMatchObject({
    paymentIntentId: mockIds.quote,
    currencyId: mockIds.currency,
    operationKey: expect.any(String),
  });
  fireEvent.click(screen.getByText("Retry payment"));
  await waitFor(() =>
    expect(screen.getByText(/Paid. Receipt/)).toHaveTextContent(
      mockIds.receipt,
    ),
  );
  expect(mockCommand).toHaveBeenLastCalledWith(pay);
});

it("hides the internal option when the store has no settlement wallet", () => {
  mockRead.mockReturnValue({ data: null });
  const { container } = render(<WalletCheckout {...props} />);
  expect(container).toBeEmptyDOMElement();
});

it("shows the amount, renewal schedule and cancellation before the first wallet charge", async () => {
  const subscription = {
    ...order,
    interval: "four_weeks",
    startsWalletSubscription: true,
  };
  mockRead.mockReturnValue({ data: { ...subscription, wallets: [direct] } });
  mockCommand.mockResolvedValueOnce({
    ...subscription,
    ...direct,
    orderId: mockIds.order,
    paymentIntentId: mockIds.quote,
    expiresAt: "2100-01-01T00:00:00Z",
  });
  render(<WalletCheckout {...props} />);
  fireEvent.click(screen.getByText("Review payment terms"));
  await screen.findByText("Confirm payment");
  expect(screen.getByText(/First charge/)).toHaveTextContent("100 USD");
  expect(
    screen.getByText(/renews automatically every four weeks/),
  ).toHaveTextContent(
    "We charge the next period to this wallet in USD. You can turn off renewal from the order page.",
  );
  expect(mockCommand).toHaveBeenCalledTimes(1);
});

it("hides prepared terms during a cart change and requires review of the refreshed amount", async () => {
  let options = { ...order, wallets: [direct] };
  let refresh!: () => void;
  const refetch = jest.fn(
    () =>
      new Promise((complete) => {
        refresh = () => complete({ data: options, isError: false });
      }),
  );
  mockRead.mockImplementation(() => ({ data: options, refetch }));
  mockCommand
    .mockResolvedValueOnce({
      ...order,
      ...direct,
      orderId: mockIds.order,
      paymentIntentId: mockIds.quote,
      expiresAt: "2100-01-01T00:00:00Z",
    } satisfies IWalletResults["preparePayment"])
    .mockResolvedValueOnce({
      ...order,
      ...direct,
      amount: "200",
      totalDebit: "200",
      netCredit: "200",
      orderId: mockIds.order,
      paymentIntentId: "new-intent",
      expiresAt: "2100-01-01T00:00:00Z",
    } satisfies IWalletResults["preparePayment"]);
  const { rerender } = render(<WalletCheckout {...props} />);
  fireEvent.click(screen.getByText("Review payment terms"));
  await screen.findByRole("button", { name: "Confirm payment" });

  rerender(<WalletCheckout {...props} disabled />);
  expect(screen.queryByRole("button", { name: "Confirm payment" })).toBeNull();
  expect(screen.queryByText(/Total debit/)).toBeNull();
  expect(refetch).not.toHaveBeenCalled();

  rerender(<WalletCheckout {...props} checkoutVersion="cart-v2" />);
  expect(screen.getByRole("status")).toHaveTextContent(
    "Updating payment terms",
  );
  expect(screen.queryByRole("button", { name: "Confirm payment" })).toBeNull();
  expect(screen.queryByText(/Total debit/)).toBeNull();
  expect(refetch).toHaveBeenCalledTimes(1);

  await act(async () => {
    options = {
      ...order,
      amount: "200",
      wallets: [{ ...direct, totalDebit: "200", netCredit: "200" }],
    };
    refresh();
  });
  expect(screen.getByText(/Total debit/)).toHaveTextContent("200 USD");
  expect(screen.queryByRole("button", { name: "Confirm payment" })).toBeNull();
  expect(mockCommand).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole("button", { name: "Review payment terms" }));
  await screen.findByRole("button", { name: "Confirm payment" });
  expect(screen.getByText(/Total debit/)).toHaveTextContent("200 USD");
  expect(mockCommand).toHaveBeenCalledTimes(2);
});

it.each(["accepted work result", "prepaid offer"])(
  "requires fresh consent when the %s changes at the same price",
  async (change) => {
    const acceptedWork = change === "accepted work result";
    const line = {
      id: "line",
      productId: "product",
      product: { id: "product" },
      quantity: 1,
      quoteVersion: "original",
    };
    const original = {
      id: mockIds.order,
      updatedAt: "2026-12-03T19:00:00Z",
      cartDetails: {
        fixedResultPrice: acceptedWork,
        work: acceptedWork
          ? {
              paymentTiming: "fixed-result",
              state: "awaiting-payment",
              orderId: mockIds.order,
              storeId: mockIds.store,
            }
          : undefined,
        billingModuleCurrencyId: mockIds.currency,
        availableCurrencyIds: [mockIds.currency],
        maxLineQuantity: 1,
        lines: [line],
        totals: [
          {
            total: 100,
            billingModuleCurrency: { id: mockIds.currency, symbol: "$" },
          },
        ],
      },
    };
    const revised = acceptedWork
      ? { ...original, updatedAt: "2026-12-03T19:01:00Z" }
      : {
          ...original,
          cartDetails: {
            ...original.cartDetails,
            lines: [{ ...line, quoteVersion: "replacement" }],
          },
        };
    const options = { ...order, wallets: [direct] };
    const terms = {
      ...order,
      ...direct,
      orderId: mockIds.order,
      expiresAt: "2100-01-01T00:00:00Z",
    };
    mockOrderList.mockReturnValue({ data: [original] });
    mockRead.mockReturnValue({
      data: options,
      refetch: async () => ({ data: options, isError: false }),
    });
    const payments: { orderId: string; paymentIntentId: string }[] = [];
    let currentQuote = mockIds.quote;
    mockCommand.mockImplementation(async ({ data, ecommerceModuleOrderId }) => {
      if (!data.paymentIntentId)
        return { ...terms, paymentIntentId: currentQuote };
      payments.push({ ...data, orderId: ecommerceModuleOrderId });
      return { receiptId: mockIds.receipt };
    });

    const client = new QueryClient();
    const checkout = () => (
      <QueryClientProvider client={client}>
        <Subject
          variant="ecommerce-module-order-list-checkout-default"
          isServer={false}
          dataSource="props"
          data={{
            id: mockIds.buyer,
            slug: "buyer",
            variant: "default",
            createdAt: new Date("2026-12-01"),
            updatedAt: new Date("2026-12-01"),
          }}
          language="en"
        />
      </QueryClientProvider>
    );
    const { rerender } = render(checkout());
    if (acceptedWork) fireEvent.click(screen.getByText("Pay for this order"));
    fireEvent.click(screen.getByText(/Pay from wallet/));
    const review = { name: "Review payment terms" };
    const confirm = { name: "Confirm payment" };
    fireEvent.click(screen.getByRole("button", review));
    expect(await screen.findByRole("button", confirm)).toBeVisible();
    expect(screen.getByText(/Total debit/)).toHaveTextContent("100 USD");

    currentQuote = mockIds.newQuote;
    mockOrderList.mockReturnValue({ data: [revised] });
    rerender(checkout());
    expect(screen.queryByRole("button", confirm)).toBeNull();
    fireEvent.click(await screen.findByRole("button", review));
    const renewed = await screen.findByRole("button", confirm);
    expect(screen.getByText(/Total debit/)).toHaveTextContent("100 USD");
    expect(payments).toEqual([]);

    fireEvent.click(renewed);
    expect(await screen.findByText(/Paid. Receipt/)).toHaveTextContent(
      mockIds.receipt,
    );
    expect(payments).toMatchObject([
      { orderId: mockIds.order, paymentIntentId: mockIds.newQuote },
    ]);
  },
);

it.each(["error state", "rejection"])(
  "keeps previous estimates hidden after a refresh %s and allows a retry",
  async (failure) => {
    let options = { ...order, wallets: [direct] };
    const refetch = jest.fn();
    if (failure === "rejection") {
      refetch.mockRejectedValueOnce(new Error("Connection lost"));
    } else {
      refetch.mockResolvedValueOnce({ data: options, isError: true });
    }
    refetch.mockImplementationOnce(async () => {
      options = {
        ...order,
        amount: "200",
        wallets: [{ ...direct, totalDebit: "200", netCredit: "200" }],
      };
      return { data: options, isError: false };
    });
    mockRead.mockImplementation(() => ({ data: options, refetch }));
    const { rerender } = render(<WalletCheckout {...props} />);
    expect(screen.getByText(/Total debit/)).toHaveTextContent("100 USD");

    rerender(<WalletCheckout {...props} checkoutVersion="cart-v2" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not update payment terms",
    );
    expect(screen.queryByText(/Total debit/)).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Confirm payment" }),
    ).toBeNull();
    expect(refetch).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Refresh terms" }));
    await waitFor(() => {
      expect(screen.getByText(/Total debit/)).toHaveTextContent("200 USD");
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(refetch).toHaveBeenCalledTimes(2);
  },
);
