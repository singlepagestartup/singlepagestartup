/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Catalog as Component } from "./Catalog";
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
  render(
    <Component
      language="en"
      variant={variant}
      subjectId="seller"
      isServer={false}
    />,
  );
  const create = screen.getByRole("button", {
    name: "Create product and offer",
  });
  const formula = { name: "Offer formula" };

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
  expect(plain[0].data.formula).toBeUndefined();
  expect(plain[0].data.settings.standalone).toBeUndefined();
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
  expect(mockCreate.mock.calls[1][0].data.formula).toBe(expression);
  expect(mockCreate.mock.calls[1][0].data.settings.standalone).toBeUndefined();
});

it("keeps ordinary delivery in the cart and opens a separate order for metered service work", async () => {
  mockCreate.mockReset().mockResolvedValue({ offer: { sku: "DELIVERY" } });
  render(
    <Component
      language="en"
      variant={variant}
      subjectId="seller"
      isServer={false}
    />,
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Product title" }), {
    target: { value: "Delivery" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Kind" }), {
    target: { value: "service" },
  });
  fireEvent.change(screen.getByRole("spinbutton", { name: "USD" }), {
    target: { value: "0" },
  });
  const create = screen.getByRole("button", {
    name: "Create product and offer",
  });
  fireEvent.click(create);
  await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
  expect(mockCreate.mock.calls[0][0].data.settings.standalone).toBeUndefined();
  fireEvent.change(screen.getByRole("textbox", { name: "Offer formula" }), {
    target: { value: "provider_usd" },
  });
  fireEvent.click(create);
  await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(2));
  expect(mockCreate.mock.calls[1][0].data.settings.standalone).toBe(true);
});
