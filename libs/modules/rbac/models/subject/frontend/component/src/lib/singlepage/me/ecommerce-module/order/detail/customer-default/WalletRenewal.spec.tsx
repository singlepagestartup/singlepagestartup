/** @jest-environment jsdom */
/**
 * BDD Suite: Wallet renewal cancellation.
 * Given: an eligible subscription paid from a wallet.
 * When: the buyer retries cancellation after a connection failure.
 * Then: the order view confirms the change and removes the cancellation button.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { WalletRenewal } from "./WalletRenewal";

const mockCancelRenewal = jest.fn();
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    ecommerceModuleOrderFindByIdSubscriptionRenewalCancel: (
      ...args: unknown[]
    ) => mockCancelRenewal(...args),
  },
}));

it("offers cancellation for an eligible subscription and confirms the change", async () => {
  const props = { subjectId: "buyer", orderId: "order", language: "en" };
  const { rerender } = render(<WalletRenewal {...props} enabled={false} />);
  expect(screen.queryByRole("button")).toBeNull();

  mockCancelRenewal
    .mockRejectedValueOnce(new Error("Connection failed"))
    .mockResolvedValueOnce({ orderId: props.orderId });
  rerender(<WalletRenewal {...props} enabled scheduled />);
  expect(
    screen.getByText(
      "Automatic wallet payment is scheduled for the next period.",
    ),
  ).toBeVisible();
  const button = screen.getByRole("button", {
    name: "Turn off automatic renewal",
  });
  fireEvent.click(button);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Could not turn off automatic renewal.",
  );
  fireEvent.click(button);
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Automatic renewal is off",
  );
  expect(mockCancelRenewal).toHaveBeenLastCalledWith({
    id: props.subjectId,
    ecommerceModuleOrderId: props.orderId,
  });
  expect(screen.queryByRole("button")).toBeNull();
});
