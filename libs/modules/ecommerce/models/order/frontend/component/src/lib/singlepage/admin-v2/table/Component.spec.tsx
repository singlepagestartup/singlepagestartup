/** @jest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { Component } from "./Component";
import type { IModel } from "./interface";

jest.mock(
  "@sps/shared-frontend-components/singlepage/admin-v2/table/Component",
  () => ({ Component: ({ children }: any) => <div>{children}</div> }),
);

jest.mock("../table-row", () => ({
  Component: ({ data }: { data: IModel }) => (
    <input aria-label={data.id} defaultValue={data.id} />
  ),
}));

it("keeps a row's edited value with its order when the table is reordered", () => {
  const first = { id: "order-1" } as IModel;
  const second = { id: "order-2" } as IModel;
  const table = (data: IModel[]) => (
    <Component
      language="en"
      variant="admin-v2-table"
      isServer={false}
      data={data}
    />
  );

  const { rerender } = render(table([first, second]));
  fireEvent.change(screen.getByRole("textbox", { name: first.id }), {
    target: { value: "Edited order" },
  });
  rerender(table([second, first]));

  const [secondRow, firstRow] = screen.getAllByRole(
    "textbox",
  ) as HTMLInputElement[];
  expect(secondRow.value).toBe(second.id);
  expect(firstRow.value).toBe("Edited order");
});
