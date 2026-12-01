/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { WalletCheckout } from "./WalletCheckout";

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
            id: "payer",
            title: "Everyday",
            balances: [{ currencyId: "usd", available: "200" }],
          },
        ],
        currencies: [{ id: "usd", code: "USD" }],
      },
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
    currencyId: "usd",
    payer: "sender",
    recipientWalletId: "bank-wallet",
  },
];
const direct = {
  walletId: "payer",
  totalDebit: "100",
  netCredit: "100",
  fees: [],
  bankOffers: [{ offerId: "bank-service", sku: "PAY-USD" }],
};
const priced = { ...direct, totalDebit: "102", fees };
const order = {
  storeId: "store",
  storeTitle: "Merchant",
  currencyId: "usd",
  amount: "100",
};
const props = {
  subjectId: "buyer",
  orderId: "order",
  currencyId: "usd",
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
      orderId: "order",
      quoteId: "quote",
      expiresAt: "2100-01-01T00:00:00Z",
    })
    .mockRejectedValueOnce(new Error("Connection lost"))
    .mockResolvedValueOnce({ receiptId: "paid" });
  render(<WalletCheckout {...props} />);
  fireEvent.click(screen.getByText(/Pay from wallet/));
  expect(screen.getByText(/Total debit/)).toHaveTextContent("100 USD");
  fireEvent.change(screen.getByLabelText("Bank service"), {
    target: { value: "bank-service" },
  });
  expect(screen.getByText(/Total debit/)).toHaveTextContent("102 USD");
  expect(screen.getByText(/paid by buyer/)).toHaveTextContent("bank-wallet");
  fireEvent.click(screen.getByText("Review payment terms"));
  await screen.findByText("Confirm payment");
  expect(mockCommand).toHaveBeenLastCalledWith({
    id: "buyer",
    data: {
      operation: "preparePayment",
      walletId: "payer",
      orderId: "order",
      currencyId: "usd",
      offerId: "bank-service",
    },
  });
  fireEvent.click(screen.getByText("Confirm payment"));
  await screen.findByText("Connection lost");
  const pay = mockCommand.mock.calls[1][0];
  expect(pay.data).toMatchObject({
    operation: "pay",
    walletId: "payer",
    quoteId: "quote",
    orderId: "order",
    currencyId: "usd",
    operationKey: expect.any(String),
  });
  fireEvent.click(screen.getByText("Retry payment"));
  await waitFor(() =>
    expect(screen.getByText(/Paid. Receipt/)).toHaveTextContent("paid"),
  );
  expect(mockCommand).toHaveBeenLastCalledWith(pay);
});

it("hides the internal option when the store has no settlement wallet", () => {
  mockRead.mockReturnValue({ data: null });
  const { container } = render(<WalletCheckout {...props} />);
  expect(container).toBeEmptyDOMElement();
});
