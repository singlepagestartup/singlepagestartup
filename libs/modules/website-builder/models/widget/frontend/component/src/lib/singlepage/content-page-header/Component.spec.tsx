import { renderToStaticMarkup } from "react-dom/server";
import { Component as Widget } from "@sps/website-builder/models/widget/frontend/component";
import type { Component as WidgetsToButtonsArrays } from "@sps/website-builder/relations/widgets-to-buttons-arrays/frontend/component";
import type { ComponentProps } from "react";
import type { IModel as ILink } from "@sps/website-builder/relations/widgets-to-buttons-arrays/sdk/model";
import type { IModel } from "@sps/website-builder/models/widget/sdk/model";

type TRelationProps = ComponentProps<typeof WidgetsToButtonsArrays>;

jest.mock("client-only", () => ({}));
jest.mock("server-only", () => ({}));

const mockFind = jest.fn();
jest.mock(
  "@sps/website-builder/relations/widgets-to-buttons-arrays/frontend/component/src/lib/startup/variants",
  () => ({
    variants: {
      find: (props: Extract<TRelationProps, { variant: "find" }>) =>
        props.children?.({ data: mockFind(props.apiProps) }),
      default: (props: Extract<TRelationProps, { variant: "default" }>) => (
        <p data-id={props.data.id}>Project actions</p>
      ),
    },
  }),
);

const widget = {
  id: "header",
  slug: "header",
  variant: "content-page-header",
  adminTitle: "Header",
  createdAt: new Date(0),
  updatedAt: new Date(0),
  title: { en: "Page header" },
  subtitle: {},
  description: {},
  className: "",
  anchor: "",
} satisfies IModel;
const relation = {
  widgetId: widget.id,
  buttonsArrayId: "actions",
  variant: "default",
  className: "",
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

it("renders project action placements in their saved order without reordering the reader data", () => {
  const links: ILink[] = [
    { ...relation, id: "later", orderIndex: 2 },
    { ...relation, id: "first", orderIndex: 1 },
    { ...relation, id: "second", orderIndex: 1 },
  ];
  Object.freeze(links);
  mockFind.mockReturnValue(links);

  const markup = renderToStaticMarkup(
    <Widget
      variant="content-page-header"
      data={widget}
      dataSource="props"
      language="en"
      isServer
    />,
  );
  expect(markup).toContain("Page header");
  expect(mockFind).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [{ column: "widgetId", method: "eq", value: widget.id }],
      },
    },
  });
  expect(markup).toContain(
    '<p data-id="first">Project actions</p><p data-id="second">Project actions</p><p data-id="later">Project actions</p>',
  );
});
