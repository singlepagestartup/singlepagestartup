/** @jest-environment jsdom */

import { fireEvent, render, screen, within } from "@testing-library/react";
import { DateTimePicker } from "./index";

jest.mock(
  "@sps/shared-frontend-client-utils/cn",
  () => ({
    cn: (...values: Array<string | undefined>) =>
      values.filter(Boolean).join(" "),
  }),
  { virtual: true },
);

it("edits a saved date across months without submitting the form", async () => {
  const onChange = jest.fn();
  const onSubmit = jest.fn((event) => event.preventDefault());

  render(
    <form onSubmit={onSubmit}>
      <DateTimePicker value="2025-11-10T14:20:00" onChange={onChange} />
    </form>,
  );

  const november = await screen.findByRole("grid", { name: "November 2025" });
  expect(
    within(november).getByRole("gridcell", { selected: true }).textContent,
  ).toBe("10");

  fireEvent.click(screen.getByRole("button", { name: "Go to the Next Month" }));
  const december = screen.getByRole("grid", { name: "December 2025" });
  fireEvent.click(
    within(december).getByRole("button", { name: /December 15th, 2025/ }),
  );
  expect(onChange).toHaveBeenLastCalledWith(
    new Date(2025, 11, 15, 14, 20).toISOString(),
  );

  fireEvent.click(screen.getByRole("button", { name: "09" }));
  fireEvent.click(screen.getByRole("button", { name: "35" }));
  expect(onChange).toHaveBeenLastCalledWith(
    new Date(2025, 11, 15, 9, 35).toISOString(),
  );
  expect(
    screen.getByRole("button", { name: "09", pressed: true }),
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "35", pressed: true }),
  ).toBeTruthy();
  expect(onSubmit).not.toHaveBeenCalled();
});
