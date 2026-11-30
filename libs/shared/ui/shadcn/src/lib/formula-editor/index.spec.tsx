/** @jest-environment jsdom */
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import * as Dialog from "@radix-ui/react-dialog";
import { FormulaEditor, type IFormulaEditorParameter } from "./index";

const quantity: IFormulaEditorParameter = {
  name: "quantity",
  label: "Order quantity",
  unit: "Items",
  source: "Cart",
  description: "The number of ordered units.",
};

it("updates inline parameter markers without changing the native form value", () => {
  const { container } = render(
    <form>
      <FormulaEditor label="Formula" name="formula" parameters={[quantity]} />
    </form>,
  );
  const field = screen.getByRole("textbox", { name: "Formula" });
  const expression = "  quantity * (2 + .5)\n  + my_rate + quantity_old  ";
  fireEvent.change(field, { target: { value: expression } });

  expect(container.querySelectorAll("[data-formula-parameter]")).toHaveLength(
    1,
  );
  expect(
    container.querySelector("[data-formula-parameter=quantity]")?.textContent,
  ).toBe("quantity");
  expect(new FormData(container.querySelector("form")!).get("formula")).toBe(
    expression,
  );
});

it("shows the parameter sources in help without submitting the form", () => {
  const submit = jest.fn();
  render(
    <form onSubmit={submit}>
      <FormulaEditor label="Formula" parameters={[quantity]} />
    </form>,
  );

  fireEvent.click(screen.getByRole("button", { name: "Formula parameters" }));
  const help = screen.getByRole("dialog", { name: "Formula parameters" });
  expect(within(help).getByText("The number of ordered units.")).toBeTruthy();
  expect(within(help).getByText("Cart")).toBeTruthy();
  expect(within(help).getByText("Items")).toBeTruthy();
  expect(submit).not.toHaveBeenCalled();
});

it("describes the parameter at the caret without moving focus", () => {
  render(
    <Dialog.Root defaultOpen>
      <Dialog.Content>
        <Dialog.Title>Edit attribute</Dialog.Title>
        <Dialog.Description>Update the pricing formula.</Dialog.Description>
        <FormulaEditor
          label="Formula"
          defaultValue="quantity"
          parameters={[quantity]}
        />
      </Dialog.Content>
    </Dialog.Root>,
  );
  const field = screen.getByRole("textbox", { name: "Formula" });
  act(() => field.focus());
  expect(screen.getByRole("tooltip").textContent).toContain("Order quantity");
  expect(document.activeElement).toBe(field);
});
