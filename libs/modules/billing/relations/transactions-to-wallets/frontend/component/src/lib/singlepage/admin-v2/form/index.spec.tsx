/** @jest-environment jsdom */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { queryClient } from "@sps/billing/relations/transactions-to-wallets/sdk/client";
import type { IComponentProps as IWalletPickerProps } from "@sps/billing/models/wallet/frontend/component/src/lib/singlepage/admin-v2/select-input/interface";
import { Component } from "./index";

jest.mock("server-only", () => ({}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  API_SERVICE_URL: "https://internal.sps.test",
  NEXT_PUBLIC_API_SERVICE_URL: "https://public.sps.test",
}));
jest.mock(
  "@sps/billing/models/wallet/frontend/component/src/lib/startup/variants",
  () => {
    const { Component: WalletPicker } = jest.requireActual(
      "@sps/billing/models/wallet/frontend/component/src/lib/singlepage/admin-v2/select-input",
    );
    return {
      variants: {
        "admin-v2-select-input": function ProjectWalletPicker(
          props: IWalletPickerProps,
        ) {
          return (
            <fieldset aria-label="Project wallet">
              <WalletPicker {...props} searchDebounceMs={0} />
            </fieldset>
          );
        },
      },
    };
  },
);
const route = "/api/billing/transactions-to-wallets";
const record = {
  id: "00000000-0000-4000-8000-000000000001",
  walletId: "00000000-0000-4000-8000-000000000002",
  transactionId: "00000000-0000-4000-8000-000000000003",
  variant: "sender",
};
const nextWalletId = "00000000-0000-4000-8000-000000000004";

beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView = jest.fn();
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  jest.restoreAllMocks();
});

it("selects a wallet by ID through the project picker and saves both changed fields", async () => {
  const transaction = { id: record.transactionId, purpose: "Transfer" };
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (request, options) => {
      const url = new URL(String(request));
      let data: unknown = record;
      if (url.pathname === "/api/billing/wallets") {
        data = decodeURIComponent(url.search).includes(nextWalletId)
          ? [{ id: nextWalletId }]
          : [];
      } else if (url.pathname.startsWith("/api/billing/wallets/")) {
        data = { id: url.pathname.split("/").at(-1) };
      } else if (url.pathname === "/api/billing/transactions") {
        data = [transaction];
      } else if (
        url.pathname === `/api/billing/transactions/${transaction.id}`
      ) {
        data = transaction;
      } else if (options?.method === "PATCH") {
        data = { ...record, walletId: nextWalletId, variant: "recipient" };
      }
      return new Response(JSON.stringify({ data }), {
        headers: { "Content-Type": "application/json" },
      });
    });

  render(
    <Component
      data={{ id: record.id }}
      variant="admin-v2-form"
      language="en"
      isServer={false}
    />,
  );
  const select = (await screen.findByLabelText("Variant")) as HTMLSelectElement;
  const picker = within(screen.getByRole("group", { name: "Project wallet" }));
  expect(
    (await picker.findByRole("option", { name: record.walletId })).getAttribute(
      "data-is-selected",
    ),
  ).toBe("true");
  expect(select.value).toBe("sender");
  expect(Array.from(select.options, ({ value }) => value)).toEqual(
    expect.arrayContaining([
      "sender",
      "recipient",
      "payer",
      "provider",
      "advance-recipient",
    ]),
  );

  fireEvent.change(picker.getByPlaceholderText("Select wallet"), {
    target: { value: nextWalletId },
  });
  fireEvent.click(await picker.findByRole("option", { name: nextWalletId }));
  fireEvent.change(select, { target: { value: "recipient" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

  await waitFor(() => {
    const mutation = fetch.mock.calls.find(
      ([, options]) => options?.method === "PATCH",
    );
    expect(mutation).toBeDefined();
    const [request, options] = mutation!;
    const url = new URL(String(request));
    expect(url.origin).toBe("https://public.sps.test");
    expect(url.pathname).toBe(`${route}/${record.id}`);
    expect(
      JSON.parse(
        options?.body instanceof FormData
          ? String(options.body.get("data"))
          : String(options?.body),
      ),
    ).toEqual({ walletId: nextWalletId, variant: "recipient" });
  });
  expect(
    fetch.mock.calls.every(
      ([request]) =>
        new URL(String(request)).origin === "https://public.sps.test",
    ),
  ).toBe(true);
});
