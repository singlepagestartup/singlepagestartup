/** @jest-environment jsdom */
import { PassThrough } from "node:stream";
import { setImmediate, clearImmediate } from "node:timers";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { renderToPipeableStream } from "react-dom/server.node";
import { api, queryClient } from "@sps/billing/models/wallet/sdk/client";
import { Component } from "@sps/billing/models/wallet/frontend/component";

jest.mock("server-only", () => ({}));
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
  Object.assign(globalThis, { setImmediate, clearImmediate });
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
      : url.pathname.endsWith(searchId)
        ? { id: searchId }
        : decodeURIComponent(url.search).includes(searchId)
          ? [{ id: searchId }]
          : [];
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

it("does not mount a client reader when called in server mode", async () => {
  const fetch = jest.spyOn(globalThis, "fetch");
  const find = jest.spyOn(api, "find");
  const findById = jest.spyOn(api, "findById");
  const output = new PassThrough();
  const chunks: Buffer[] = [];
  const html = await new Promise<string>((resolve, reject) => {
    output.on("data", (chunk: Buffer) => chunks.push(chunk));
    output.on("end", () => resolve(Buffer.concat(chunks).toString()));
    output.on("error", reject);
    const stream = renderToPipeableStream(<WalletPicker isServer />, {
      onAllReady: () => stream.pipe(output),
      onError: reject,
    });
  });

  expect(html).toContain(selectedId);
  expect(html).not.toContain("Select wallet");
  expect(find).not.toHaveBeenCalled();
  expect(findById).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});
