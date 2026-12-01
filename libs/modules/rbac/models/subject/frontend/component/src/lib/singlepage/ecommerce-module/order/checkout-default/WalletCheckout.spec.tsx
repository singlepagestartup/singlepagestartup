/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type {
  IAccountPaymentPreview,
  IWalletCommandResults,
  IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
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
const mockRead = jest.fn();
const mockCommand = jest.fn();
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    walletRead: (input: unknown) => mockRead(input),
    walletCommand: (input: unknown) => mockCommand(input),
    walletAccounts: () => ({
      data: {
        wallets: [
          {
            id: mockIds.wallet,
            title: "Everyday",
            ownerId: mockIds.buyer,
            primary: true,
            bank: null,
            mode: "single",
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
        receipts: [],
      } satisfies IWalletOverview,
    }),
  },
}));
jest.mock("@sps/ui-adapter", () => ({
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
} satisfies Omit<
  NonNullable<IWalletCommandResults["checkoutOptions"]>,
  "wallets"
>;
const props = {
  subjectId: mockIds.buyer,
  orderId: mockIds.order,
  currencyId: mockIds.currency,
  language: "en",
};

it("prepares the selected service, then retries a lost payment response with the accepted quote and the same key", async () => {
  mockRead.mockImplementation(({ data }) => ({
    data: { ...order, wallets: [data.offerId ? priced : direct] },
  }));
  mockCommand
    .mockResolvedValueOnce({
      ...order,
      ...priced,
      orderId: mockIds.order,
      quoteId: mockIds.quote,
      expiresAt: "2100-01-01T00:00:00Z",
    } satisfies IWalletCommandResults["preparePayment"])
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
    data: {
      operation: "preparePayment",
      walletId: mockIds.wallet,
      orderId: mockIds.order,
      currencyId: mockIds.currency,
      offerId: mockIds.offer,
    },
  });
  fireEvent.click(screen.getByText("Confirm payment"));
  await screen.findByText("Connection lost");
  const pay = mockCommand.mock.calls[1][0];
  expect(pay.data).toMatchObject({
    operation: "pay",
    walletId: mockIds.wallet,
    quoteId: mockIds.quote,
    orderId: mockIds.order,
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
