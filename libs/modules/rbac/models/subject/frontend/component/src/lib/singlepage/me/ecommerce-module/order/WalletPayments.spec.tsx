/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { WalletPayments } from "./WalletPayments";

const mockRead = jest.fn();
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    walletRead: (input: unknown) => mockRead(input),
    walletAccounts: () => ({
      data: {
        currencies: [
          { id: "usd", code: "USD" },
          { id: "rub", code: "RUB" },
        ],
      },
    }),
  },
}));
const movement = { source: "wallet", currencyId: "usd" };
const purchase = {
  ...movement,
  id: "line",
  receiptId: "paid",
  purpose: "purchase",
  amount: "100",
  refundableAmount: "100",
  refundedAmount: "20",
  remainingRefundable: "80",
};
it("shows the recorded parties only on the fee that identifies them", () => {
  const fee = { ...movement, purpose: "service-fee", amount: "2" };
  mockRead.mockReturnValue({
    data: [
      purchase,
      {
        ...fee,
        id: "buyer-fee",
        receiptId: "paid",
        feePayer: "sender",
        feeRecipientStoreId: "accepted-provider",
      },
      { ...fee, id: "legacy-fee", receiptId: "older" },
    ],
  });
  render(<WalletPayments language="ru" orderId="order" subjectId="buyer" />);
  expect(
    screen.getByText("Плательщик комиссии").parentElement,
  ).toHaveTextContent("Покупатель");
  expect(
    screen.getByText("Получатель комиссии").parentElement,
  ).toHaveTextContent("accepted-provider");
  expect(screen.queryByText("Частичный возврат")).toBeNull();
});
it("shows the seller the remaining refundable amount, partial expense allocations and original refund receipt", () => {
  mockRead.mockReturnValue({
    data: [
      purchase,
      {
        ...movement,
        id: "refund",
        receiptId: "returned",
        purpose: "refund",
        amount: "20",
        originalReceiptId: "paid",
      },
      {
        ...movement,
        id: "work",
        receiptId: "work-receipt",
        purpose: "work-expense",
        allocationStatus: "unallocated",
        amount: "6",
      },
      {
        ...movement,
        id: "legacy",
        receiptId: "legacy-receipt",
        purpose: "work-expense",
        allocationStatus: "legacy",
        amount: "4",
      },
    ],
  });
  render(
    <WalletPayments
      language="en"
      orderId="order"
      subjectId="seller"
      storeId="shop"
      allowRefund
    />,
  );
  expect(screen.getAllByText("Partial refund")).toHaveLength(1);
  expect(screen.getByText("Original receipt № paid")).toBeInTheDocument();
  expect(screen.getByText(/Awaiting allocation/)).toHaveTextContent("6 USD");
  expect(screen.getByText(/Task expense/)).toHaveTextContent("4 USD");
  expect(screen.getByText("80 USD")).toBeInTheDocument();
  expect(mockRead).toHaveBeenLastCalledWith({
    id: "seller",
    data: { operation: "orderPayments", orderId: "order", storeId: "shop" },
  });
});
it("keeps an exchange order's accepted side, rate and amounts visible to the buyer after the offer changes", () => {
  mockRead.mockReturnValue({
    data: [
      {
        id: "exchange",
        source: "wallet",
        purpose: "exchange-debit",
        amount: "10",
        currencyId: "usd",
        receiptId: "fc",
        exchangeTerms: {
          storeId: "historic bank",
          sku: "FX",
          offerId: "offer",
          versionId: "old terms",
          rate: "90.000000000000000001",
          side: "bid",
          sourceCurrencyId: "usd",
          targetCurrencyId: "rub",
          debit: "10",
          credit: "900",
        },
      },
    ],
  });
  render(<WalletPayments language="en" orderId="order" subjectId="buyer" />);
  expect(screen.getByText("old terms")).toBeInTheDocument();
  expect(
    screen.getByText("90.000000000000000001 RUB / USD"),
  ).toBeInTheDocument();
  expect(screen.getByText("900 RUB")).toBeInTheDocument();
  expect(screen.queryByText("Partial refund")).toBeNull();
});
it("does not offer an internal refund for an external payment or for a fully refunded purchase", () => {
  mockRead.mockReturnValue({
    data: [
      { ...purchase, source: "external" },
      { ...purchase, id: "refunded", remainingRefundable: "0.00" },
    ],
  });
  render(
    <WalletPayments
      language="en"
      orderId="order"
      subjectId="seller"
      storeId="shop"
      allowRefund
    />,
  );
  expect(screen.queryByText("Partial refund")).toBeNull();
});
