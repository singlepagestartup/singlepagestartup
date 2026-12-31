/**
 * BDD Suite: Framework pages and navigation in Studio.
 * Given the public Host Page entry and local content.
 * When a visitor opens a page or follows a Framework link.
 * Then the chosen story renders the matching content and controls.
 */
import { describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { renderToStaticMarkup } from "react-dom/server";
import { existsSync } from "node:fs";
import path from "node:path";
import { Component as Page } from "../..";
import { frameworkModules, filterModules } from "./Modules/content";
import { articles, categories, blogHeadings } from "./Blog/content";
import { resolveFrameworkLink } from "./navigation";
import { EditMode } from "./Component.stories";
import { previewTargets } from "./EditMode";

const render = (variant: React.ComponentProps<typeof Page>) =>
  renderToStaticMarkup(<Page {...variant} />);

describe("Module-owned Framework pages", () => {
  test("the administrator starts in view mode with one control for editing and both admin versions", () => {
    const page = JSDOM.fragment(renderToStaticMarkup(EditMode.render()));
    const control = page.querySelectorAll(
      'nav[aria-label="Администрирование"]',
    );
    expect(control).toHaveLength(1);
    expect(
      control[0].querySelector('button[aria-label="Переместить панель"]'),
    ).toBeTruthy();
    expect(
      control[0].querySelector("[aria-pressed=false]")?.textContent,
    ).toContain("Edit");
    expect(control[0].querySelector("[aria-expanded=false]")?.textContent).toBe(
      "Admin V1",
    );
    expect(control[0].querySelector("a")?.getAttribute("href")).toContain(
      "admin-v2-table--default",
    );
    expect(page.querySelector("dialog, [role=dialog]")).toBeNull();
  });
  test("the picker separates repeated placements while keeping a shared widget and its nested records identifiable", () => {
    const page = JSDOM.fragment(renderToStaticMarkup(EditMode.render()));
    const options = previewTargets(page);
    const shared = options.filter((item) => item.variant === "content-cta");
    expect(shared).toHaveLength(2);
    expect(shared[0].id).toBe(shared[1].id);
    const placements = shared.map((item) =>
      options.find((parent) => parent.node === item.node.parentElement),
    );
    expect(
      options
        .filter((item) => item.node.contains(shared[0].node))
        .map((item) => item.name),
    ).toEqual([
      "host / page",
      "host / pages-to-widgets",
      "host / widget",
      "host / widgets-to-external-widgets",
      "website-builder / widget",
    ]);
    expect(placements[0]?.id).not.toBe(placements[1]?.id);
    for (const [model, relation] of [
      [
        "website-builder / button",
        "website-builder / buttons-arrays-to-buttons",
      ],
      ["crm / input", "crm / steps-to-inputs"],
    ]) {
      const links = options.filter((item) => item.name === relation);
      expect(links).toHaveLength(2);
      const children = links.map((link) =>
        options.find((item) => item.name === model && item.node === link.node)!,
      );
      expect(new Set([...links, ...children].map((item) => item.id)).size).toBe(
        4,
      );
    }
    const preview = options.find((item) => item.variant === "preview-scroll");
    const feature = options.find((item) => item.variant === "selectable");
    expect(preview?.id).toBe(feature?.id);
    expect(options.find((item) => item.variant === "secondary")?.label).toBe(
      "Задать вопрос",
    );
  });
  test("the public landing renders the current Russian sections and owned images", () => {
    const html = render({ variant: "framework" });
    for (const text of [
      "Создайте свой продукт уже сегодня",
      "15 модулей",
      "используя open-source",
    ])
      expect(html).toContain(text);
    for (const id of [
      "cf-main",
      "cf-foundation",
      "cf-modules",
      "cf-start",
      "cf-handoff-title",
      "cf-questions-title",
    ])
      expect(html).toContain(`id="${id}"`);
    expect(html.match(/<main\b/g)).toHaveLength(1);
    expect(html).toContain('href="#cf-main"');
    expect(html).toContain('<main id="cf-main" tabindex="-1"');
    expect(html).not.toContain("workspace-assets");
    expect(html).not.toContain("workspace-brand");
    expect(html).not.toContain("Turn your business brief");
    expect(html).not.toContain('id="cf-chat"');
    for (const [, src] of html.matchAll(
      /(?:src|href)="(\/module-assets\/[^"?]+)"/g,
    ))
      expect(
        existsSync(
          path.resolve(
            "apps/studio/runtime/assets",
            src.slice("/module-assets/".length),
          ),
        ),
      ).toBe(true);
  });
  test("landing sections use owning Widgets and repeated records use model entries", () => {
    const html = render({ variant: "framework" });
    expect(html.match(/data-module="blog" data-model="widget"/g)).toHaveLength(
      2,
    );
    expect(html.match(/data-module="blog" data-model="article"/g)).toHaveLength(
      11,
    );
    expect(html.match(/data-variant="selectable"/g)).toHaveLength(4);
    expect(html.match(/data-variant="step"/g)).toHaveLength(3);
    expect(html.match(/data-variant="dropdown"/g)).toHaveLength(6);
    expect(html).toContain('data-variant="preview-scroll"');
    expect(html).toContain("framework-example-previews/contact-hd.jpg");
    expect(html).not.toContain("sps-demo-study-format");
    expect(html).not.toContain("<form");
  });
  test("business tasks and technical names find the same catalogue destinations", () => {
    expect(frameworkModules).toHaveLength(15);
    expect(
      filterModules(frameworkModules, "", "файлы").map((item) => item.id),
    ).toEqual(["file-storage"]);
    expect(
      filterModules(frameworkModules, "", "RBAC").map((item) => item.id),
    ).toEqual(["rbac"]);
    const html = render({ variant: "framework-module-find" });
    expect(html).toContain("Что нужно вашему проекту?");
    expect(html.match(/<main\b/g)).toHaveLength(1);
    for (const module of frameworkModules)
      expect(html).toContain(encodeURIComponent(`moduleSlug:${module.id}`));
  });
  test("every module opens its detailed guide through the public Page entry", () => {
    for (const module of frameworkModules) {
      const html = render({
        variant: "framework-module-slug",
        moduleSlug: module.id,
      });
      expect(html).toContain('lang="ru"');
      expect(html.match(/<main\b/g)).toHaveLength(1);
      expect(html).not.toContain("Module not found");
      expect(html).toContain("В этой статье");
      expect(html).toContain(module.responsibility);
      expect(html.match(/<h[12][ >]/g)!.length).toBeGreaterThan(4);
    }
    expect(
      render({ variant: "framework-module-slug", moduleSlug: "not-a-module" }),
    ).toContain("Модуль не найден");
  });
  test("categories and six Russian articles preserve their distinct destinations", () => {
    const index = render({ variant: "blog-module-article-find" });
    expect(index).toContain("Закреплённые категории");
    expect(index.match(/<main\b/g)).toHaveLength(1);
    expect(articles).toHaveLength(6);
    for (const category of categories) {
      expect(
        articles.filter((article) => article.category === category.slug),
      ).toHaveLength(2);
      expect(
        render({
          variant: "blog-module-category-slug",
          categorySlug: category.slug,
        }),
      ).toContain(category.title);
    }
    for (const article of articles) {
      const html = render({
        variant: "blog-module-article-slug",
        articleSlug: article.slug,
      });
      expect(html).toContain(article.title);
      expect(html).toContain("Исходный код");
      expect(html).toContain("Ваш комментарий");
      expect(article.body.length).toBeGreaterThan(2000);
      expect(article.body).not.toContain("## Source code");
      const headings = blogHeadings(article.body);
      expect(new Set(headings.map((item) => item.id)).size).toBe(
        headings.length,
      );
      expect(headings.every((item) => item.id !== "guide-")).toBe(true);
    }
  });
  test("route links select their Module story and exact slug", () => {
    const module = resolveFrameworkLink("/framework/modules/file-storage");
    const article = resolveFrameworkLink(`/blog/articles/${articles[1].slug}`);
    expect(typeof module).toBe("object");
    if (typeof module !== "string")
      expect(
        new URL(module.href, "http://localhost").searchParams.get("args"),
      ).toBe("moduleSlug:file-storage");
    if (typeof article !== "string")
      expect(
        new URL(article.href, "http://localhost").searchParams.get("args"),
      ).toBe(`articleSlug:${articles[1].slug}`);
    expect(resolveFrameworkLink("#cf-modules")).toBe("#cf-modules");
    expect(
      resolveFrameworkLink(
        "https://github.com/singlepagestartup/singlepagestartup",
      ),
    ).toBe("https://github.com/singlepagestartup/singlepagestartup");
  });
  for (const { path, variant, action, photos } of [
    {
      path: "/rbac/subject/authentication/email-and-password",
      variant: "rbac-module-subject-me-authentication-select-method-split",
      action: "Войти",
      photos: 1,
    },
    {
      path: "/rbac/subject/authentication/email-and-password/registration",
      variant: "rbac-module-subject-me-authentication-registration-split",
      action: "Отправить код подтверждения",
      photos: 2,
    },
  ] as const) {
    test(`the link to ${path} opens the form beside its photos`, () => {
      expect(resolveFrameworkLink(path)).toEqual({
        href: `/?path=/story/modules-host-models-page-singlepage-${variant}--default`,
        target: "_top",
      });
      const html = render({ variant });
      expect(html.match(/<main\b/g)).toHaveLength(1);
      const form = html.match(/<form\b[\s\S]*?<\/form>/)?.[0];
      expect(form).toContain('type="email"');
      expect(form).toContain(action);
      const gallery = html.match(/<aside\b[\s\S]*?<\/aside>/)?.[0];
      expect(gallery?.match(/<img\b/g)).toHaveLength(photos);
    });
  }
  test("the current bank offer follows the business brief introduction and links to wallets", () => {
    const html = render({ variant: "ecommerce-module-token-find" });
    expect(html).toContain("Подготовьте бизнес перед разработкой.");
    expect(html).toContain("/rbac/subjects/billing-module/wallets");
    expect(html).toContain("0,01 ₽");
    expect(html).toContain("Демо-банк #448");
  });
});
