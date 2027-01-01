import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";
import { resolveFrameworkLink, workspaceLinks } from "../framework/navigation";

test("account links open whole Host pages with a single main and page title", () => {
  expect(new Set(workspaceLinks.map((link) => link.story)).size).toBe(7);
  for (const { path, story } of workspaceLinks) {
    expect(resolveFrameworkLink(path)).toEqual({
      href: `/?path=/story/modules-host-models-page-singlepage-${story}--${path === "/ecommerce" ? "deposit" : "default"}`,
      target: "_top",
    });
    for (const language of ["ru", "en"] as const) {
      const html = renderToStaticMarkup(
        <Page
          variant={story}
          language={language}
          {...(path === "/ecommerce"
            ? { productSlug: "wallet-rub-deposit" }
            : {})}
        />,
      );
      expect(html.match(/<main\b/g)).toHaveLength(1);
      const content = html.match(/<main\b[\s\S]*?<\/main>/)?.[0] ?? "";
      expect(content).toContain(`data-ds-page="host.page.${story}"`);
      expect(content).toContain(`data-ds-route="${path}"`);
      expect(content.match(/<h1\b/g)).toHaveLength(1);
      expect(html).toContain('data-ds-block="social.profile.account-menu"');
    }
  }
});

test("company and order lists distinguish unavailable, empty and loaded data", () => {
  for (const variant of [
    "rbac-module-subject-me-crm-module-store-workspace",
    "rbac-module-subject-me-customer-orders",
  ] as const) {
    const loading = renderToStaticMarkup(
      <Page variant={variant} state="loading" />,
    );
    const error = renderToStaticMarkup(
      <Page variant={variant} state="error" />,
    );
    const empty = renderToStaticMarkup(<Page variant={variant} empty />);
    const populated = renderToStaticMarkup(<Page variant={variant} />);
    expect(loading).toContain("Загрузка");
    expect(error).toContain("Повторить");
    expect(empty).toContain("пока нет");
    expect(populated).not.toContain("пока нет");
    if (variant === "rbac-module-subject-me-customer-orders") {
      expect(populated).toContain("Заказ №43db82a7");
      expect(populated).toContain("7 900 ₽");
      expect(populated).toContain("Ожидает оплаты");
    } else {
      expect(empty).toContain("Создать компанию");
      expect(populated).toContain("Мастерская Север");
    }
  }
});
