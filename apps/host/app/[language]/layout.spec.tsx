/**
 * BDD Suite: root document language.
 * Given: the route supplies the requested locale.
 * When: RootLayout prepares the HTML shell.
 * Then: the HTML document uses the requested language.
 */
import { useCookies } from "react-cookie";
import { renderToStaticMarkup } from "react-dom/server";
import { NEXT_PUBLIC_HOST_SERVICE_URL } from "@sps/shared-utils";
import RootLayout, { metadata } from "./layout";

jest.mock("../../styles/fonts.css", () => ({}));
jest.mock("../../styles/tailwind.css", () => ({}));
jest.mock("../fonts", () => ({
  fonts: {
    defaultFont: { variable: "default" },
    primaryFont: { variable: "primary" },
  },
}));
jest.mock("@sps/shared-configuration", () => ({
  internationalization: {
    languages: [{ code: "en" }, { code: "ru" }],
    defaultLanguage: { code: "en" },
  },
}));
jest.mock("@sps/ui-adapter/toast", () => ({ Toaster: () => null }));
jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: () => null,
}));
jest.mock("../../src/components/admin/access", () => ({
  PublicReadPermission: ({ children }: { children: React.ReactNode }) =>
    children,
}));
jest.mock("../../src/components/revalidation", () => ({
  Component: () => null,
}));
jest.mock("@sps/shared-third-parties", () => ({ YandexMetrika: () => null }));
jest.mock("@next/third-parties/google", () => ({
  GoogleAnalytics: () => null,
  GoogleTagManager: () => null,
}));

it("returns a Russian HTML shell for a localized path", async () => {
  const result = await RootLayout({
    children: <main>Article</main>,
    params: Promise.resolve({ language: "ru" }),
  });
  expect(result.type).toBe("html");
  expect(result.props.lang).toBe("ru");
});

it("advertises public Markdown search in root metadata", () => {
  expect(metadata.other).toMatchObject({
    "agent:instructions": expect.stringContaining("Markdown"),
    "agent:endpoint": new URL(
      "/.well-known/search?q={query}",
      NEXT_PUBLIC_HOST_SERVICE_URL,
    ).href,
    "agent:method": "GET",
    "agent:documentation":
      "https://developers.cloudflare.com/ai-search/how-to/search-for-agents/",
  });
});

it("allows the separately routed admin without a Page record", async () => {
  const result = await RootLayout({
    children: null,
    params: Promise.resolve({ language: "en" }),
  });
  expect(result.props.lang).toBe("en");
});

it("provides the cookie context used by signed-in widgets", async () => {
  function SubjectWidget() {
    useCookies(["rbac.subject.jwt"]);
    return <span>Account navigation</span>;
  }

  const result = await RootLayout({
    children: <SubjectWidget />,
    params: Promise.resolve({ language: "ru" }),
  });

  expect(renderToStaticMarkup(result)).toContain("Account navigation");
});
