/** @jest-environment jsdom */
/**
 * BDD Suite: form fields in model and relation views.
 * Given a field rendered through the shared adapter,
 * when users interact with it, the field preserves its record and value.
 */

import { zodResolver } from "@hookform/resolvers/zod";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";
import { z } from "zod";
import { Component as FormField } from "./index";

jest.mock(
  "@sps/shared-frontend-client-utils/cn",
  () => jest.requireActual("../../../../../frontend/client/utils/src/lib/cn"),
  { virtual: true },
);

jest.mock(
  "@sps/shared-frontend-client-utils",
  () => jest.requireMock("@sps/shared-frontend-client-utils/cn"),
  { virtual: true },
);

it("keeps the association identifiable from its input and label", () => {
  function Placement() {
    const form = useForm({ defaultValues: { quantity: "1" } });
    return (
      <FormProvider {...form}>
        <FormField
          ui="shadcn"
          type="text"
          name="quantity"
          label="Quantity"
          form={form}
          data-module="ecommerce"
          data-relation="orders-to-products"
          data-variant="form-field-default"
          data-id="placement"
        />
      </FormProvider>
    );
  }
  render(<Placement />);
  const field = screen.getByRole("textbox", { name: "Quantity" });
  const wrapper = field.closest(
    '[data-module="ecommerce"][data-relation="orders-to-products"][data-variant="form-field-default"][data-id="placement"]:not([data-model])',
  );
  expect(wrapper?.contains(screen.getByText("Quantity"))).toBe(true);
});

const schema = z.object({
  date: z.date().nullable(),
  datetime: z.date().nullable(),
});

interface ITestFormProps {
  onSubmit: (data: z.output<typeof schema>) => void;
}

function TestForm({ onSubmit }: ITestFormProps) {
  const form = useForm<z.input<typeof schema>>({
    defaultValues: {
      date: new Date("2025-11-10T00:00:00.000Z"),
      datetime: new Date(2025, 9, 9, 14, 20),
    },
    resolver: zodResolver(schema),
  });

  return (
    <FormProvider {...form}>
      <FormField ui="shadcn" type="date" name="date" label="Date" form={form} />
      <FormField
        ui="shadcn"
        type="datetime"
        name="datetime"
        label="Datetime"
        form={form}
      />
      <button type="button" onClick={form.handleSubmit(onSubmit)}>
        Save
      </button>
      <button type="button" onClick={() => form.reset()}>
        Reset
      </button>
    </FormProvider>
  );
}

it("saves a calendar day at UTC midnight alongside an edited datetime", async () => {
  const onSubmit = jest.fn();
  render(<TestForm onSubmit={onSubmit} />);

  const date = screen.getByRole<HTMLInputElement>("textbox", { name: "Date" });
  const datetime = screen.getByRole<HTMLInputElement>("textbox", {
    name: "Datetime",
  });
  expect(date.value).toBe("10.11.2025");
  expect(datetime.value).toBe("09.10.2025 14:20");
  expect(screen.getAllByText("Hours")).toHaveLength(1);
  expect(screen.getAllByText("Minutes")).toHaveLength(1);
  const november = await screen.findByRole("grid", { name: "November 2025" });
  expect(
    within(november).getByRole("gridcell", { selected: true }).textContent,
  ).toBe("10");
  fireEvent.click(
    within(november).getByRole("button", { name: /November 15th, 2025/ }),
  );
  expect(date.value).toBe("15.11.2025");

  fireEvent.change(datetime, { target: { value: "09.10.2025 17:25" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith(
      {
        date: new Date("2025-11-15T00:00:00.000Z"),
        datetime: new Date(2025, 9, 9, 17, 25),
      },
      expect.anything(),
    ),
  );
});

it("rejects an incomplete datetime, clears to null, and restores date and time on reset", async () => {
  const onSubmit = jest.fn();
  render(<TestForm onSubmit={onSubmit} />);

  const datetime = screen.getByRole<HTMLInputElement>("textbox", {
    name: "Datetime",
  });
  const save = screen.getByRole("button", { name: "Save" });

  fireEvent.change(datetime, { target: { value: "19.06.2026 17:2" } });
  fireEvent.click(save);
  await waitFor(() =>
    expect(datetime.getAttribute("aria-invalid")).toBe("true"),
  );
  expect(datetime.value).toBe("19.06.2026 17:2");
  expect(onSubmit).not.toHaveBeenCalled();

  fireEvent.change(datetime, { target: { value: "19.06.2026 17:25" } });
  await screen.findByRole("grid", { name: "June 2026" });
  fireEvent.change(datetime, { target: { value: "" } });
  const june = screen.getByRole("grid", { name: "June 2026" });
  expect(within(june).queryByRole("gridcell", { selected: true })).toBeNull();
  fireEvent.click(save);
  await waitFor(() =>
    expect(onSubmit).toHaveBeenLastCalledWith(
      expect.objectContaining({ datetime: null }),
      expect.anything(),
    ),
  );

  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  const october = screen.getByRole("grid", { name: "October 2025" });
  expect(
    within(october).getByRole("gridcell", { selected: true }).textContent,
  ).toBe("9");
  expect(datetime.value).toBe("09.10.2025 14:20");
});

it("rejects incomplete and impossible days, accepts a leap day, and clears to null", async () => {
  const onSubmit = jest.fn();
  render(<TestForm onSubmit={onSubmit} />);

  const date = screen.getByRole<HTMLInputElement>("textbox", { name: "Date" });
  const save = screen.getByRole("button", { name: "Save" });
  for (const invalid of ["21.0", "01.13.2026", "29.02.2026"]) {
    fireEvent.change(date, { target: { value: invalid } });
    expect(date.value).toBe(invalid);
    await act(async () => {
      fireEvent.click(save);
    });
    expect(date.getAttribute("aria-invalid")).toBe("true");
    expect(onSubmit).not.toHaveBeenCalled();
  }

  fireEvent.change(date, { target: { value: "29.02.2028" } });
  const february = await screen.findByRole("grid", { name: "February 2028" });
  expect(
    within(february).getByRole("gridcell", { selected: true }).textContent,
  ).toBe("29");
  fireEvent.click(save);
  await waitFor(() =>
    expect(onSubmit).toHaveBeenLastCalledWith(
      expect.objectContaining({ date: new Date("2028-02-29T00:00:00.000Z") }),
      expect.anything(),
    ),
  );

  fireEvent.change(date, { target: { value: "" } });
  expect(
    within(february).queryByRole("gridcell", { selected: true }),
  ).toBeNull();
  fireEvent.click(save);
  await waitFor(() =>
    expect(onSubmit).toHaveBeenLastCalledWith(
      expect.objectContaining({ date: null }),
      expect.anything(),
    ),
  );
});
