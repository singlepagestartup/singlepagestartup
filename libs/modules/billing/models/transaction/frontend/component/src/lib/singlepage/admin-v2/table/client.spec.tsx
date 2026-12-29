/** @jest-environment jsdom */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { queryClient } from "@sps/shared-frontend-client-api";
import { Component as Transaction } from "@sps/billing/models/transaction/frontend/component";

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("client-only", () => ({}), { virtual: true });

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  API_SERVICE_URL: "https://internal.sps.test",
  NEXT_PUBLIC_API_SERVICE_URL: "https://public.sps.test",
}));

const route = "/api/billing/transactions";
const id = "00000000-0000-4000-8000-000000000001";
const record = {
  id,
  purpose: "Detached transaction",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  amount: "10",
  advanceAmount: "0",
  kind: "payment",
  operationType: null,
  state: "posted",
};

const defaults = queryClient.getDefaultOptions();

afterEach(() => {
  queryClient.setDefaultOptions(defaults);
  cleanup();
  queryClient.clear();
  jest.restoreAllMocks();
});

it("corrects a detached transaction even when the receipt projection is unavailable", async () => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (request, options) => {
      const path = new URL(String(request)).pathname;
      if (path.startsWith(`${route}/receipts`))
        return new Response(JSON.stringify({ error: "Incomplete receipt" }), {
          status: 422,
          headers: { "Content-Type": "application/json" },
        });
      const data =
        path === route
          ? [record]
          : path === `${route}/${id}`
            ? {
                ...record,
                ...(options?.method === "PATCH"
                  ? JSON.parse((options.body as FormData).get("data") as string)
                  : {}),
              }
            : [];
      return new Response(JSON.stringify({ data }), {
        headers: { "Content-Type": "application/json" },
      });
    });
  render(
    <Transaction variant="admin-v2-table" isServer={false} language="en" />,
  );
  await screen.findByText(record.purpose);
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  await screen.findByDisplayValue(record.purpose);
  fireEvent.change(screen.getByLabelText("Purpose", { exact: true }), {
    target: { value: "Corrected transaction" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() =>
    expect(
      fetch.mock.calls.some(([, options]) => options?.method === "PATCH"),
    ).toBe(true),
  );
  const [request, options] = fetch.mock.calls.find(
    ([, options]) => options?.method === "PATCH",
  )!;
  expect(new URL(String(request)).pathname).toBe(`${route}/${id}`);
  expect(JSON.parse((options?.body as FormData).get("data") as string)).toEqual(
    { purpose: "Corrected transaction" },
  );
  expect(
    fetch.mock.calls.some(([request]) =>
      new URL(String(request)).pathname.startsWith(`${route}/receipts`),
    ),
  ).toBe(false);
});

it("reads the selected receipt and denomination through the public SDK when opening transaction details", async () => {
  const currencyId = "00000000-0000-4000-8000-000000000002";
  const receipt = {
    ...record,
    currencyId,
    walletPosting: null,
    settlement: null,
    fundingPrecision: null,
  };
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (request) => {
      const url = new URL(String(request));
      expect(url.origin).toBe("https://public.sps.test");
      let data: unknown;
      if (url.pathname === `${route}/receipts/${id}`) {
        data = receipt;
      } else if (url.pathname === `/api/billing/currencies/${currencyId}`) {
        data = { id: currencyId, slug: "usd" };
      } else {
        throw new Error(`Unexpected request: ${url.pathname}`);
      }
      return new Response(JSON.stringify({ data }), {
        headers: { "Content-Type": "application/json" },
      });
    });
  render(
    <Transaction
      variant="admin-v2-details"
      transactionId={id}
      isServer={false}
      language="en"
    />,
  );
  await screen.findByDisplayValue("10 USD");
  expect(
    fetch.mock.calls.map(([request]) => new URL(String(request)).pathname),
  ).toEqual([
    `${route}/receipts/${id}`,
    `/api/billing/currencies/${currencyId}`,
  ]);
});

it.each(["/api/billing/transactions-to-currencies", "/api/billing/currencies"])(
  "keeps the transaction visible when %s fails and retries only the missing currency data",
  async (unavailable) => {
    const currencyId = "00000000-0000-4000-8000-000000000002";
    const rows: Record<string, unknown[]> = {
      [route]: [record],
      "/api/billing/transactions-to-currencies": [
        {
          id: "denomination",
          transactionId: id,
          currencyId,
          variant: "denomination",
        },
      ],
      "/api/billing/currencies": [{ id: currencyId, slug: "usd" }],
    };
    let failed = true;
    const requests: string[] = [];
    jest.spyOn(globalThis, "fetch").mockImplementation(async (request) => {
      const path = new URL(String(request)).pathname;
      requests.push(path);
      const denied = failed && path === unavailable;
      return new Response(
        JSON.stringify(
          denied ? { error: "Unavailable" } : { data: rows[path] ?? [] },
        ),
        {
          status: denied ? 403 : 200,
          headers: { "Content-Type": "application/json" },
        },
      );
    });
    queryClient.setDefaultOptions({
      queries: { ...defaults.queries, retry: false },
    });
    render(
      <Transaction variant="admin-v2-table" isServer={false} language="en" />,
    );
    await screen.findByText(record.purpose);
    const retry = await screen.findByRole("button", {
      name: /retry|try again/i,
    });
    expect(screen.getByText(record.purpose)).toBeTruthy();
    expect(screen.getByText(/Currency unavailable/)).toBeTruthy();
    expect(screen.queryByText(/USD/)).toBeNull();
    const before = requests.length;
    failed = false;
    fireEvent.click(retry);
    await screen.findByText(/USD/);
    const retried = requests.slice(before);
    expect(retried).toContain(unavailable);
    expect(retried).not.toContain(route);
    if (unavailable === "/api/billing/currencies")
      expect(retried).not.toContain("/api/billing/transactions-to-currencies");
  },
);
