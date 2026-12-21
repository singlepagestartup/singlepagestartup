/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { queryClient } from "@sps/billing/models/wallet/sdk/client";
import { Component } from "./admin-v2-select-input";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  API_SERVICE_URL: "https://internal.sps.test",
  NEXT_PUBLIC_API_SERVICE_URL: "https://public.sps.test",
}));

const selectedId = "00000000-0000-4000-8000-000000000001";
const searchId = "00000000-0000-4000-8000-000000000002";

function WalletPicker({ isServer }: { isServer: boolean }) {
  const form = useForm({ defaultValues: { walletId: selectedId } });
  const walletId = useWatch({ control: form.control, name: "walletId" });
  return (
    <FormProvider {...form}>
      <Component
        language="en"
        isServer={isServer}
        variant="admin-v2-select-input"
        form={form}
        formFieldName="walletId"
        searchDebounceMs={0}
      />
      <output data-testid="selected-wallet">{walletId}</output>
    </FormProvider>
  );
}

beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView = jest.fn();
});

afterEach(() => {
  queryClient.clear();
  jest.restoreAllMocks();
});

it("keeps the selected wallet and searches by ID through the public SDK host", async () => {
  const requests: URL[] = [];
  jest.spyOn(globalThis, "fetch").mockImplementation(async (request) => {
    const url = new URL(String(request));
    requests.push(url);
    const data = url.pathname.endsWith(selectedId)
      ? { id: selectedId }
      : [{ id: searchId }];
    return new Response(JSON.stringify({ data }), {
      headers: { "Content-Type": "application/json" },
    });
  });

  render(<WalletPicker isServer={false} />);

  const search = await screen.findByPlaceholderText("Select wallet");
  await screen.findByRole("option", { name: selectedId });
  fireEvent.change(search, { target: { value: searchId } });

  await waitFor(() => {
    expect(
      requests.some(
        (url) =>
          url.pathname === "/api/billing/wallets" &&
          decodeURIComponent(url.search).includes(searchId),
      ),
    ).toBe(true);
  });
  expect(
    requests.every((url) => url.origin === "https://public.sps.test"),
  ).toBe(true);
  expect(screen.getByTestId("selected-wallet").textContent).toBe(selectedId);
  fireEvent.click(await screen.findByRole("option", { name: searchId }));
  expect(screen.getByTestId("selected-wallet").textContent).toBe(searchId);
});

it("does not mount a client reader when called in server mode", () => {
  const fetch = jest.spyOn(globalThis, "fetch");
  render(<WalletPicker isServer />);

  expect(screen.queryByPlaceholderText("Select wallet")).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});
