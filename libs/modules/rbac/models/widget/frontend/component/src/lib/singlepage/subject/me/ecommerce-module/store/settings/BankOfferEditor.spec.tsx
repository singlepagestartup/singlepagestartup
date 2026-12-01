/** @jest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { BankOfferEditor } from "./BankOfferEditor";

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: { walletRead: jest.fn(), walletCommand: jest.fn() },
}));

it("publishes a replacement bid in the offer's currencies and reloads its dated attributes", async () => {
  const refetch = jest.fn();
  jest.mocked(api.walletRead).mockReturnValue({
    data: [
      {
        id: "offer",
        storeId: "bank",
        storeTitle: "Bank",
        versionId: "original",
        sku: "FX",
        baseCurrencyId: "usd",
        quoteCurrencyId: "rub",
        bid: "90",
        ask: "92",
        fees: [],
        quoteSeconds: 60,
        startsAt: "2026-11-30T12:00:00.000Z",
      },
    ],
    refetch,
  } as unknown as ReturnType<typeof api.walletRead>);
  jest.mocked(api.walletCommand).mockResolvedValue({ id: "replacement" });
  render(
    <BankOfferEditor
      subjectId="staff"
      storeId="bank"
      language="en"
      offer={{ id: "offer", sku: "FX" }}
      currencies={[
        { id: "usd", code: "USD", title: "Dollar", precision: 2 },
        { id: "rub", code: "RUB", title: "Ruble", precision: 2 },
      ]}
    />,
  );
  fireEvent.click(screen.getByText("Bank offers and tariffs"));
  const bid = await screen.findByLabelText(/Bank buys/);
  fireEvent.change(bid, { target: { value: "91,5" } });
  fireEvent.click(screen.getByRole("button", { name: "Publish terms" }));
  await screen.findByText("Published version replacement");
  expect(api.walletCommand).toHaveBeenCalledWith({
    id: "staff",
    data: {
      operation: "publish",
      storeId: "bank",
      offerId: "offer",
      baseCurrencyId: "usd",
      quoteCurrencyId: "rub",
      bid: "91.5",
      ask: "92",
      fees: [],
      quoteSeconds: 60,
    },
  });
  expect(refetch).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/Version original/)).toBeTruthy();
});
