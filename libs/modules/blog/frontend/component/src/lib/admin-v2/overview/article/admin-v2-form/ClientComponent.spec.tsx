/** @jest-environment jsdom */
/**
 * BDD Suite: Article placement editor.
 * Given: an article with several Widget placements.
 * When: an administrator opens either end of a placement.
 * Then: the table keeps all placements and opens the selected record by its own ID.
 */
import { render, screen } from "@testing-library/react";
import { Component } from "./ClientComponent";

jest.mock("@sps/blog/models/article/frontend/component", () => ({
  Component: (props: any) =>
    props.articlesToWebsiteBuilderModuleWidgets ? (
      props.articlesToWebsiteBuilderModuleWidgets({
        data: {
          id: "article",
          variant: "overview-with-private-content-default",
        },
      })
    ) : (
      <span>
        {props.variant} {props.data.id}
      </span>
    ),
}));
jest.mock("@sps/website-builder/models/widget/frontend/component", () => ({
  Component: (props: any) => (
    <span>
      {props.variant} {props.data.id}
    </span>
  ),
}));
jest.mock(
  "@sps/blog/relations/articles-to-website-builder-module-widgets/frontend/component",
  () => ({
    Component: (props: any) => (
      <div
        data-testid="placements"
        data-filter={JSON.stringify(props.apiProps.params.filters)}
      >
        {["default", "private"].map((variant) => {
          const row = {
            data: {
              id: variant,
              variant,
              articleId: "article",
              websiteBuilderModuleWidgetId: variant + "-widget",
            },
          };
          return (
            <div key={variant}>
              {props.leftModelAdminForm(row)}
              {props.rightModelAdminForm(row)}
            </div>
          );
        })}
      </div>
    ),
  }),
);
jest.mock("@sps/blog/models/category/frontend/component", () => ({}));
jest.mock("@sps/blog/models/widget/frontend/component", () => ({}));
jest.mock("@sps/file-storage/models/file/frontend/component", () => ({}));
jest.mock("@sps/ecommerce/models/product/frontend/component", () => ({}));
jest.mock(
  "@sps/blog/relations/categories-to-articles/frontend/component",
  () => ({}),
);
jest.mock(
  "@sps/blog/relations/widgets-to-articles/frontend/component",
  () => ({}),
);
jest.mock(
  "@sps/blog/relations/articles-to-ecommerce-module-products/frontend/component",
  () => ({}),
);
jest.mock(
  "@sps/blog/relations/articles-to-file-storage-module-files/frontend/component",
  () => ({}),
);

it("keeps all placements in the same article table and opens each endpoint by its own ID", () => {
  render(<Component isServer={false} language="en" variant="admin-v2-form" />);
  const table = screen.getByTestId("placements");
  expect(JSON.parse(table.dataset.filter!)).toEqual({
    and: [{ column: "articleId", method: "eq", value: "article" }],
  });
  expect(screen.getAllByText("admin-v2-form article")).toHaveLength(2);
  expect(screen.getByText("admin-v2-form private-widget")).toBeTruthy();
  expect(screen.getByText("admin-v2-form default-widget")).toBeTruthy();
});
