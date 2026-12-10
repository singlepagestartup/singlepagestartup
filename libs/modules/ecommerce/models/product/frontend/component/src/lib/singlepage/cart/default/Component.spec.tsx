/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { TIPTAP_EMPTY_DOC } from "@sps/shared-utils";
import { Component } from "./Component";
import { Component as CartProduct } from "./index";

const mockReader = jest.fn();
jest.mock("@sps/ecommerce/models/product/sdk/client", () => ({
  Provider: () => null,
  api: {},
}));
jest.mock("@sps/ecommerce/models/product/sdk/server", () => ({ api: {} }));
jest.mock("@sps/shared-frontend-components/singlepage/default", () => ({
  Component: () => {
    mockReader();
    return null;
  },
}));

jest.mock("@sps/ui-adapter", () => ({ Icon: () => null }));
jest.mock(
  "@sps/ecommerce/relations/products-to-file-storage-module-files/frontend/component",
  () => ({
    Component: ({ children }: any) => children?.({ data: [] }) ?? null,
  }),
);

const props: any = {
  isServer: false,
  variant: "cart-default",
  language: "en",
  data: {
    id: "product",
    slug: "chair",
    title: { en: "Chair" },
    shortDescription: { en: "Oak chair", ru: "Дубовый стул" },
  },
};

it("keeps the localized description beneath its title and above cart controls", () => {
  render(
    <Component {...props}>
      <button type="button">Quantity and currency</button>
    </Component>,
  );
  const title = screen.getByRole("heading", { name: "Chair" });
  const description = screen.getByText("Oak chair");
  const controls = screen.getByRole("button", {
    name: "Quantity and currency",
  });
  expect(description.textContent).toBe("Oak chair");
  expect(description.tagName).toBe("P");
  expect(description.classList.contains("text-xs")).toBe(true);
  expect(description.classList.contains("leading-4")).toBe(true);
  expect(
    title.compareDocumentPosition(description) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(
    description.compareDocumentPosition(controls) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(screen.queryByText("Дубовый стул")).toBeNull();
});

it("renders legacy editor JSON as an unformatted paragraph", () => {
  const shortDescription = JSON.stringify({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Oak chair", marks: [{ type: "bold" }] },
        ],
      },
    ],
  });
  render(
    <Component
      {...props}
      data={{ ...props.data, shortDescription: { en: shortDescription } }}
    />,
  );
  expect(screen.getByText("Oak chair").tagName).toBe("P");
  expect(screen.queryByRole("strong")).toBeNull();
});

it.each([undefined, "", TIPTAP_EMPTY_DOC])(
  "omits an absent or empty short description",
  (description) => {
    render(
      <Component
        {...props}
        data={{ ...props.data, shortDescription: { en: description } }}
      />,
    );
    expect(screen.queryByRole("paragraph")).toBeNull();
    expect(screen.getByRole("heading", { name: "Chair" })).toBeTruthy();
  },
);

it("renders supplied display fields and the order link directly from the variant entry point", () => {
  render(
    <CartProduct
      variant="cart-default"
      dataSource="props"
      isServer={false}
      language="en"
      data={{
        id: "product",
        slug: "chair",
        title: { en: "Chair" },
        shortDescription: {},
        type: "one_off",
      }}
      productHref="/en/ecommerce/products/chair?offer=chosen#order-owned"
    />,
  );

  expect(mockReader).not.toHaveBeenCalled();
  expect(screen.getByRole("link", { name: "Chair" }).getAttribute("href")).toBe(
    "/en/ecommerce/products/chair?offer=chosen#order-owned",
  );
});
