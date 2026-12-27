/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import type {
  IAccountWallet,
  IStoreSettlementWallet,
  IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { Component } from "./ClientComponent";

const mockWalletRead = jest.fn();
const mockWalletAccounts = jest.fn();
const mockFunding = jest.fn();
const mockRefetch = jest.fn();

jest.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    wallets: () => mockWalletAccounts(),
    storeWallets: (request: unknown) => mockWalletRead(request),
    walletHistory: (request: unknown) => mockWalletRead(request),
    storeWalletHistory: () => ({ data: undefined }),
    quoteWalletFunding: (request: unknown) => mockFunding(request),
    confirmWalletFunding: (request: unknown) => mockFunding(request),
  },
}));

jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: ({
    children,
  }: {
    children: (result: unknown) => React.ReactNode;
  }) => children({ authenticated: true, data: { id: "customer" } }),
}));

jest.mock(
  "@sps/rbac/relations/widgets-to-website-builder-module-widgets/frontend/component",
  () => ({
    Component: ({
      variant,
      children,
      slots,
    }: {
      variant: string;
      children: React.ReactNode | ((result: unknown) => React.ReactNode);
      slots?: {
        walletAccounts?: {
          selector: React.ReactNode;
          balance: React.ReactNode;
          history: React.ReactNode;
          operation?: React.ReactNode;
        };
      };
    }) =>
      variant === "find" && typeof children === "function" ? (
        children({ data: [{ id: "frame" }] })
      ) : (
        <>
          {slots?.walletAccounts?.selector}
          {slots?.walletAccounts?.balance}
          {slots?.walletAccounts?.history}
          {slots?.walletAccounts?.operation}
          {typeof children === "function" ? null : children}
        </>
      ),
  }),
);

jest.mock("./AccountPolicy", () => ({ AccountPolicy: () => null }));

const storeId = "99999999-9999-4999-8999-999999999999";
const bank = { id: "bank", title: "Bank" };
const usd = { id: "usd", code: "USD", title: "US dollar", precision: 8 };
const rub = { id: "rub", code: "RUB", title: "Ruble", precision: 2 };
const usdBalance = {
  currencyId: usd.id,
  available: "10",
  held: "0",
  total: "10",
};
const wallet: IAccountWallet = {
  id: "personal",
  actions: [
    "history",
    "store-funding:" + storeId,
    "store-funding-confirm:" + storeId,
  ],
  primary: false,
  title: "Personal USD and RUB",
  bank,
  allowedCurrencyIds: [rub.id, usd.id],
  mode: "multi",
  balances: [
    { currencyId: rub.id, available: "1000", held: "0", total: "1000" },
    usdBalance,
  ],
};
const overview: IWalletOverview = {
  preferredWalletId: "other-bank-wallet",
  wallets: [
    {
      ...wallet,
      id: "other-bank-wallet",
      title: "Other bank",
      bank: { id: "other-bank", title: "Other bank" },
    },
    {
      ...wallet,
      id: "foreign-wallet",
      title: "Another subject",
      actions: ["history"],
    },
    {
      ...wallet,
      id: "empty-wallet",
      title: "Empty account",
      balances: [{ ...usdBalance, available: "0" }],
    },
    wallet,
  ],
  currencies: [rub, usd],
  offers: [
    {
      id: "transfer-rub",
      versionId: "version-rub",
      storeId: bank.id,
      storeTitle: bank.title,
      baseCurrencyId: rub.id,
      quoteCurrencyId: rub.id,
      bid: null,
      ask: null,
    },
    {
      id: "transfer-usd",
      versionId: "version-usd",
      storeId: bank.id,
      storeTitle: bank.title,
      baseCurrencyId: usd.id,
      quoteCurrencyId: usd.id,
      bid: null,
      ask: null,
    },
  ],
  stores: [{ id: storeId, title: "Store" }],
};
const storeWallet: IStoreSettlementWallet = {
  storeId,
  actions: ["history"],
  primary: false,
  mode: "single",
  id: "store-wallet",
  title: "Store USD wallet",
  bank,
  balances: [
    {
      ...usdBalance,
      code: usd.code,
      precision: usd.precision,
      acceptsTransfers: true,
      roles: ["work-funding"],
    },
  ],
};

