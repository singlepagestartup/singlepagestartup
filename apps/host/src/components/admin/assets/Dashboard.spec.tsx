/** @jest-environment jsdom */
/**
 * BDD Suite: legacy admin module loading.
 * Given: the administrator can open the dashboard.
 * When: they open it and choose a different section.
 * Then: the active module loads and receives its existing navigation props.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { Component as Dashboard } from "./Dashboard";

const mockLoadHost = jest.fn();
const mockLoadBilling = jest.fn();
const mockBillingProps = jest.fn();

jest.mock("@sps/shared-utils", () => ({ ADMIN_BASE_PATH: "/admin" }));
jest.mock("@sps/shared-ui-shadcn", () => ({
  Button: ({
    children,
    onClick,
  }: {
    children: ReactNode;
    onClick: () => void;
  }) => (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  ),
}));
jest.mock("@sps/host/frontend/component", () => {
  mockLoadHost();
  return { AdminComponent: () => <div>Host section</div> };
});
jest.mock("@sps/billing/frontend/component", () => {
  mockLoadBilling();
  return {
    AdminComponent: (props: unknown) => {
      mockBillingProps(props);
      return <div>Billing section</div>;
    },
  };
});

it("loads the selected module only after opening the dashboard", async () => {
  render(<Dashboard language="ru" isServer={false} />);

  expect(mockLoadHost).not.toHaveBeenCalled();
  expect(mockLoadBilling).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Admin" }));
  expect(await screen.findByText("Host section")).toBeTruthy();
  expect(mockLoadHost).toHaveBeenCalledTimes(1);
  expect(mockLoadBilling).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "billing" }));
  expect(await screen.findByText("Billing section")).toBeTruthy();
  expect(mockLoadBilling).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Host section")).toBeNull();
  const { walletHref, transactionHref } = mockBillingProps.mock.lastCall?.[0];
  expect(walletHref("wallet/id")).toBe("/ru/admin/billing/wallet/wallet%2Fid");
  expect(transactionHref("transaction/id")).toBe(
    "/ru/admin/billing/transaction/transaction%2Fid",
  );
});
