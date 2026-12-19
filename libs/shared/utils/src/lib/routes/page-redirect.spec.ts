/**
 * Given saved redirects and inactive metadata, when a Page is edited or served,
 * only concrete, local paths with a terminating redirect chain are eligible.
 */
import {
  localizedRedirectPath,
  pageRedirectError,
  resolvePageRedirect,
} from "./page-redirect";

const languages = ["en", "ru"];
function page(url: string, redirectTo: string, redirectStatus = 301) {
  return {
    url,
    variant: "redirect",
    metadata: { indexing: { redirectTo, redirectStatus } },
  };
}

describe("Page redirects", () => {
  it.each(["default", "hidden", "noindex", "draft", "landing"])(
    "ignores inactive metadata on %s",
    (variant) => {
      const source = { ...page("/a", "/a"), variant };
      expect(pageRedirectError(source, languages)).toBeUndefined();
      expect(resolvePageRedirect("/a", [source], languages)).toBeUndefined();
    },
  );

  it.each([
    "",
    "//example.com",
    "https://example.com",
    "/api/token",
    "/ru/admin",
    "/bad%2fpath",
    "/a/../b",
    "/a/%2e%2e/b",
    "/%5Cevil",
    "/bad\npath",
    "/posts/[slug]",
    "/%",
  ])("rejects %j on save and on read", (to) => {
    const source = page("/a", to);
    expect(pageRedirectError(source, languages)).toBeTruthy();
    expect(resolvePageRedirect("/a", [source], languages)).toBeUndefined();
  });

  it("rejects placeholder sources and unknown status codes", () => {
    expect(
      pageRedirectError(page("/posts/[blog.articles.slug]", "/"), languages),
    ).toBeTruthy();
    expect(pageRedirectError(page("/a", "/", 302), languages)).toBeTruthy();
  });

  it("does not let encoded aliases take over another Page or disguise a locale", () => {
    expect(
      pageRedirectError(page("/%66oo", "/elsewhere"), languages),
    ).toBeTruthy();
    expect(
      resolvePageRedirect("/foo", [page("/%66oo", "/elsewhere")], languages),
    ).toBeUndefined();
    expect(
      resolvePageRedirect("/%66oo", [page("/foo", "/elsewhere")], languages),
    ).toBeUndefined();
    expect(
      pageRedirectError(page("/bar", "/%65n/foo"), languages, [
        page("/en/foo", "/bar"),
      ]),
    ).toBeTruthy();
    expect(localizedRedirectPath("/%65n/foo", languages, "ru")).toBeUndefined();
  });

  it("checks indirect loops across locales, escapes and query strings", () => {
    const pages = [
      page("/a", "/ru/b?x=1"),
      page("/b", "/c"),
      page("/c", "/en/%61/#x"),
    ];
    expect(pageRedirectError(pages[0], languages, pages.slice(1))).toMatch(
      /loop/,
    );
    expect(resolvePageRedirect("/a", pages, languages)).toBeUndefined();
  });

  it("matches the concrete old URL only and keeps the configured first hop", () => {
    const pages = [page("/новости", "/en/news#today", 308), page("/news", "/")];
    expect(
      resolvePageRedirect(encodeURI("/новости"), pages, languages),
    ).toEqual({ status: 308, destination: "/en/news#today" });
    expect(
      resolvePageRedirect("/новости/item", pages, languages),
    ).toBeUndefined();
    expect(localizedRedirectPath("/en/news#today", languages, "ru")).toBe(
      "/en/news",
    );
    expect(localizedRedirectPath("/", languages, "ru")).toBe("/ru");
  });
});
