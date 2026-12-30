import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { stringify } from "yaml";
import { WorkspacePage } from "../components/WorkspacePage";
import {
  templates,
  samples,
} from "../../design/singlepage/content-blocks/page-examples";
import { resolveProductSections } from "./pages";
import { parseBlockPage, serializeBlockPage, pageSourceLimit } from "./blocks";
import { parseProductCatalog } from "./catalog";
import { extensionProduct } from "../../../../../tools/studio/products/fixtures/catalog";
import { validateProductSectionFiles } from "../../../../../tools/studio/products/validate";

const file = "example/website/course.page.yaml";
const section = {
  id: "website",
  title: "Сайт",
  pages: [{ id: "landing", title: "Курс", source: file, children: [] }],
};
function resolve(source: string) {
  return resolveProductSections([section], "startup", {
    components: {},
    markdown: {},
    files: new Set(),
    blockPages: { [`startup/${file}`]: source },
  })[0].pages[0];
}

describe("project-owned pages from Workspace Design", () => {
  test("each template survives editing, serialization and rendering through the catalog", () => {
    for (const page of Object.values(templates)) {
      const next = { ...page, blocks: [...page.blocks].reverse() };
      const resolved = resolve(serializeBlockPage(next));
      expect(resolved.kind).toBe("blocks");
      expect(resolved.blockPage).toEqual(next);
      const markup = renderToStaticMarkup(<WorkspacePage page={resolved} />);
      expect(
        [...markup.matchAll(/data-page-block="([^"]+)"/g)].map(
          (match) => match[1],
        ),
      ).toEqual(next.blocks.map((block) => block.type));
      expect(markup).not.toContain("Настроить");
    }
  });
  test("a startup file works without React source and keeps project links", async () => {
    const path = new URL(
      "../../../../../tools/studio/products/fixtures/startup/",
      import.meta.url,
    );
    const catalog = parseProductCatalog(
      stringify({
        schema: "singlepagestartup.product-catalog.v2",
        products: [extensionProduct],
      }),
      "startup",
    );
    await validateProductSectionFiles(catalog, path.pathname);
    const page = resolve(readFileSync(new URL(file, path), "utf8"));
    const markup = renderToStaticMarkup(
      <WorkspacePage
        page={page}
        resolveLink={() => ({ href: "/project/checkout", target: "_top" })}
      />,
    );
    expect(markup).toContain("Программа курса");
    expect(markup).toContain('data-density="compact"');
    expect(markup).toContain('href="/project/checkout"');
    expect(markup).toContain('target="_top"');
    expect(() =>
      resolveProductSections([section], "startup", {
        components: {},
        markdown: {},
        files: new Set([file]),
        blockPages: { [`singlepage/${file}`]: "" },
      }),
    ).toThrow("Missing product page: startup/");
  });
  test("rejects malformed, oversized, unsafe or unknown page data", () => {
    for (const block of [
      { type: "html", title: "Unknown" },
      { ...samples.navigation, script: "alert()" },
      { ...samples.hero, image: "https://example.org/pixel.png" },
      { ...samples.hero, image: "/workspace-assets/startup/../private.png" },
      { ...samples.chart, items: [{ label: "X", value: -1 }] },
      ...[
        "javascript:alert(1)",
        "//other.test",
        "/\\other.test",
        "/workspace-products/%",
        "data:,html",
      ].map((href) => ({ ...samples.contact, href })),
    ])
      expect(() => resolve(stringify({ version: 1, blocks: [block] }))).toThrow(
        file,
      );
    for (const source of [
      "version: 2\nblocks: []",
      "version: [",
      "version: 1\nblocks: [&a {type: navigation, title: A}, *a]",
      "X".repeat(pageSourceLimit + 1),
    ]) {
      expect(() => parseBlockPage(source, file)).toThrow(file);
    }
  });
  test("reused rows remain independent, text is escaped and zero totals need no division", () => {
    const row = { label: "<script>", value: 0 };
    const source = serializeBlockPage({
      version: 1,
      blocks: [{ ...samples.chart, items: [row, row] }],
    });
    const page = resolve(source);
    const markup = renderToStaticMarkup(<WorkspacePage page={page} />);
    expect(markup).toContain("&lt;script&gt;");
    expect(markup).not.toContain("NaN");
    expect(markup).toContain("width:0%");
  });
});
