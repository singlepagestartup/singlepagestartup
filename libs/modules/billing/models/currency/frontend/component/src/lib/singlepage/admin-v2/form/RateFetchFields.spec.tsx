/** @jest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";
import type { z } from "zod";
import type { insertSchema } from "@sps/billing/models/currency/sdk/model";
import { rateFetchFormSchema, RateFetchFields } from "./RateFetchFields";

jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@sps/billing/models/currency/sdk/client", () => ({
  api: {
    find: () => ({ data: [], isLoading: false, isFetching: false }),
    findById: () => ({ data: null }),
  },
}));
jest.mock(
  "@sps/billing/models/currency/sdk/model/src/lib/startup/rate-fetch-labels.json",
  () => ({
    ru: { interval: "Интервал проекта" },
  }),
);

beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

function ConfigForm() {
  const form = useForm<z.infer<typeof insertSchema>>({
    defaultValues: { rateFetchEnabled: false, rateFetchIntervalSeconds: 86400 },
  });
  return (
    <FormProvider {...form}>
      <RateFetchFields form={form} language="ru" />
    </FormProvider>
  );
}

it("shows the saved tick and the quote selector only when collection is enabled", async () => {
  render(<ConfigForm />);
  const toggle = screen.getByRole("checkbox");
  expect(screen.queryByRole("spinbutton")).toBeNull();
  fireEvent.click(toggle);
  const interval = screen.getByRole<HTMLInputElement>("spinbutton", {
    name: "Интервал проекта",
  });
  expect(interval.value).toBe("86400");
  expect(await screen.findByText("Валюта котировки")).toBeTruthy();
  fireEvent.change(interval, { target: { value: "300" } });
  fireEvent.click(toggle);
  expect(screen.queryByRole("spinbutton")).toBeNull();
  fireEvent.click(toggle);
  expect(screen.getByRole<HTMLInputElement>("spinbutton").value).toBe("300");
});

it("requires a quote currency and source when enabling the fetch on a new currency", () => {
  const input = {
    slug: "eur",
    symbol: "€",
    title: "Euro",
    rateFetchEnabled: true,
  };
  const schema = rateFetchFormSchema("ru");
  const result = schema.safeParse(input);
  expect(result.error?.issues.map(({ path }) => path)).toEqual([
    ["rateQuoteCurrencyId"],
    ["rateProvider"],
  ]);
  expect(schema.safeParse({ ...input, rateFetchEnabled: false }).success).toBe(
    true,
  );
});
