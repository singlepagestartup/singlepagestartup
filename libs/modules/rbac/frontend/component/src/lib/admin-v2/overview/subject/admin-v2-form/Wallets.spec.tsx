/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { api as subjectsToBillingModuleWalletsApi } from "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/client";
import { Wallets } from "./Wallets";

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
  api: { walletAccounts: jest.fn(), walletCommand: jest.fn() },
}));

jest.mock(
  "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/client",
  () => ({
    api: { find: jest.fn() },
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
      ownerId: "owner",
      mode: "single",
      allowedCurrencyIds: ["usd"],
      bank: null,
    },
  ],
};

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  mockActorId = "owner";
  (subjectApi.walletAccounts as jest.Mock).mockReturnValue({ data: overview });
  (subjectApi.walletCommand as jest.Mock).mockResolvedValue({
    id: "new-wallet",
  });
  (subjectsToBillingModuleWalletsApi.find as jest.Mock).mockReturnValue({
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

it("opens a wallet for the signed-in Subject using its account command", async () => {
  render(<Wallets subjectId="owner" language="en" />);
  fireEvent.click(screen.getByRole("button", { name: "Add new" }));
  fireEvent.change(screen.getByLabelText("Account name"), {
    target: { value: "Checking" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Open account" }));

  await waitFor(() =>
    expect(subjectApi.walletCommand).toHaveBeenCalledWith({
      id: "owner",
      data: {
        operation: "create",
        title: "Checking",
        mode: "multi",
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
  expect(screen.queryByText("Account settings")).toBeNull();
  expect(subjectApi.walletAccounts).not.toHaveBeenCalled();
  expect(subjectApi.walletCommand).not.toHaveBeenCalled();
});

it("saves allowed currencies on the selected wallet for its owner", async () => {
  render(<Wallets subjectId="owner" language="en" />);
  fireEvent.click(screen.getByRole("button", { name: "Wallet" }));
  fireEvent.click(screen.getByText("Account settings"));
  expect(screen.getByRole("radio", { name: "USD", checked: true })).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "RUB" }));
  fireEvent.click(screen.getByRole("button", { name: "Save currencies" }));

  expect(await screen.findByText("Saved.")).toBeTruthy();
  expect(screen.getByRole("radio", { name: "RUB", checked: true })).toBeTruthy();
  expect(screen.getByRole("radio", { name: "USD", checked: false })).toBeTruthy();
  expect(subjectApi.walletCommand).toHaveBeenCalledTimes(1);
  expect(subjectApi.walletCommand).toHaveBeenCalledWith({
    id: "owner",
    data: {
      operation: "policy",
      walletId: "wallet",
      mode: "single",
      currencyIds: ["rub"],
    },
  });
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
});
