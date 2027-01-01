import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";
import { variant } from "./interface";

test("settings use the plural route and full-page navigation in both languages", () => {
  for (const language of ["ru", "en"] as const) {
    const html = renderToStaticMarkup(
      <Page variant={variant} language={language} />,
    );
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain('data-ds-route="/rbac/subjects/settings"');
    expect(html).toContain(
      language === "en" ? "Account settings" : "Настройки аккаунта",
    );
    expect(html).toContain(
      language === "en" ? "Save profile" : "Сохранить профиль",
    );
    for (const story of [
      "social-module-chat-list",
      "rbac-module-subject-me-blog-module-publication-workspace",
      "rbac-module-subject-me-wallet-accounts",
      "rbac-module-subject-me-customer-orders",
    ]) {
      expect(html).toContain(
        "modules-host-models-page-singlepage-" +
          story +
          "--default" +
          (language === "ru" ? "&amp;args=language:ru" : ""),
      );
    }
  }
});