function renderLink(currencyId = usd.id, recipientWalletId = storeWallet.id) {
  window.history.replaceState(
    null,
    "",
    `/en/rbac/subjects/wallets?storeId=${storeId}&recipientWalletId=${recipientWalletId}&currencyId=${currencyId}`,
  );
  return render(
    <Component
      data={{ id: "widget" } as ComponentProps<typeof Component>["data"]}
      language="en"
      isServer={false}
      variant="subject-me-wallet-accounts"
    />,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockWalletAccounts.mockReturnValue({ data: overview, refetch: mockRefetch });
  mockWalletRead.mockImplementation(({ data }) => ({
    data: data.storeId === storeId ? [storeWallet] : { items: [] },
    refetch: mockRefetch,
  }));
});

it.each([
  {
    language: "ru",
    settled: "Резерв закрыт",
    active: "Резерв открыт",
    released: "Резерв снят",
    original: "Исходная сумма резерва",
    cost: "Стоимость обращения",
    decimal: ",",
  },
  {
    language: "en",
    settled: "Settled hold",
    active: "Active hold",
    released: "Released hold",
    original: "Original hold amount",
    cost: "Request cost",
    decimal: ".",
  },
])(
  "shows the recorded hold amount, state and request cost in $language",
  ({ language, settled, active, released, original, cost, decimal }) => {
    window.history.replaceState(null, "", "/");
    const walletId = overview.preferredWalletId!;
    const reservation = {
      walletId,
      amount: "2.000000000000000000",
      currencyId: "usd",
    };
    const receipt = {
      id: "closed",
      status: "settled",
      kind: "reserve",
      createdAt: "2026-12-08",
      walletIds: [walletId],
      movements: [],
      reservationAmounts: [{ ...reservation, chargedAmount: "0.03966738" }],
    };
    mockWalletRead.mockReturnValue({
      data: {
        items: [
          receipt,
          {
            ...receipt,
            id: "open",
            status: "held",
            reservationAmounts: [
              { ...reservation, amount: "1.25", currencyId: "rub" },
              { ...reservation, walletId: "other", amount: "9" },
            ],
          },
          {
            ...receipt,
            id: "released",
            status: "released",
            reservationAmounts: [reservation],
          },
        ],
      },
    });
    render(
      <Component
        data={{ id: "widget" } as ComponentProps<typeof Component>["data"]}
        language={language}
        isServer={false}
        variant="subject-me-wallet-accounts"
      />,
    );
    const closed = screen.getByRole("button", { name: new RegExp(settled) });
    expect(closed).toHaveAttribute("data-id", receipt.id);
    expect(closed).toHaveAttribute("data-model", "transaction");
    expect(closed).toHaveTextContent("2 USD");
    expect(closed).not.toHaveTextContent("-2 USD");
    const open = screen.getByRole("button", { name: new RegExp(active) });
    expect(open).toHaveTextContent(`1${decimal}25 RUB`);
    expect(open).not.toHaveTextContent("9 USD");
    fireEvent.click(closed);
    const amount = screen.getByText(`${original} · 2 USD`);
    expect(amount).toBeVisible();
    expect(
      amount.closest(
        '[data-module="billing"][data-model="transaction"][data-variant="subject-me-wallet-accounts"]',
      ),
    ).toHaveAttribute("data-id", receipt.id);
    expect(screen.getByText(`${cost} · 0${decimal}03966738 USD`)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(released) }));
    expect(screen.queryByText(new RegExp(cost))).toBeNull();
  },
);

