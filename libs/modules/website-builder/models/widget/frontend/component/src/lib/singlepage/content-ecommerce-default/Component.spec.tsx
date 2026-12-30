/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { Component } from "./Component";
import type { IComponentPropsExtended } from "./interface";
jest.mock("@sps/shared-ui-shadcn", () => ({
  TipTap: ({ value }: { value: string }) => <p>{value}</p>,
}));
jest.mock("@sps/shared-ui-shadcn/tiptap/content", () => ({
  TipTapContent: ({ value }: { value: string }) => <p>{value}</p>,
}));

const props = {
  language: "ru",
  variant: "content-ecommerce-default",
  data: {
    id: "content",
    title: { ru: "Заказы" },
    subtitle: { ru: "Условия оплаты" },
  },
} as IComponentPropsExtended;

it("keeps catalog headings at level two and lets each work page select a single title", () => {
  const view = render(<Component {...props} />);
  expect(
    screen.getByRole("heading", { name: "Заказы", level: 2 }),
  ).toBeTruthy();
  view.rerender(<Component {...props} slots={{ workPage: {} }} />);
  expect(
    screen.getByRole("heading", { name: "Заказы", level: 1 }),
  ).toBeTruthy();
  view.rerender(
    <Component {...props} slots={{ workPage: { title: false } }}>
      <h1>Публикации</h1>
    </Component>,
  );
  expect(screen.getAllByRole("heading")).toHaveLength(1);
  expect(screen.getByText("Условия оплаты")).toBeTruthy();
});

it("keeps the stored explanation available after the deposit form", () => {
  render(
    <Component
      {...props}
      slots={{
        workPage: { title: "Пополнить счёт", detailsLabel: "Подробнее" },
      }}
    >
      <form aria-label="Сумма" />
    </Component>,
  );
  expect(
    screen.getByRole("heading", { name: "Пополнить счёт", level: 1 }),
  ).toBeTruthy();
  const details = screen.getByText("Подробнее").closest("details")!;
  expect(details.textContent).toContain("Условия оплаты");
  expect(
    screen.getByRole("form").compareDocumentPosition(details) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});
