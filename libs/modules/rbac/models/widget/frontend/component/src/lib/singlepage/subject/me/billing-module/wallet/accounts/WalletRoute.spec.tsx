/** @jest-environment jsdom */
/**
 * BDD Suite: personal and company account views.
 * Given an account holder with an incoming or outgoing payment
 * When they open the transaction from the account history
 * Then the receipt identifies the same sender and recipient on both sides.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import type {
  IAccountWallet,
  IStoreSettlementWallet,
  IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { Component } from "./ClientComponent";
import { WalletRoute } from "./WalletRoute";

const mockStoreWallet = jest.fn();
const mockWalletRead = jest.fn();
const mockWalletAccounts = jest.fn();

const mockRefetch = jest.fn();

jest.mock("next/navigation", () => ({
  usePathname: () => window.location.pathname,
  useRouter: () => ({ push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    ecommerceModuleStoreFindByIdBillingModuleWalletOptions: (input: unknown) =>
      mockWalletAccounts(input),
    ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFind:
      () => ({ data: mockWalletAccounts()?.data?.offers }),
    billingModuleTransactionFind: () => ({ data: { count: 0, items: [] } }),
    billingModuleWalletFind: () => mockWalletAccounts(),
    billingModuleWalletFindById: ({
      billingModuleWalletId,
    }: {
      billingModuleWalletId: string;
    }) => ({
      data: overview.wallets.find((w) => w.id === billingModuleWalletId),
    }),
    ecommerceModuleStoreFindByIdBillingModuleWalletFindById: () =>
      mockStoreWallet(),
    ecommerceModuleStoreFind: () => ({ data: [] }),
    ecommerceModuleStoreFindByIdBillingModuleWalletFind: (request: unknown) =>
      mockWalletRead(request),
    billingModuleWalletFindByIdHistory: (request: unknown) =>
      mockWalletRead(request),
    ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistory: () => ({
      data: undefined,
    }),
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
          heading: React.ReactNode;
          navigation?: React.ReactNode;
        };
      };
    }) =>
      variant === "find" && typeof children === "function" ? (
        children({ data: [{ id: "frame" }] })
      ) : (
        <>
          {slots?.walletAccounts?.heading}
          {slots?.walletAccounts?.navigation}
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
  primary: false,
  title: "Personal USD and RUB",
  bank,
  currencyIds: [rub.id, usd.id],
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
  primary: false,
  currencyIds: [rub.id, usd.id],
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

beforeEach(() => {
  jest.clearAllMocks();
  mockStoreWallet.mockReturnValue({ data: storeWallet });
  mockWalletAccounts.mockReturnValue({ data: overview, refetch: mockRefetch });
  mockWalletRead.mockImplementation(({ ecommerceModuleStoreId }) => ({
    data: ecommerceModuleStoreId === storeId ? [storeWallet] : { items: [] },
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
    window.history.replaceState(null, "", "/transactions");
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
    function page(transactionId?: string) {
      return (
        <Component
          data={{ id: "widget" } as ComponentProps<typeof Component>["data"]}
          language={language}
          isServer={false}
          billingModuleWalletId={walletId}
          billingModuleTransactionId={transactionId}
          variant="subject-me-wallet-accounts"
        />
      );
    }
    const { rerender } = render(page());
    const closed = screen.getByRole("link", { name: new RegExp(settled) });
    expect(closed).toHaveAttribute("data-id", receipt.id);
    expect(closed).toHaveAttribute("data-model", "transaction");
    expect(closed).toHaveTextContent("2 USD");
    expect(closed).not.toHaveTextContent("-2 USD");
    const open = screen.getByRole("link", { name: new RegExp(active) });
    expect(open).toHaveTextContent(`1${decimal}25 RUB`);
    expect(open).not.toHaveTextContent("9 USD");
    expect(closed).toHaveAttribute(
      "href",
      "/" +
        language +
        "/rbac/subjects/billing-module/wallets/" +
        walletId +
        "/transactions/closed",
    );
    const release = screen.getByRole("link", { name: new RegExp(released) });
    expect(release.getAttribute("href")).toMatch(/transactions\/released$/);
    rerender(page("closed"));
    const amount = screen.getByRole("rowheader", { name: original });
    expect(amount.closest("tr")).toHaveTextContent("2 USD");
    expect(amount).toBeVisible();
    expect(
      amount.closest(
        '[data-module="billing"][data-model="transaction"][data-variant="subject-me-wallet-accounts"]',
      ),
    ).toHaveAttribute("data-id", receipt.id);
    expect(
      screen.getByRole("rowheader", { name: cost }).closest("tr"),
    ).toHaveTextContent("0" + decimal + "03966738 USD");
    rerender(page("released"));
    expect(screen.queryByText(new RegExp(cost))).toBeNull();
  },
);

it("shows the selected transaction with its signed amount and visible bank references", () => {
  const transactionId = "posted-transfer";
  const walletId = wallet.id;
  window.history.replaceState(null, "", "/transactions/" + transactionId);
  mockWalletRead.mockReturnValue({
    data: {
      items: [
        {
          id: transactionId,
          kind: "transfer",
          status: "posted",
          createdAt: "2026-12-29",
          purpose: "Оплата макета",
          rate: "1",
          versionId: "terms-1",
          senderWalletId: walletId,
          recipientWalletId: "destination",
          recipientStoreTitle: "Банк получателя",
          initiatorId: "initiator-1",
          offerId: "offer-1",
          totals: [
            {
              walletId,
              currencyId: "usd",
              debited: "2000",
              credited: "0.00",
              net: "-2000",
            },
          ],
          movements: [
            { walletId, currencyId: "usd", amount: "-1980" },
            { walletId, currencyId: "usd", amount: "-20" },
          ],
          fees: [
            {
              id: "fee",
              amount: "20",
              currencyId: "usd",
              payer: "sender",
              refundable: false,
            },
          ],
        },
      ],
    },
  });
  render(
    <WalletRoute
      subjectId="customer"
      widgetId="widget"
      language="ru"
      walletId={walletId}
      transactionId={transactionId}
    />,
  );
  expect(screen.getByText(transactionId)).toBeVisible();
  expect(screen.getByText("-2 000 USD")).toBeVisible();
  expect(screen.getByRole("table", { name: "Комиссия" })).toHaveTextContent(
    "20 USD",
  );
  expect(screen.getByRole("table", { name: "Перевод" })).toHaveTextContent(
    "Оплата макета",
  );
  expect(screen.queryByRole("rowheader", { name: "Зачислено" })).toBeNull();
  expect(screen.queryByRole("rowheader", { name: /курс/i })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Транзакции" })).toBeNull();
  const details = screen.getByRole("table", { name: "Реквизиты операции" });
  expect(details).toBeVisible();
  expect(
    screen.getByRole("rowheader", { name: "Счёт отправителя" }).closest("tr"),
  ).toHaveTextContent(walletId);
  const destination = screen
    .getByRole("rowheader", { name: "Счёт получателя" })
    .closest("tr");
  expect(destination).toHaveTextContent("destination");
  expect(destination).toHaveTextContent("Банк получателя");
  expect(details).toHaveTextContent("initiator-1");
  expect(details).toHaveTextContent("offer-1");
  expect(details).toHaveTextContent("terms-1");
});

it("keeps the incoming sender distinct from the user who confirmed the transfer", async () => {
  const writeText = jest.fn().mockResolvedValue(undefined);
  const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  mockWalletRead.mockReturnValue({
    data: {
      items: [
        {
          id: "incoming",
          kind: "transfer",
          status: "posted",
          createdAt: "2026-12-29",
          senderWalletId: "company-account",
          recipientWalletId: wallet.id,
          initiatorId: "operator",
          movements: [{ walletId: wallet.id, currencyId: "usd", amount: "20" }],
        },
      ],
    },
  });
  try {
    render(
      <WalletRoute
        subjectId="customer"
        widgetId="widget"
        language="en"
        walletId={wallet.id}
        transactionId="incoming"
      />,
    );
    expect(screen.getByText("+20 USD")).toBeVisible();
    expect(
      screen.getByRole("rowheader", { name: "Sender account" }).closest("tr"),
    ).toHaveTextContent("company-account");
    expect(
      screen
        .getByRole("rowheader", { name: "Recipient account" })
        .closest("tr"),
    ).toHaveTextContent(wallet.id);
    fireEvent.click(
      screen.getByRole("button", { name: "Copy sender account ID" }),
    );
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith("company-account"),
    );
  } finally {
    if (original) Object.defineProperty(navigator, "clipboard", original);
    else Reflect.deleteProperty(navigator, "clipboard");
  }
});

it("keeps company navigation outside the personal account list", () => {
  window.history.replaceState(
    null,
    "",
    "/en/rbac/subjects/billing-module/wallets",
  );
  render(
    <Component
      data={{ id: "widget" } as ComponentProps<typeof Component>["data"]}
      language="en"
      isServer={false}
      variant="subject-me-wallet-accounts"
    />,
  );
  expect(
    screen.getByRole("link", { name: /Personal USD and RUB/ }),
  ).toHaveAttribute(
    "href",
    "/en/rbac/subjects/billing-module/wallets/personal",
  );
  expect(screen.getByRole("link", { name: "Top up" })).toHaveAttribute(
    "href",
    "/en/ecommerce#wallet-plans",
  );
  expect(screen.queryByRole("link", { name: "Store" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Recent activity" })).toBeNull();
  expect(screen.queryByText("Accept payments")).toBeNull();
});

it("displays the company balance while the personal accounts are still loading", () => {
  mockWalletAccounts.mockReturnValue({ isPending: true });
  window.history.replaceState(
    null,
    "",
    "/en/rbac/subjects/ecommerce-module/stores/" +
      storeId +
      "/billing-module/wallets/store-wallet",
  );
  render(
    <WalletRoute
      subjectId="customer"
      language="en"
      storeId={storeId}
      walletId={storeWallet.id}
    />,
  );
  expect(screen.getByText("Balance 10 USD · Held 0 USD")).toBeVisible();
  expect(screen.getByRole("link", { name: "Transactions" })).toHaveAttribute(
    "href",
    window.location.pathname + "/transactions",
  );
});

it("shows an enabled but unassigned currency without offering company operations in it", () => {
  const path =
    "/en/rbac/subjects/ecommerce-module/stores/" +
    storeId +
    "/billing-module/wallets/store-wallet";
  mockStoreWallet.mockReturnValue({
    data: {
      ...storeWallet,
      balances: [
        ...storeWallet.balances,
        {
          ...wallet.balances[0],
          code: rub.code,
          precision: rub.precision,
          roles: [],
          acceptsTransfers: false,
        },
      ],
    },
  });
  window.history.replaceState(null, "", path);
  render(
    <WalletRoute
      subjectId="customer"
      language="en"
      storeId={storeId}
      walletId={storeWallet.id}
    />,
  );
  expect(screen.getByRole("button", { name: /^USD/ })).toBeVisible();
  expect(screen.getByLabelText("Account assignments")).toHaveTextContent(
    "Charges for employee work",
  );
  const received = screen.getByRole("button", { name: /^RUB/ });
  expect(received).toBeVisible();
  expect(screen.queryByRole("link", { name: "Top up" })).toBeNull();
  expect(screen.getByRole("link", { name: "Transfer" })).toHaveAttribute(
    "href",
    path + "/transfer?currencyId=usd",
  );
  fireEvent.click(received);
  expect(screen.getByText(/no company assignment in RUB/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Transfer" })).toBeDisabled();
  expect(screen.queryByText("Pay out")).toBeNull();
  expect(screen.getByText(/Balance 1.000 RUB/)).toBeVisible();
  expect(screen.queryByRole("link", { name: "Transfer" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Fund account" })).toBeNull();
});

it("copies the full ID from the account header and keeps exchange on personal accounts", async () => {
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
  window.history.replaceState(
    null,
    "",
    "/en/rbac/subjects/billing-module/wallets/personal",
  );
  render(
    <WalletRoute
      subjectId="customer"
      widgetId="widget"
      language="en"
      walletId={wallet.id}
    />,
  );
  expect(screen.getByRole("link", { name: "Exchange" })).toHaveAttribute(
    "href",
    window.location.pathname + "/exchange",
  );
  expect(screen.getByRole("link", { name: "Top up" })).toHaveAttribute(
    "href",
    "/en/ecommerce?depositWalletId=personal#wallet-plans",
  );
  expect(screen.getByText(wallet.id)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Copy account ID" }));
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent("Account ID copied"),
  );
  expect(writeText).toHaveBeenCalledWith(wallet.id);
  expect(mockWalletRead).not.toHaveBeenCalled();
});

it("compares balances in their account row, including an account with no servicing bank", () => {
  const unserved = {
    ...wallet,
    id: "reserve-account",
    title: "Reserve",
    bank: undefined,
  };
  mockWalletAccounts.mockReturnValue({
    data: { ...overview, wallets: [wallet, unserved] },
    refetch: mockRefetch,
  });
  window.history.replaceState(
    null,
    "",
    "/en/rbac/subjects/billing-module/wallets",
  );
  render(<WalletRoute subjectId="customer" widgetId="widget" language="en" />);
  const table = screen.getByRole("table", { name: "Accounts" });
  expect(table.querySelectorAll("tbody tr")).toHaveLength(2);
  expect(screen.getByRole("columnheader", { name: "Available" })).toBeVisible();
  const row = screen.getByRole("link", { name: /Reserve/ }).closest("tr")!;
  expect(row).toHaveTextContent("No servicing bank");
  expect(row).toHaveTextContent("10 USD");
  expect(row.querySelector('[data-id="rub"]')).toHaveTextContent("RUB");
  expect(screen.getByRole("button", { name: "Create account" })).toBeVisible();
});

it("removes account rows and deposit controls when a previous overview is followed by 403", () => {
  mockWalletAccounts.mockReturnValue({
    data: overview,
    isError: true,
    error: { status: 403 },
    refetch: mockRefetch,
  });
  window.history.replaceState(
    null,
    "",
    "/en/rbac/subjects/billing-module/wallets",
  );
  render(<WalletRoute subjectId="customer" widgetId="widget" language="en" />);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Access to personal accounts was denied",
  );
  expect(screen.queryByRole("table")).toBeNull();
  expect(screen.queryByRole("link", { name: "Top up" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Create account" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(mockRefetch).toHaveBeenCalledTimes(1);
});
