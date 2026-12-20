/**
 * @jest-environment jsdom
 * @jest-environment-options {"customExportConditions":["node","node-addons"]}
 */
/** Given a saved CRM form list, its frame link and the linked content widget
 * must both remain selectable when Host renders the form slot. */
import { renderToStaticMarkup } from "react-dom/server";
import { Component } from "./widget";

const mockFrame = {
  id: "frame-link",
  variant: "default",
  widgetId: "crm-widget",
  websiteBuilderModuleWidgetId: "content-widget",
};
const mockLookup = jest.fn();
jest.mock(
  "@sps/crm/relations/widgets-to-website-builder-module-widgets/frontend/component",
  () => ({
    Component: (props: any) => {
      if (props.variant === "find")
        return props.children({ data: [mockFrame] });
      const { Component: Placement } = jest.requireActual(
        "@sps/crm/relations/widgets-to-website-builder-module-widgets/frontend/component/src/lib/singlepage/default/Component",
      );
      return <Placement {...props} />;
    },
  }),
);
jest.mock("@sps/website-builder/models/widget/frontend/component", () => ({
  Component: (props: any) => {
    if (props.variant === "find") {
      mockLookup(props.apiProps.params.filters.and);
      return props.children({
        data: [{ id: "content-widget", variant: "content-form" }],
      });
    }
    const { Component: Frame } = jest.requireActual(
      "@sps/website-builder/models/widget/frontend/component/src/lib/singlepage/content-form/Component",
    );
    return <Frame {...props} />;
  },
}));
jest.mock("@sps/crm/relations/widgets-to-forms/frontend/component", () => ({
  Component: () => <form aria-label="Request" />,
}));
jest.mock("@sps/crm/models/form/frontend/component", () => ({}));
jest.mock("@sps/rbac/models/subject/frontend/component", () => ({}));
jest.mock("@sps/shared-ui-shadcn", () => ({ TipTap: () => null }));

it("keeps the form in the linked Website Builder widget under the CRM relation ID", () => {
  const html = renderToStaticMarkup(
    <Component
      isServer
      language="ru"
      url="/"
      variant="form-list-default"
      data={{ id: "crm-widget" } as any}
    />,
  );
  const doc = new DOMParser().parseFromString(html, "text/html");
  expect(mockLookup).toHaveBeenCalledWith([
    { column: "id", method: "eq", value: "content-widget" },
  ]);
  const form = doc.querySelector("form");
  const widget = form?.closest(
    '[data-module="website-builder"][data-model="widget"][data-variant="content-form"]',
  );
  expect(widget?.getAttribute("data-id")).toBe("content-widget");
  const placement = widget?.closest(
    '[data-module="crm"][data-relation="widgets-to-website-builder-module-widgets"][data-variant="default"]',
  );
  expect(placement?.getAttribute("data-id")).toBe("frame-link");
});
