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
    expect(
      JSDOM.fragment(html).querySelectorAll(
        'article[data-module="blog"][data-model="article"]',
      ),
    ).toHaveLength(11);
    expect(html.match(/data-variant="selectable"/g)).toHaveLength(4);
    expect(html.match(/data-variant="step"/g)).toHaveLength(3);
    expect(html.match(/data-variant="dropdown"/g)).toHaveLength(6);
    expect(html).toContain('data-variant="preview-scroll"');
    expect(html).toContain("framework-example-previews/contact-hd.jpg");
    expect(html).not.toContain("sps-demo-study-format");
    expect(html).not.toContain("<form");
  });
  test("module guides reuse the article overview and services use the product overview", () => {
    for (const [path, story] of [
      ["/framework/modules/file-storage", "blog-module-article-slug--default"],
      ["/framework/services/example", "ecommerce-module-product-slug--service"],
    ]) {
      const link = resolveFrameworkLink(path);
      expect(typeof link).toBe("object");
      if (typeof link !== "string") expect(link.href).toContain(story);
    }
    expect(resolveFrameworkLink("#cf-modules")).toBe("#cf-modules");
    expect(
      resolveFrameworkLink(
        "https://github.com/singlepagestartup/singlepagestartup",
      ),
    ).toBe("https://github.com/singlepagestartup/singlepagestartup");
  });
  for (const { path, variant, action, photos } of [
    {
      path: "/rbac/subject/authentication/select-method",
      variant: "rbac-module-subject-me-authentication-select-method",
      action: "Войти",
      photos: 1,
    },
    {
      path: "/rbac/subject/authentication/email-and-password",
      variant: "rbac-module-subject-me-authentication-select-method",
      action: "Войти",
      photos: 1,
    },
    {
      path: "/rbac/subject/authentication/email-and-password/registration",
      variant: "rbac-module-subject-me-authentication-registration-split",
      action: "Отправить код подтверждения",
      photos: 1,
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
  test("the deposit product shows a bank offer and links to wallets", () => {
    const html = render({
      variant: "ecommerce-module-product-slug",
      productSlug: "wallet-rub-deposit",
      language: "ru",
    });
    expect(html).toContain("Пополнить счёт");
    expect(html).toContain("/rbac/subjects/money");
    expect(html).toMatch(/1\s000 ₽/);
    expect(html).toContain("Банк А");
    expect(html).toContain("Банк Б");
  });
});
