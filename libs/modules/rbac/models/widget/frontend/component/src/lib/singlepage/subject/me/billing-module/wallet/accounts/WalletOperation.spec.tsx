/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import type { IAccountQuote } from "@sps/rbac/models/subject/sdk/model";
import { WalletOperation } from "./WalletOperation";

const mockWalletCommand = jest.fn();
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: { walletCommand: (request: unknown) => mockWalletCommand(request) },
}));

const props: ComponentProps<typeof WalletOperation> = {
  language: "ru",
  subjectId: "customer",
  kind: "exchange",
  currencyId: "rub",
  wallet: {
    id: "personal",
    ownerId: "customer",
    bank: { id: "bank", title: "Банк" },
    title: "Мой счёт",
    primary: true,
    mode: "multi",
    allowedCurrencyIds: ["rub", "usd"],
    balances: [
      { currencyId: "rub", total: "10000", held: "0", available: "10000" },
    ],
  },
  wallets: [],
  currencies: [
    { id: "rub", code: "RUB", title: "Рубль", precision: 2 },
    { id: "usd", code: "USD", title: "Доллар", precision: 8 },
  ],
  offers: [
    {
      id: "offer",
      versionId: "version",
      storeId: "bank",
      storeTitle: "Банк",
      baseCurrencyId: "usd",
      quoteCurrencyId: "rub",
      ask: "87.668",
      bid: "85.932",
    },
  ],
  onSuccess: jest.fn(),
  onReceipt: jest.fn(),
};

function bankQuote(): IAccountQuote {
  return {
    id: "quote",
    storeId: "bank",
    versionId: "version",
    offerId: "offer",
    expiresAt: new Date(Date.now() + 30000).toISOString(),
    rate: "87.668",
    side: "ask",
    sourceAmount: "9900.99",
    targetAmount: "112.93733175",
    debit: { currencyId: "rub", amount: "10000" },
    credit: { currencyId: "usd", amount: "112.93733175" },
    fees: [
      {
        kind: "percentage",
        value: "1",
        amount: "99.01",
        currencyId: "rub",
        quantity: "9900.99",
        payer: "sender",
      },
    ],
  };
}

const give = () => screen.getByRole("textbox", { name: /Вы отдаёте.*RUB/ });
const receive = () =>
  screen.getByRole("textbox", { name: /Вы получаете.*USD/ });
const confirm = () => screen.getByRole("button", { name: "Подтвердить обмен" });
const change = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } });
async function advance(ms = 500) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  mockWalletCommand.mockReset();
});
afterEach(() => {
  jest.useRealTimers();
});

it("quotes an exact total as the customer types and confirms only on request", async () => {
  const quote = bankQuote();
  mockWalletCommand
    .mockResolvedValueOnce(quote)
    .mockResolvedValueOnce({ receiptId: "receipt" });
  render(<WalletOperation {...props} />);
  expect(screen.queryByLabelText("Основание")).not.toBeInTheDocument();
  change(give(), "10000");
  await advance();
  expect(mockWalletCommand).toHaveBeenCalledTimes(1);
  expect(mockWalletCommand.mock.calls[0][0].data).toMatchObject({
    operation: "quote",
    kind: "exchange",
    quantity: "10000",
    mode: "debit",
    walletId: "personal",
    recipientWalletId: "personal",
    currencyId: "rub",
    targetCurrencyId: "usd",
    purpose: "Обмен валюты",
  });
  expect((receive() as HTMLInputElement).value.replace(",", ".")).toBe(
    quote.credit.amount,
  );
  expect(document.body).toHaveTextContent(/99,01\s*RUB/);
  expect(document.body).toHaveTextContent(/1\s*%/);
  expect(screen.getByText("Включена в сумму списания")).toBeVisible();
  expect(document.body).not.toHaveTextContent(/SKU|quantity \* rate/);
  await act(async () => {
    fireEvent.click(confirm());
  });
  expect(mockWalletCommand.mock.calls[1][0].data).toMatchObject({
    operation: "confirm",
    quoteId: quote.id,
    walletId: "personal",
  });
  expect(props.onSuccess).toHaveBeenCalledTimes(1);
});

it("keeps the latest quote when an older request finishes afterwards", async () => {
  let finishOld!: (quote: IAccountQuote) => void;
  const newer = {
    ...bankQuote(),
    id: "second",
    debit: { currencyId: "rub", amount: "8854.47" },
    credit: { currencyId: "usd", amount: "100" },
  };
  mockWalletCommand
    .mockReturnValueOnce(
      new Promise<IAccountQuote>((resolve) => {
        finishOld = resolve;
      }),
    )
    .mockResolvedValueOnce(newer);
  render(<WalletOperation {...props} />);
  change(give(), "10000");
  await advance();
  change(receive(), "100");
  await advance();
  expect(mockWalletCommand.mock.calls[1][0].data).toMatchObject({
    mode: "credit",
    quantity: "100",
  });
  await act(async () => finishOld(bankQuote()));
  expect(
    (give() as HTMLInputElement).value.replace(/\s/g, "").replace(",", "."),
  ).toBe("8854.47");
  expect(receive()).toHaveValue("100");
});

it("refreshes expired terms without submitting an exchange", async () => {
  mockWalletCommand.mockImplementation(async () => bankQuote());
  render(<WalletOperation {...props} />);
  change(give(), "10000");
  await advance();
  await advance(31000);
  expect(
    screen
      .queryByRole("button", { name: "Подтвердить обмен" })
      ?.matches(":enabled"),
  ).not.toBe(true);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Обновить котировку" }));
  });
  await advance();
  expect(
    mockWalletCommand.mock.calls.map(([request]) => request.data.operation),
  ).toEqual(["quote", "quote"]);
});

it("reuses the same operation when the confirmation response is lost", async () => {
  mockWalletCommand
    .mockResolvedValueOnce(bankQuote())
    .mockRejectedValueOnce(new Error("Connection lost"))
    .mockResolvedValueOnce({ receiptId: "receipt" });
  render(<WalletOperation {...props} />);
  change(give(), "10000");
  await advance();
  await act(async () => {
    fireEvent.click(confirm());
  });
  const first = mockWalletCommand.mock.calls[1][0];
  await advance(31000);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Проверить операцию" }));
  });
  expect(first.data).toMatchObject({
    operation: "confirm",
    operationKey: expect.any(String),
    quoteId: "quote",
  });
  expect(mockWalletCommand.mock.calls[2][0]).toEqual(first);
});
