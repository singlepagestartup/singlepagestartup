/**
 * BDD Suite: public Host route delegation.
 * Given: a locale and a concrete path.
 * When: Next prepares metadata or renders a route.
 * Then: model readers own document data and unsupported locales return 404.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { api as hostModulePageApi } from "@sps/host/models/page/sdk/server";
import type { Component as HostPage } from "@sps/host/models/page/frontend/component";
import NotFoundPage from "../not-found";
import * as pageRoute from "./page";
const { default: Page, generateMetadata } = pageRoute;
const mockRootLanguage = jest.fn<Promise<string>, []>();
jest.mock("next/root-params", () => ({ language: () => mockRootLanguage() }));
jest.mock("@sps/host/models/page/sdk/server", () => ({
  api: { resolvePageSeo: jest.fn() },
}));
jest.mock("@sps/shared-configuration", () => ({
  internationalization: {
    languages: [{ code: "en" }, { code: "ru" }],
    defaultLanguage: { code: "ru" },
  },
}));
jest.mock("@sps/host/models/page/frontend/component", () => ({
  Component: ({
    variant,
    url,
    language,
  }: Extract<Parameters<typeof HostPage>[0], { variant: "document" }>) => (
    <div data-variant={variant} lang={language}>
      {url}
    </div>
  ),
}));
jest.mock("../../../src/components/admin", () => ({ Component: () => null }));
jest.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
}));
const request = (language: string, url: string[] = []) => ({
  params: Promise.resolve({ language, url }),
});
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(hostModulePageApi.resolvePageSeo).mockResolvedValue({
    metadata: { title: "SEO" },
    page: {
      id: "about-page",
      slug: "about",
      url: "/about",
      title: "About",
      variant: "default",
      language: "en",
      adminTitle: "About",
      createdAt: new Date(0),
      updatedAt: new Date(0),
      description: null,
      className: null,
      metadata: {},
      routeParams: {},
    },
    structuredData: [],
  });
});
it("keeps request-time record reads out of on-demand static generation", () => {
  expect(pageRoute).not.toHaveProperty("generateStaticParams");
  expect(pageRoute).not.toHaveProperty("dynamic", "force-dynamic");
  expect(pageRoute.revalidate).toBe(3600);
  expect(pageRoute.dynamicParams).toBe(true);
});
it("resolves the locale root for SEO and renders the root document", async () => {
  await generateMetadata(request("ru"));
  expect(hostModulePageApi.resolvePageSeo).toHaveBeenCalledWith("/ru");
  const html = renderToStaticMarkup(await Page(request("ru")));
  expect(html).toContain('lang="ru"');
  expect(html).toContain(">/</div>");
});
it("delegates localized SEO to its model SDK", async () => {
  expect(await generateMetadata(request("ru", ["blog", "example"]))).toEqual({
    title: "SEO",
  });
  expect(hostModulePageApi.resolvePageSeo).toHaveBeenCalledWith(
    "/ru/blog/example",
  );
});
it("renders the document model with explicit route inputs", async () => {
  const html = renderToStaticMarkup(await Page(request("en", ["about"])));
  expect(html).toContain('data-variant="document"');
  expect(html).toContain('lang="en"');
  expect(html).toContain("/about");
});
it("rejects unsupported locales before reading SEO", async () => {
  await expect(generateMetadata(request("zz"))).rejects.toThrow("404");
  await expect(Page(request("zz"))).rejects.toThrow("404");
  expect(hostModulePageApi.resolvePageSeo).not.toHaveBeenCalled();
});

it("preserves Next-escaped delimiters without encoding them a second time", async () => {
  await generateMetadata(request("ru", ["blog", "a%2Fb"]));
  expect(hostModulePageApi.resolvePageSeo).toHaveBeenCalledWith(
    "/ru/blog/a%2Fb",
  );
});

it.each([
  ["en", "en", "Page not found"],
  ["ru", "ru", "Страница не найдена"],
  ["unsupported", "ru", "Страница не найдена"],
])(
  "renders the saved 404 and its empty fallback for the %s route",
  async (requested, language, message) => {
    mockRootLanguage.mockResolvedValue(requested);
    const reader = await NotFoundPage();
    expect(reader.props).toMatchObject({ url: "/404", language });
    const saved = reader.props.children({ data: { variant: "default" } });
    expect(saved.props).toMatchObject({
      url: "/404",
      language,
      dataSource: "props",
    });
    const fallback = renderToStaticMarkup(
      reader.props.children({ data: undefined }),
    );
    expect(fallback).toContain(message);
    expect(fallback.match(/<main(?:>|\s)/g)).toHaveLength(1);
  },
);
