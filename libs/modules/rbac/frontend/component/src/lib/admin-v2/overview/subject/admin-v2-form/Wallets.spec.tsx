/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { Wallets } from "./Wallets";

const mockWalletLinks = jest.fn();
let mockActorId = "owner";
jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: ({
    children,
  }: {
    children: (props: {
      data: { id: string };
      authenticated: boolean;
    }) => React.ReactNode;
  }) => children({ data: { id: mockActorId }, authenticated: true }),
}));

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    billingModuleWalletFind: jest.fn(),
    billingModuleWalletCreate: jest.fn(),
    billingModuleWalletFindByIdCurrencyPolicyUpdate: jest.fn(),
  },
}));

jest.mock(
  "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/client",
  () => ({
    api: { find: () => mockWalletLinks() },
  }),
);

jest.mock("@sps/billing/models/wallet/frontend/component", () => ({
  AdminV2Wallet: ({ walletId }: { walletId: string }) => (
    <p>Wallet details {walletId}</p>
  ),
}));

jest.mock("@sps/shared-frontend-client-api", () => ({
  ...jest.requireActual("@sps/shared-frontend-client-api"),
  invalidateRouteQueries: jest.fn(),
}));

const overview = {
  currencies: [
    { id: "usd", code: "USD", title: "US Dollar", precision: 2 },
    { id: "rub", code: "RUB", title: "Russian Ruble", precision: 2 },
  ],
  wallets: [
    {
      id: "wallet",
      currencyIds: ["usd"],
      bank: null,
    },
  ],
};

beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = jest.fn();
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  mockActorId = "owner";
  (subjectApi.billingModuleWalletFind as jest.Mock).mockReturnValue({
    data: overview,
  });
  (
    subjectApi.billingModuleWalletFindByIdCurrencyPolicyUpdate as jest.Mock
  ).mockResolvedValue({
    id: "wallet",
  });
  (subjectApi.billingModuleWalletCreate as jest.Mock).mockResolvedValue({
    id: "new-wallet",
  });
  mockWalletLinks.mockReturnValue({
    status: "success",
    data: [
      {
        id: "ownership",
        subjectId: "owner",
        billingModuleWalletId: "wallet",
        variant: "default",
      },
    ],
  });
});

it("opens a wallet for the signed-in Subject", async () => {
  render(<Wallets subjectId="owner" language="en" />);
  fireEvent.click(screen.getByRole("button", { name: "Add new" }));
  fireEvent.change(screen.getByLabelText("Account name"), {
    target: { value: "Checking" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));

  await waitFor(() =>
    expect(subjectApi.billingModuleWalletCreate).toHaveBeenCalledWith({
      id: "owner",
      data: {
        title: "Checking",
        currencyIds: ["usd", "rub"],
      },
    }),
  );
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
});

it("opens wallet details for a different Subject without offering account commands", () => {
  mockActorId = "another-subject";
  render(<Wallets subjectId="owner" language="en" />);
  expect(screen.queryByRole("button", { name: "Add new" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Wallet" }));

  expect(screen.getByText("Wallet details wallet")).toBeTruthy();
  expect(screen.queryByText("Account currencies")).toBeNull();
  expect(subjectApi.billingModuleWalletFind).not.toHaveBeenCalled();
  expect(subjectApi.billingModuleWalletCreate).not.toHaveBeenCalled();
});

it("adds a currency on the selected wallet for its owner", async () => {
  render(<Wallets subjectId="owner" language="en" />);
  fireEvent.click(screen.getByRole("button", { name: "Wallet" }));
  expect(
    await screen.findByRole("button", { name: /Remove «USD/ }),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Choose currencies" }));
  const search = await screen.findByRole("combobox", {
    name: "Search by code or name",
  });
  fireEvent.change(search, { target: { value: "ruble" } });
  await waitFor(() =>
    expect(screen.queryByRole("option", { name: /USD/ })).toBeNull(),
  );
  fireEvent.click(await screen.findByRole("option", { name: /RUB/ }));
  fireEvent.keyDown(search, { key: "Escape" });
  fireEvent.click(
    await screen.findByRole("button", { name: "Save currencies" }),
  );

  expect(await screen.findByText("Saved.")).toBeTruthy();
  expect(screen.getByRole("button", { name: /Remove «RUB/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: /Remove «USD/ })).toBeTruthy();
  expect(
    subjectApi.billingModuleWalletFindByIdCurrencyPolicyUpdate,
  ).toHaveBeenCalledTimes(1);
  expect(
    subjectApi.billingModuleWalletFindByIdCurrencyPolicyUpdate,
  ).toHaveBeenCalledWith({
    id: "owner",
    billingModuleWalletId: "wallet",
    data: {
      currencyIds: ["usd", "rub"],
    },
  });
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
});
