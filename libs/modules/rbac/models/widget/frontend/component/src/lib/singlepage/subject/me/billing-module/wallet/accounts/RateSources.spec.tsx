/** @jest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { CurrencyRateSources } from "./RateSources";

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    walletAccounts: jest.fn(),
    walletRead: jest.fn(),
    walletCommand: jest.fn(),
  },
}));

beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const currencies = [
  { id: "usd", code: "USD" },
  { id: "rub", code: "RUB" },
];
const source = {
  id: "source",
  pairId: "pair",
  baseCurrencyId: "usd",
  quoteCurrencyId: "rub",
  provider: "feed",
  enabled: true,
  intervalSeconds: 86400,
  through: null,
  pendingThrough: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(api.walletAccounts).mockReturnValue({
    data: { currencies, canManageRateSources: true },
  } as ReturnType<typeof api.walletAccounts>);
  jest.mocked(api.walletRead).mockImplementation(({ data }) => {
    type ReadResult = ReturnType<typeof api.walletRead>;
    const query: Partial<ReadResult> = {
      data: data.operation === "rateSources" ? [source] : [],
      refetch: jest.fn(),
    };
    return query as ReadResult;
  });
});

it("opens a quote currency's incoming source and requests chart data at UTC day boundaries", () => {
  jest.useFakeTimers({ now: Date.parse("2026-03-20T14:12:07.321Z") });
  try {
    render(
      <CurrencyRateSources
        subjectId="operator"
        currencyId="rub"
        language="en"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "History" }));
    expect(api.walletRead).toHaveBeenCalledWith({
      id: "operator",
      data: {
        operation: "candles",
        baseCurrencyId: "usd",
        pairId: "pair",
        provider: "feed",
        priceKind: "reference",
        from: "2026-02-19T00:00:00.000Z",
        to: "2026-03-21T00:00:00.000Z",
        limit: 31,
      },
    });
  } finally {
    jest.useRealTimers();
    jest.restoreAllMocks();
  }
});

it("keeps the open history and confirms a saved edit in a single form", async () => {
  jest.mocked(api.walletCommand).mockResolvedValue({ id: source.id });
  render(<CurrencyRateSources subjectId="operator" language="en" />);

  fireEvent.click(screen.getByRole("button", { name: "History" }));
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.click(screen.getByRole("button", { name: "Save source" }));

  expect(await screen.findByText("Source saved.")).toBeTruthy();
  expect(
    screen.queryByRole("heading", { name: "Edit rate source" }),
  ).toBeNull();
  expect(
    screen.getByRole("heading", { name: "Add a pair or rate source" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("heading", { name: "Daily rates over 30 days" }),
  ).toBeTruthy();
});

it("requests no sources for a subject without the administrator role", () => {
  jest.mocked(api.walletAccounts).mockReturnValue({
    data: { currencies, canManageRateSources: false },
  } as ReturnType<typeof api.walletAccounts>);
  render(<CurrencyRateSources subjectId="member" language="en" />);
  expect(screen.queryByText("Rate sources")).toBeNull();
  expect(api.walletRead).not.toHaveBeenCalled();
});
