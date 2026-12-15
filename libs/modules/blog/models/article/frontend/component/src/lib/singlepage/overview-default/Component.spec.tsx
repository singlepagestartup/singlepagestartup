import { renderToStaticMarkup } from "react-dom/server";
import { Component } from "./Component";
const mockWidgetLinks = jest.fn();
jest.mock("../default/Categories", () => ({ Categories: () => null }));
jest.mock("@sps/shared-ui-shadcn", () => ({
  TipTap: ({ value }: any) => <div>{value}</div>,
}));
jest.mock(
  "@sps/blog/relations/articles-to-file-storage-module-files/frontend/component",
  () => ({
    Component: (p: any) =>
      p.variant === "find" ? (
        p.children({ data: [{ id: "media-a" }, { id: "media-b" }] })
      ) : (
        <div>{p.data.id}</div>
      ),
  }),
);
jest.mock(
  "@sps/blog/relations/articles-to-website-builder-module-widgets/frontend/component",
  () => ({
    Component: (p: any) => {
      mockWidgetLinks(p);
      return p.variant === "find" ? (
        p.children({ data: [{ id: "public-teaser" }] })
      ) : (
        <div>{p.data.id}</div>
      );
    },
  }),
);
it("renders the public introduction before the protected slot and only requests default placements", () => {
  const html = renderToStaticMarkup(
    <Component
      isServer={true}
      variant="overview-default"
      language="ru"
      data={
        {
          id: "article",
          title: { ru: "Заголовок" },
          subtitle: { ru: "<strong>Анонс</strong>" },
          description: { ru: "<p>Текст</p>" },
        } as any
      }
    >
      <div>Scoped ordered content</div>
    </Component>,
  );
  expect(html).toContain("Заголовок");
  expect(html).toContain("Анонс");
  expect(html).toContain("Текст");
  expect(html).toContain("media-a");
  expect(html).toContain("media-b");
  expect(html).toContain("Scoped ordered content");
  expect(html).toContain("public-teaser");
  expect(html.indexOf("public-teaser")).toBeLessThan(
    html.indexOf("Scoped ordered content"),
  );
  const queries = mockWidgetLinks.mock.calls.filter(
    ([props]) => props.variant === "find",
  );
  expect(queries).toHaveLength(1);
  expect(queries[0][0].apiProps.params.filters.and).toEqual([
    { column: "articleId", method: "eq", value: "article" },
    { column: "variant", method: "eq", value: "default" },
  ]);
});

/**
 * BDD Scenario: A public Article loads its saved public sections.
 * Given an Article without a scoped content slot.
 * When its overview is composed on the server.
 * Then the association read is restricted to that Article and public links.
 */
it("loads only exact public Article widget associations", () => {
  mockWidgetLinks.mockClear();
  renderToStaticMarkup(
    <Component
      isServer={true}
      variant="overview-default"
      language="ru"
      data={{ id: "public-article", title: { ru: "Открытая статья" } } as any}
    />,
  );
  const props = mockWidgetLinks.mock.calls[0][0];
  expect(props.isServer).toBe(true);
  expect(props.apiProps.params.filters.and).toEqual([
    { column: "articleId", method: "eq", value: "public-article" },
    { column: "variant", method: "eq", value: "default" },
  ]);
});

it("renders one composed section list without a second public lookup", () => {
  mockWidgetLinks.mockClear();
  const html = renderToStaticMarkup(
    <Component
      isServer
      variant="overview-default"
      language="ru"
      data={{ id: "article", title: { ru: "Статья" } } as any}
      articleWidgets={<div>Permission-scoped blocks</div>}
    />,
  );
  expect(html).toContain("Permission-scoped blocks");
  expect(mockWidgetLinks).not.toHaveBeenCalled();
});
