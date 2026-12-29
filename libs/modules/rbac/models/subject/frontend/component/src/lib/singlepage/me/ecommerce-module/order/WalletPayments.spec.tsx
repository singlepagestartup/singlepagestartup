/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { WalletPayments } from "./WalletPayments";

const mockRead = jest.fn();
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    ecommerceModuleOrderFindByIdPaymentFind: (input: unknown) =>
      mockRead(input),
    ecommerceModuleStoreFindByIdOrderFindByIdPaymentFind: (input: unknown) =>
      mockRead(input),
    billingModuleWalletFind: () => ({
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
  refundedAmount: "20",
};

it("shows five settlements initially and reveals every remaining settlement", () => {
  mockRead.mockReturnValue({
    data: Array.from({ length: 8 }, (_, index) => ({
      ...purchase,
      id: `movement-${index}`,
      receiptId: `receipt-${index}`,
    })),
  });
  render(<WalletPayments language="ru" orderId="order" subjectId="buyer" />);
  const section = within(
    screen.getByRole("region", { name: "Расчёты по заказу" }),
  );
  const expand = section.getByRole("button", { name: "Показать ещё" });
  expect(expand).toHaveAttribute("aria-expanded", "false");
  expect(section.getAllByRole("article")).toHaveLength(5);
  expect(section.queryByText("Квитанция № receipt-5")).toBeNull();

  fireEvent.click(expand);
  expect(section.getAllByRole("article")).toHaveLength(8);
  expect(section.getByText("Квитанция № receipt-7")).toBeInTheDocument();
  const collapse = section.getByRole("button", { name: "Свернуть" });
  expect(collapse).toHaveAttribute("aria-expanded", "true");

  fireEvent.click(collapse);
  expect(section.getAllByRole("article")).toHaveLength(5);
});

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
it("shows the seller the amount previously refunded, partial expense allocations and original refund receipt", () => {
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
    />,
  );
  expect(screen.queryByText("Partial refund")).toBeNull();
  expect(screen.getByText("Original receipt № paid")).toBeInTheDocument();
  expect(screen.getByText(/Awaiting allocation/)).toHaveTextContent("6 USD");
  expect(screen.getByText(/Task expense/)).toHaveTextContent("4 USD");
  expect(screen.getByText("Refunded · 20 USD")).toBeInTheDocument();
  expect(mockRead).toHaveBeenLastCalledWith({
    id: "seller",
    ecommerceModuleOrderId: "order",
    ecommerceModuleStoreId: "shop",
    enabled: true,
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
      { ...purchase, id: "refunded", refundedAmount: "100" },
    ],
  });
  render(
    <WalletPayments
      language="en"
      orderId="order"
      subjectId="seller"
      storeId="shop"
    />,
  );
  expect(screen.queryByText("Partial refund")).toBeNull();
});

it("displays the provider references and identifies an older invoice with no recorded transaction", () => {
  mockRead.mockReturnValue({
    data: [
      {
        ...purchase,
        source: "external",
        transactionId: "local-receipt",
        receiptId: "local-receipt",
        invoiceId: "invoice-new",
        provider: "stripe",
        providerPaymentId: "pi_real",
        providerChargeId: "ch_real",
        providerBalanceTransactionId: "txn_real",
      },
      {
        ...purchase,
        source: "external",
        id: "legacy-invoice",
        invoiceId: "legacy-invoice",
        receiptId: "legacy-invoice",
        transactionId: null,
      },
    ],
  });
  render(<WalletPayments language="en" orderId="order" subjectId="buyer" />);
  for (const label of [
    "Receipt № local-receipt",
    "Payment stripe № pi_real",
    "Charge stripe № ch_real",
    "Balance transaction stripe № txn_real",
    "Invoice № legacy-invoice",
  ])
    expect(screen.getByText(label)).toBeInTheDocument();
});
