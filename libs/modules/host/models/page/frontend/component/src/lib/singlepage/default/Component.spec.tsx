/**
 * @jest-environment jsdom
 * @jest-environment-options {"customExportConditions":["node","node-addons"]}
 */
/**
 * BDD Suite: Page-owned Layout Widget composition.
 *
 * Given: persisted Page, Layout and Widget relation records and a current Page URL.
 * When: the Page composes its Layout slots.
 * Then: route data stays in Host Page/Widget composition and Layout receives ready nodes.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "@sps/host/models/page/frontend/component";
import { Component as Layout } from "@sps/host/models/layout/frontend/component";

const layoutProps = jest.fn();
const layoutLinkProps = jest.fn();
const layoutWidgetProps = jest.fn();
const slotReads = jest.fn();
const widgetReads = jest.fn();
const widgetProps = jest.fn();
const pageWidgetProps = jest.fn();
let loading: "links" | "widgets" | "external" | "empty" | undefined;
const links = {
  default: [
    { id: "header-link", layoutId: "layout-id", widgetId: "header-widget" },
  ],
  additional: [
    { id: "footer-link", layoutId: "layout-id", widgetId: "footer-widget" },
  ],
};

jest.mock("../variants", () => ({
  variants: {
    default: jest.requireActual("./Component").Component,
    noindex: jest.requireActual("../noindex/Component").Component,
  },
}));
jest.mock("@sps/host/relations/pages-to-layouts/frontend/component", () => ({
  Component: (props: any) => {
    if (props.variant === "find")
      return props.children({
        data: [{ id: "page-layout-link", layoutId: "layout-id" }],
      });
    layoutLinkProps(props);
    const { Component } = jest.requireActual(
      "../../../../../../../../relations/pages-to-layouts/frontend/component/src/lib/singlepage/default/Component",
    );
    return <Component {...props} />;
  },
}));
jest.mock("@sps/host/models/layout/frontend/component", () => ({
  Component: (props: any) => {
    if (props.variant === "find")
      return props.children({
        data: [{ id: "layout-id", variant: "default" }],
      });
    layoutProps(props);
    const { Component } = jest.requireActual(
      "../../../../../../../layout/frontend/component/src/lib/singlepage/default/Component",
    );
    return <Component {...props} />;
  },
}));
jest.mock("@sps/host/relations/layouts-to-widgets/frontend/component", () => ({
  Component: (props: any) => {
    if (props.variant === "find") {
      slotReads(props);
      if (loading === "links") return props.skeleton ?? null;
      if (loading === "empty") return props.children({ data: [] });
      const slot = props.apiProps.params.filters.and.find(
        (filter: any) => filter.column === "variant",
      ).value;
      return props.children({ data: links[slot as keyof typeof links] });
    }
    layoutWidgetProps(props);
    const { Component } = jest.requireActual(
      "../../../../../../../../relations/layouts-to-widgets/frontend/component/src/lib/singlepage/default/Component",
    );
    return <Component {...props} />;
  },
}));
jest.mock("@sps/host/models/widget/frontend/component", () => ({
  Component: (props: any) => {
    if (props.variant === "find") {
      const id = props.apiProps.params.filters.and.find(
        (filter: any) => filter.column === "id",
      ).value;
      widgetReads(id);
      if (loading === "widgets") return props.skeleton ?? null;
      return props.children({ data: [{ id, variant: "default" }] });
    }
    widgetProps(props);
    if (loading === "external") return props.skeleton ?? null;
    return <span data-widget={props.data.id}>{props.data.id}</span>;
  },
}));
jest.mock("@sps/host/relations/pages-to-widgets/frontend/component", () => ({
  Component: (props: any) => {
    if (props.variant === "find") {
      return props.children({
        data: [
          { id: "content-link", variant: "default" },
          { id: "hidden-link", variant: "hidden", widgetId: "header-widget" },
        ],
      });
    }
    pageWidgetProps(props);
    if (props.data.id === "content-link")
      return <article>Page content</article>;

    const variants = {
      default: jest.requireActual(
        "../../../../../../../../relations/pages-to-widgets/frontend/component/src/lib/singlepage/default/Component",
      ).Component,
      hidden: jest.requireActual(
        "../../../../../../../../relations/pages-to-widgets/frontend/component/src/lib/singlepage/hidden/Component",
      ).Component,
    };
    const Variant = variants[props.variant as keyof typeof variants];
    return <Variant {...props} />;
  },
}));

beforeEach(() => {
  loading = undefined;
  for (const spy of [
    layoutProps,
    layoutLinkProps,
    layoutWidgetProps,
    slotReads,
    widgetReads,
    widgetProps,
    pageWidgetProps,
  ])
    spy.mockClear();
});

it("keeps the noindex page and footer placement independently identifiable", () => {
  const html = renderToStaticMarkup(
    <Page
      isServer
      variant="noindex"
      dataSource="props"
      data={{ id: "page-id", variant: "noindex" } as any}
      language="ru"
      url="/"
    />,
  );
  const doc = new DOMParser().parseFromString(html, "text/html");
  const page = doc.querySelector(
    '[data-module="host"][data-model="page"][data-variant="noindex"]',
  );
  expect(page?.getAttribute("data-id")).toBe("page-id");
  expect(
    page
      ?.querySelector(
        '[data-relation="layouts-to-widgets"][data-variant="additional"] [data-widget="footer-widget"]',
      )
      ?.closest("[data-relation]")
      ?.getAttribute("data-id"),
  ).toBe("footer-link");
});

it("keeps a single navigation placeholder above the page until the layout resolves", () => {
  function render(state: typeof loading) {
    loading = state;
    const html = renderToStaticMarkup(
      <Page
        isServer
        variant="default"
        dataSource="props"
        data={{ id: "page-id" } as any}
        language="ru"
        url="/"
      />,
    );
    return new DOMParser().parseFromString(html, "text/html");
  }
  for (const state of ["links", "widgets", "external"] as const) {
    const doc = render(state);
    expect(doc.querySelectorAll('[aria-hidden="true"]')).toHaveLength(1);
    expect(
      doc
        .querySelector('[aria-hidden="true"]')
        ?.compareDocumentPosition(doc.querySelector("article")!),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  }
  for (const state of ["empty", undefined] as const) {
    const doc = render(state);
    expect(doc.querySelector('[aria-hidden="true"]')).toBeNull();
    expect(doc.querySelector("article")).not.toBeNull();
  }
});

it.each([true, false])(
  "composes persisted slots without giving Layout the URL (isServer=%s)",
  (isServer) => {
    const url = "/social/chats/chat-id/threads/thread-id";
    const html = renderToStaticMarkup(
      <Page
        {...({
          isServer,
          variant: "default",
          data: { id: "page-id" },
          language: "ru",
          url,
        } as any)}
      />,
    );
    expect(html.indexOf("header-widget")).toBeLessThan(
      html.indexOf("Page content"),
    );
    expect(html.indexOf("Page content")).toBeLessThan(
      html.indexOf("footer-widget"),
    );
    expect(html.match(/data-widget="header-widget"/g)).toHaveLength(1);
    expect(html.match(/data-widget="footer-widget"/g)).toHaveLength(1);
    expect(html).not.toContain("hidden-link");
    expect(widgetReads.mock.calls).toEqual([
      ["header-widget"],
      ["footer-widget"],
    ]);
    expect(slotReads).toHaveBeenCalledTimes(2);
    for (const [call] of [
      ...layoutProps.mock.calls,
      ...layoutLinkProps.mock.calls,
      ...layoutWidgetProps.mock.calls,
      ...pageWidgetProps.mock.calls,
      ...widgetProps.mock.calls,
    ])
      expect(call.dataSource).toBe("props");
    for (const [call] of [
      ...layoutProps.mock.calls,
      ...layoutLinkProps.mock.calls,
      ...layoutWidgetProps.mock.calls,
    ])
      expect(call).not.toHaveProperty("url");
    for (const [call] of widgetProps.mock.calls) {
      expect(call).toEqual(
        expect.objectContaining({ url, language: "ru", isServer }),
      );
      expect(call).not.toHaveProperty("routeParams");
    }
    expect(
      slotReads.mock.calls.map(([call]) => call.apiProps.params.filters.and),
    ).toEqual([
      [
        { column: "layoutId", method: "eq", value: "layout-id" },
        { column: "variant", method: "eq", value: "default" },
      ],
      [
        { column: "layoutId", method: "eq", value: "layout-id" },
        { column: "variant", method: "eq", value: "additional" },
      ],
    ]);
  },
);

it("keeps the ordinary Layout relation fallback when Page slots are not supplied", () => {
  const html = renderToStaticMarkup(
    <Layout
      {...({
        isServer: true,
        variant: "default",
        data: { id: "layout-id" },
        language: "en",
      } as any)}
    >
      Standalone content
    </Layout>,
  );
  expect(html).toContain("header-widget");
  expect(html).toContain("Standalone content");
  expect(html).toContain("footer-widget");
  expect(slotReads).toHaveBeenCalledTimes(2);
  for (const [call] of layoutWidgetProps.mock.calls)
    expect(call).not.toHaveProperty("url");
  for (const [call] of widgetProps.mock.calls)
    expect(call).not.toHaveProperty("url");
});
