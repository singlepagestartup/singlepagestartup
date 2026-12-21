/** @jest-environment jsdom */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { queryClient } from "@sps/billing/relations/transactions-to-wallets/sdk/client";
import { Component as Wallet } from "@sps/billing/models/wallet/frontend/component";
import type { IComponentProps as IWalletPickerProps } from "@sps/billing/models/wallet/frontend/component/src/lib/singlepage/admin-v2/select-input/interface";
import { useForm } from "react-hook-form";
import { Component } from "./index";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  API_SERVICE_URL: "https://internal.sps.test",
  NEXT_PUBLIC_API_SERVICE_URL: "https://public.sps.test",
}));
jest.mock(
  "@sps/billing/models/transaction/frontend/component/admin-v2-select-input",
  () => ({ Component: () => null }),
);
jest.mock(
  "@sps/billing/models/wallet/frontend/component/src/lib/singlepage/variants",
  () => ({
    variants: {
      "admin-v2-select-input": () => <p>Inherited wallet</p>,
    },
  }),
);
jest.mock(
  "@sps/billing/models/wallet/frontend/component/src/lib/startup/variants",
  () => ({
    variants: {
      "admin-v2-select-input": function ProjectWalletPicker({
        form,
        formFieldName,
      }: IWalletPickerProps) {
        return (
          <input
            aria-label="Project wallet"
            {...form.register(formFieldName)}
          />
        );
      },
    },
  }),
);
jest.mock("@sps/shared-ui-shadcn", () => ({
  ...jest.requireActual(
    "@sps/shared-frontend-components/singlepage/admin-v2/test-utils/shadcn-mocks",
  ).adminV2ShadcnMocks,
  Input: "input",
  Textarea: "textarea",
}));

const route = "/api/billing/transactions-to-wallets";
const record = {
  id: "00000000-0000-4000-8000-000000000001",
  walletId: "00000000-0000-4000-8000-000000000002",
  transactionId: "00000000-0000-4000-8000-000000000003",
  variant: "sender",
};

afterEach(() => {
  cleanup();
  queryClient.clear();
  jest.restoreAllMocks();
});

it("selects and saves a persisted participant role other than the current one", async () => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (_request, options) => {
      const data =
        options?.method === "PATCH"
          ? { ...record, variant: "recipient" }
          : record;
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
  expect(
    (screen.getByLabelText("Project wallet") as HTMLInputElement).value,
  ).toBe(record.walletId);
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
  fireEvent.change(select, { target: { value: "recipient" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() => {
    expect(
      fetch.mock.calls.map(([request, options]) => ({
        path: new URL(String(request)).pathname,
        origin: new URL(String(request)).origin,
        method: options?.method,
        body:
          options?.body instanceof FormData
            ? String(options.body.get("data"))
            : String(options?.body),
      })),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: `${route}/${record.id}`,
          origin: "https://public.sps.test",
          method: "PATCH",
          body: expect.stringContaining("recipient"),
        }),
      ]),
    );
  });
});

it("renders the project picker through the ordinary variant entrypoint", () => {
  function Form() {
    const form = useForm({ defaultValues: { walletId: record.walletId } });
    return (
      <Wallet
        language="en"
        isServer={false}
        variant="admin-v2-select-input"
        form={form}
        formFieldName="walletId"
      />
    );
  }

  render(<Form />);

  expect(
    (screen.getByLabelText("Project wallet") as HTMLInputElement).value,
  ).toBe(record.walletId);
});
