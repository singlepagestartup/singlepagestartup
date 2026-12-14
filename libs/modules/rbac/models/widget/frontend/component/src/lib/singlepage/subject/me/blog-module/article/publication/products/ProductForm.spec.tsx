/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type {
  IPublicationProduct,
  IPublicationProductsContext,
} from "@sps/rbac/models/subject/sdk/model";
import { ProductForm } from "./ProductForm";

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: { createPublicationProduct: jest.fn() },
}));

const storeId = "522f3c45-1e1e-4d38-acad-872f8abe7c9c";
const currencyId = "aac22def-781e-4162-9aba-39a2323fb6f5";
const context: IPublicationProductsContext = {
  products: [],
  stores: [
    { id: storeId, title: { ru: "Магазин автора" }, slug: "author-store" },
  ],
  currencies: [
    {
      id: currencyId,
      title: "Рубль",
      slug: "rub",
      symbol: "₽",
      minorUnitDigits: 2,
    },
  ],
};
const product: IPublicationProduct = {
  productId: "product",
  storeId,
  offerId: "offer",
  title: { ru: "Серия" },
  slug: "series",
  type: "subscription",
  interval: "year",
  prices: [{ currencyId, amount: "12.34" }],
};

it("validates currency precision and sends the selected subscription and exact decimal price", async () => {
  const create = jest
    .mocked(api.createPublicationProduct)
    .mockResolvedValue(product);
  const onCreated = jest.fn();
  render(
    <ProductForm
      language="ru"
      subjectId="subject"
      socialModuleProfileId="profile"
      context={context}
      refresh={jest.fn()}
      refreshing={false}
      onCreated={onCreated}
    />,
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Название продукта" }), {
    target: { value: "Серия" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Цена" }), {
    target: { value: "12,345" },
  });
  fireEvent.change(screen.getByRole("combobox", { name: "Тип покупки" }), {
    target: { value: "subscription" },
  });
  fireEvent.change(screen.getByRole("combobox", { name: "Период подписки" }), {
    target: { value: "year" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Создать продукт" }));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "точностью выбранной валюты",
  );
  expect(create).not.toHaveBeenCalled();

  fireEvent.change(screen.getByRole("textbox", { name: "Цена" }), {
    target: { value: "12,34" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Создать продукт" }));
  await waitFor(() => expect(onCreated).toHaveBeenCalledWith(product));
  expect(create).toHaveBeenCalledWith({
    id: "subject",
    socialModuleProfileId: "profile",
    data: {
      requestId: expect.any(String),
      storeId,
      title: { ru: "Серия" },
      description: undefined,
      amount: "12.34",
      currencyId,
      type: "subscription",
      interval: "year",
    },
  });
});

it("opens initial store setup separately from an unsaved article", () => {
  render(
    <ProductForm
      language="ru"
      subjectId="subject"
      socialModuleProfileId="profile"
      context={{ ...context, stores: [] }}
      refresh={jest.fn()}
      refreshing={false}
      onCreated={jest.fn()}
    />,
  );
  const link = screen.getByRole("link", { name: /Создать магазин/ });
  expect(link).toHaveAttribute("href", "/ru/crm/workspace/new");
  expect(link).toHaveAttribute("target", "_blank");
});
