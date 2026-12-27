/** @jest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { BankOfferEditor } from "./BankOfferEditor";

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: { offerPriceHistory: jest.fn(), publishOfferPrice: jest.fn() },
}));

beforeAll(() => {
  global.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

it("publishes a replacement bid in the offer's currencies and reloads its dated attributes", async () => {
  const refetch = jest.fn();
  jest.mocked(subjectApi.offerPriceHistory).mockReturnValue({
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
        fees: [
          {
            side: "ask",
            value: "1",
            kind: "percentage",
            basis: "source",
            payer: "sender",
            refundable: false,
          },
        ],
        quoteSeconds: 60,
        startsAt: "2026-11-30T12:00:00.000Z",
      },
    ],
    refetch,
  } as unknown as ReturnType<typeof subjectApi.offerPriceHistory>);
  jest
    .mocked(subjectApi.publishOfferPrice)
    .mockResolvedValue({ id: "replacement" });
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
  expect(screen.getByText(/Example fee · RUB → USD · 10 RUB/)).toBeTruthy();
  expect(screen.getByText(/Example fee · USD → RUB · 0 USD/)).toBeTruthy();
  fireEvent.change(bid, { target: { value: "91,5" } });
  fireEvent.click(screen.getByRole("button", { name: "Publish terms" }));
  await screen.findByText("Published version replacement");
  expect(subjectApi.publishOfferPrice).toHaveBeenCalledWith({
    id: "staff",
    data: {
      storeId: "bank",
      offerId: "offer",
      baseCurrencyId: "usd",
      quoteCurrencyId: "rub",
      bid: "91.5",
      ask: "92",
      fees: [
        {
          side: "ask",
          value: "1",
          kind: "percentage",
          basis: "source",
          payer: "sender",
          refundable: false,
        },
      ],
      quoteSeconds: 60,
    },
  });
  expect(refetch).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/Version original/)).toBeTruthy();
});