it("preselects the funded personal account and only transfers after confirming the quote", async () => {
  mockFunding
    .mockResolvedValueOnce({
      id: "quote",
      storeId: bank.id,
      versionId: "version-usd",
      expiresAt: new Date(Date.now() + 30000).toISOString(),
      debit: { currencyId: usd.id, amount: "2" },
      credit: { currencyId: usd.id, amount: "2" },
      fees: [],
    })
    .mockResolvedValueOnce({ receiptId: "receipt" });
  renderLink();
  expect(mockWalletRead).toHaveBeenCalledWith({
    id: "customer",
    data: { storeId },
    enabled: true,
  });
  expect(
    screen.getByRole("combobox", { name: "Pay from account" }),
  ).toHaveTextContent(wallet.title);
  expect(screen.getByRole("combobox", { name: "Account" })).toHaveTextContent(
    wallet.title,
  );
  expect(screen.getByText("Available · USD")).toBeVisible();
  expect(screen.queryByRole("textbox", { name: "Purpose" })).toBeNull();
  expect(screen.queryByRole("combobox", { name: "Bank offer" })).toBeNull();
  expect(screen.getByRole("textbox", { name: "Store account" })).toHaveValue(
    storeWallet.title,
  );
  expect(
    screen.getByRole("textbox", { name: "Store account" }),
  ).toHaveAttribute("readonly");
  expect(mockFunding).not.toHaveBeenCalled();

  fireEvent.change(screen.getByRole("textbox", { name: /Amount.*USD/ }), {
    target: { value: "2" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Get quote" }));
  const confirm = await screen.findByRole("button", { name: "Confirm" });
  expect(screen.queryByText("version-usd")).toBeNull();
  expect(mockFunding).toHaveBeenCalledTimes(1);
  expect(mockFunding).toHaveBeenCalledWith({
    id: "customer",
    data: {
      fundingStoreId: storeId,
      walletId: wallet.id,
      recipientWalletId: storeWallet.id,
      offerId: "transfer-usd",
      currencyId: usd.id,
      targetCurrencyId: usd.id,
      quantity: "2",
      mode: "debit",
      purpose: "Store account funding",
    },
  });
  fireEvent.click(confirm);
  await waitFor(() =>
    expect(mockFunding).toHaveBeenLastCalledWith({
      id: "customer",
      data: {
        fundingStoreId: storeId,
        walletId: wallet.id,
        quoteId: "quote",
        operationKey: expect.any(String),
      },
    }),
  );
  expect(
    await screen.findByRole("heading", { name: /Receipt.*receipt/ }),
  ).toBeVisible();
});

it("does not start a transfer when the linked wallet lacks an assignment for the selected currency", () => {
  renderLink(rub.id);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "The store settlement account is unavailable.",
  );
  expect(screen.queryByRole("button", { name: "Get quote" })).toBeNull();
  expect(mockFunding).not.toHaveBeenCalled();
});

it("shows the missing transfer offer for a valid revenue wallet", () => {
  mockWalletAccounts.mockReturnValue({
    data: { ...overview, offers: [overview.offers[0]] },
  });
  mockWalletRead.mockImplementation(({ data }) => ({
    data:
      data.storeId === storeId
        ? [
            {
              ...storeWallet,
              balances: [{ ...storeWallet.balances[0], roles: ["revenue"] }],
            },
          ]
        : { items: [] },
  }));
  renderLink();
  expect(screen.getByRole("status")).toHaveTextContent(
    "Bank has no transfer offer in USD.",
  );
  expect(screen.queryByRole("button", { name: "Get quote" })).toBeNull();
  expect(mockFunding).not.toHaveBeenCalled();
});

it("keeps a linked settlement account unavailable when the wallet stops accepting its assigned currency", () => {
  const unavailableWallet: IStoreSettlementWallet = {
    ...storeWallet,
    balances: [{ ...storeWallet.balances[0], acceptsTransfers: false }],
  };
  mockWalletRead.mockImplementation(({ data }) => ({
    data: data.storeId === storeId ? [unavailableWallet] : { items: [] },
  }));
  renderLink();
  expect(screen.getByRole("alert")).toHaveTextContent(
    "The store settlement account is unavailable.",
  );
  expect(screen.queryByRole("button", { name: "Get quote" })).toBeNull();
  expect(mockFunding).not.toHaveBeenCalled();
});

it("keeps cached store wallets out of the funding form when access is revoked", () => {
  mockWalletRead.mockImplementation(({ data }) => ({
    data: data.storeId === storeId ? [storeWallet] : { items: [] },
    error:
      data.storeId === storeId
        ? Object.assign(new Error("Forbidden"), { status: 403 })
        : null,
  }));
  renderLink();
  expect(screen.getByRole("alert")).toHaveTextContent(
    "The store settlement account is unavailable.",
  );
  expect(screen.queryByRole("textbox", { name: "Store account" })).toBeNull();
  expect(mockFunding).not.toHaveBeenCalled();
});
