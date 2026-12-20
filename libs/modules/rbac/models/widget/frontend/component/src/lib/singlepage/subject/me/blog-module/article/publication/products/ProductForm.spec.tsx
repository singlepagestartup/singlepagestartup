/** @jest-environment jsdom */
/**
 * BDD Suite: Publication product form.
 * Given: an author setting a subscription price and billing interval.
 * When: the author submits a price in the selected currency.
 * Then: the form rejects excess precision and sends the accepted decimal amount and interval.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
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

async function choose(field: string, value: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: field }), {
    key: "Enter",
  });
  fireEvent.click(await screen.findByRole("option", { name: value }));
}

beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = jest.fn();
});

it("validates currency precision and sends the selected subscription and exact decimal price", async () => {
  const create = jest
    .mocked(subjectApi.createPublicationProduct)
    .mockResolvedValue(product);
  render(
    <ProductForm
      language="ru"
      subjectId="subject"
      socialModuleProfileId="profile"
      context={context}
      refresh={jest.fn()}
      refreshing={false}
    />,
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Название продукта" }), {
    target: { value: "Серия" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Цена" }), {
    target: { value: "12,345" },
  });
  await choose("Тип покупки", "Подписка");
  await choose("Период подписки", "Год");
  fireEvent.click(screen.getByRole("button", { name: "Создать продукт" }));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "точностью выбранной валюты",
  );
  expect(create).not.toHaveBeenCalled();

  fireEvent.change(screen.getByRole("textbox", { name: "Цена" }), {
    target: { value: "12,34" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Создать продукт" }));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Продукт создан.",
  );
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

it("links to initial store setup from the product workspace", () => {
  render(
    <ProductForm
      language="ru"
      subjectId="subject"
      socialModuleProfileId="profile"
      context={{ ...context, stores: [] }}
      refresh={jest.fn()}
      refreshing={false}
    />,
  );
  const link = screen.getByRole("link", { name: /Создать магазин/ });
  expect(link).toHaveAttribute("href", "/ru/crm/workspace/new");
});
