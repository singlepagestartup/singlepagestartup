/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Component } from "./ClientComponent";
import { variant } from "./interface";

const storeId = "12345678-1234-4234-8234-123456789012";
const currencyId = "12345678-1234-4234-8234-123456789013";
const mockCreate = jest.fn();

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    ecommerceModuleCatalogContext: () => ({
      data: {
        stores: [{ id: storeId, title: { en: "Furniture" } }],
        currencies: [{ id: currencyId, title: "USD" }],
        attributes: [],
      },
    }),
    ecommerceModuleOfferCreate: () => ({ mutateAsync: mockCreate }),
  },
}));
jest.mock("./Editor", () => ({ Editor: () => null }));

it("uses the unit price by default and saves a custom physical product formula on request", async () => {
  mockCreate.mockResolvedValue({ offer: { sku: "DESK" } });
  render(<Component variant={variant} subjectId="seller" isServer={false} />);
  const create = screen.getByRole("button", {
    name: "Create product and offer",
  });
  const formula = { name: "Product formula" };

  expect(screen.queryByRole("textbox", formula)).toBeNull();
  fireEvent.change(screen.getByRole("textbox", { name: "Product title" }), {
    target: { value: "Desk" },
  });
  fireEvent.change(screen.getByRole("spinbutton", { name: "USD" }), {
    target: { value: "125" },
  });
  fireEvent.click(create);
  await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
  const [plain] = mockCreate.mock.calls;
  expect(plain[0].data.product).toMatchObject({ kind: "physical" });
  expect(plain[0].data.product).not.toHaveProperty("formula");
  expect(plain[0].data.product).not.toHaveProperty("formulaVersion");
  expect(plain[0].data.prices).toEqual([{ currencyId, amount: "125" }]);

  fireEvent.click(
    screen.getByRole("checkbox", { name: "Use a custom price formula" }),
  );
  const expression = "unit_price * quantity + 10";
  fireEvent.change(screen.getByRole("textbox", formula), {
    target: { value: expression },
  });
  fireEvent.click(create);
  await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(2));
  expect(mockCreate.mock.calls[1][0].data.product.formula).toBe(expression);
});
