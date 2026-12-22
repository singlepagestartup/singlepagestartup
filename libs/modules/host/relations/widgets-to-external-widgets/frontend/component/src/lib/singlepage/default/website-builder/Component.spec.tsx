/**
 * BDD Suite: Host public Widget composition.
 *
 * Given: a persisted Website Builder Widget and the current Subject.
 * When: Host resolves the external Widget variant.
 * Then: Website Builder owns the content shell and receives the module form through its child slot.
 */
jest.mock(
  "@sps/website-builder/relations/widgets-to-buttons-arrays/frontend/component",
  () => ({
    Component: (props: any) =>
      props.variant === "find" ? props.children({ data: [] }) : null,
  }),
);
jest.mock("@sps/shared-ui-shadcn", () => ({ TipTap: () => null }));
import { renderToStaticMarkup } from "react-dom/server";
const widgets = [{ id: "website-widget", variant: "content-default" }];
const widgetReads = jest.fn();
const widgetRenders = jest.fn();
const subjectCalls = jest.fn();
const projectWidgetCalls = jest.fn();
let authenticated = true;

jest.mock("@sps/website-builder/models/widget/frontend/component", () => ({
  Component: (props: any) => {
    if (props.variant === "find") {
      widgetReads(props.apiProps);
      return props.children({ data: widgets });
    }
    widgetRenders(props);
    if (props.variant === "content-help-default") {
      const { Component: Help } = jest.requireActual(
        "../../../../../../../../../../website-builder/models/widget/frontend/component/src/lib/singlepage/content-help-default/Component",
      );
      return <Help {...props} />;
    }
    return <section data-variant={props.variant}>{props.children}</section>;
  },
}));
jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: (props: any) => {
    subjectCalls(props);
    return null;
  },
}));
jest.mock("@sps/rbac/models/widget/frontend/component", () => ({
  Component: (props: any) => {
    if (props.variant === "find")
      return props.children({ data: [{ id: "project-widget" }] });
    if (props.variant === "subject-me-profile-settings") {
      projectWidgetCalls(props);
      return <section aria-label="Project chooser" />;
    }
    throw new Error(
      "Public Website Builder content must not render an RBAC Widget wrapper",
    );
  },
}));
jest.mock("@sps/social/models/chat/frontend/component", () => ({
  Component: (props: any) =>
    props.variant === "find" ? (
      props.children({ data: [{ id: "preview-chat" }] })
    ) : (
      <article data-variant={props.variant} data-id={props.data.id}>
        Chat demo
      </article>
    ),
}));
jest.mock("@sps/social/models/profile/frontend/component", () => ({
  Component: () => null,
  EmptyProjectSelect: () => null,
}));
jest.mock("@sps/host/models/page/frontend/component", () => ({
  Component: (props: any) =>
    props.children({
      data: props.url.includes("/social/profiles/")
        ? props.segment === "social.profiles.id"
          ? "profile-id"
          : "chat-id"
        : undefined,
    }),
}));
jest.mock("@sps/website-builder/models/feature/frontend/component", () => ({
  Component: () => null,
}));
import { Component } from "./Component";
const props: any = {
  isServer: true,
  data: { externalWidgetId: "website-widget" },
  language: "en",
  url: "/en/framework",
  apiProps: {
    params: {
      filters: {
        and: [{ column: "widgetId", method: "eq", value: "host-widget" }],
      },
    },
  },
};
beforeEach(() => {
  authenticated = true;
  widgetReads.mockClear();
  widgetRenders.mockClear();
  subjectCalls.mockClear();
  projectWidgetCalls.mockClear();
});
it.each(["content-help-default", "content-hero", "content-default"])(
  "renders its exact persisted %s without cross-module record discovery",
  (variant) => {
    widgets[0].variant = variant;
    const html = renderToStaticMarkup(<Component {...props} />);
    expect(html).toContain(`data-variant="${variant}"`);
    expect(projectWidgetCalls).not.toHaveBeenCalled();
    expect(subjectCalls).not.toHaveBeenCalled();
    expect(widgetReads).toHaveBeenCalledWith({
      params: {
        filters: {
          and: [{ column: "id", method: "eq", value: "website-widget" }],
        },
      },
    });
  },
);

it("mounts the standard cart and account controls in the saved navbar", () => {
  widgets[0].variant = "navbar-default";
  renderToStaticMarkup(<Component {...props} />);
  expect(subjectCalls.mock.calls.map(([call]) => call.variant)).toEqual([
    "me-ecommerce-module-cart-default",
    "me-account",
  ]);
});

it("leaves the Host slot empty for the retired navbar variant", () => {
  widgets[0].variant = "navbar-retired";
  const html = renderToStaticMarkup(<Component {...props} />);
  expect(html).toBe('<section data-variant="navbar-retired"></section>');
  expect(subjectCalls).not.toHaveBeenCalled();
});
