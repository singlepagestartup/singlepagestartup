import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { websiteContent } from "./content";
import { SiteShell } from "./Site";
import Modules from "./Modules";
import Tokens from "./Tokens";
import { pageContent } from "./Tokens/content";
import {
  frameworkModules,
  filterModules,
  readModuleSlug,
} from "./Modules/content";
test("website shell renders owned navigation and allows explicit content inputs", () => {
  const content = structuredClone(websiteContent);
  content.footer.paragraphs[0] = "Current business explanation";
  const html = renderToStaticMarkup(
    <SiteShell content={content}>
      <section>Content</section>
    </SiteShell>,
  );
  expect(html).toContain("Current business explanation");
  expect(html.match(/<main\b/g)).toHaveLength(1);
  expect(html.match(/<main\b[\s\S]*?<\/main>/)?.[0]).toContain(
    "<section>Content</section>",
  );
  expect(html).toContain(content.labels["navigation-framework"]);
});
test("module search and deep links retain their business context", () => {
  expect(frameworkModules.length).toBeGreaterThan(10);
  expect(filterModules(frameworkModules, "", "платеж").length).toBeGreaterThan(
    0,
  );
  expect(readModuleSlug("/framework/modules/rbac")).toBe("rbac");
  expect(readModuleSlug("/framework/modules/%E0%A4%A")).toBe(
    "invalid-module-route",
  );
  const html = renderToStaticMarkup(<Modules />);
  expect(html.match(/<main\b/g)).toHaveLength(1);
  expect(html).toContain('href="/framework/modules/rbac"');
});
test("the wallet page shows deposit, exchange and charge terms from its own content", () => {
  const html = renderToStaticMarkup(<Tokens />);
  for (const section of [
    pageContent.hero,
    pageContent.deposit,
    pageContent.exchange,
    pageContent.work,
  ]) {
    expect(html).toContain(section.title);
  }
  expect(html).toContain(pageContent.labels["wallet-href"]);
});
