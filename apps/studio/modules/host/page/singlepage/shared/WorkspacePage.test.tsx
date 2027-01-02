import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";
import { resolveFrameworkLink, workspaceLinks } from "../framework/navigation";

test("account links open whole Host pages with a single main and page title", () => {
  expect(workspaceLinks.map((link) => link.en)).toEqual([
    "Companies",
    "Articles",
    "Orders",
    "Chats",
    "Account",
  ]);
  for (const { path, story } of workspaceLinks) {
    expect(resolveFrameworkLink(path)).toEqual({
      href: `/?path=/story/modules-host-models-page-singlepage-${story}--default`,
      target: "_top",
    });
    for (const language of ["ru", "en"] as const) {
      const html = renderToStaticMarkup(
        <Page variant={story} language={language} />,
      );
      expect(html.match(/<main\b/g)).toHaveLength(1);
      const content = html.match(/<main\b[\s\S]*?<\/main>/)?.[0] ?? "";
      expect(content).toContain(`data-ds-page="host.page.${story}"`);
      expect(content).toContain(`data-ds-route="${path}"`);
      expect(content.match(/<h1\b/g)).toHaveLength(1);
      expect(content.includes('data-ds-block="host.layout.profile"')).toBe(
        path === "/rbac/subjects/settings" || path === "/rbac/subjects/orders",
      );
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

test("profile routes mount the Host menu through the external RBAC widget", () => {
  const html = renderToStaticMarkup(
    <Page
      variant="rbac-module-subject-me-settings"
      initialSection="data"
      language="en"
    />,
  );
  const menu =
    html.match(
      /data-ds-block="host.layout.profile".*?data-ds-block="host.widget.profile-navigation".*?data-ds-block="rbac.widget.subject-me-profile-navigation".*?<\/nav>/s,
    )?.[0] ?? "";
  expect(html).not.toContain('data-ds-block="ecommerce.cart.button-default"');
  expect(menu).toContain("Money");
  expect(menu.match(/aria-current="page"/g)).toHaveLength(1);
  expect(menu.match(/href="[^"]+"/g)).toHaveLength(5);
  for (const story of [
    "settings--privacy",
    "settings--default",
    "settings--sign-in-methods",
    "money--default",
    "customer-orders--default",
  ])
    expect(menu).toContain(story);
  expect(menu).not.toContain("Purchases");
  expect(resolveFrameworkLink("/rbac/subjects/settings/purchases")).toEqual(
    resolveFrameworkLink("/rbac/subjects/orders"),
  );
});

test("orders include former purchases and preserve the order through checkout", () => {
  const list = renderToStaticMarkup(
    <Page variant="rbac-module-subject-me-customer-orders" language="en" />,
  );
  for (const id of ["1042", "0981", "0916", "0890"])
    expect(list).toContain("Order #SPS-2026-" + id);
  expect(list).toContain("8 October 2026");
  expect(list).toContain("130 ₽");
  expect(list).not.toContain("Download receipt");
  expect(list).not.toContain("Repeat order");
  const orderId = "SPS-2026-1042";
  const pending = renderToStaticMarkup(
    <Page
      variant="rbac-module-subject-me-customer-orders"
      view="detail"
      language="en"
      orderId={orderId}
    />,
  );
  expect(pending).toContain(orderId);
  expect(pending).toContain("Repeat order");
  expect(pending).not.toContain("Download receipt");
  const paid = renderToStaticMarkup(
    <Page
      variant="rbac-module-subject-me-customer-orders"
      view="detail"
      language="en"
      orderId="SPS-2026-0916"
    />,
  );
  expect(paid).not.toContain("Repeat order");
  expect(paid).toContain("Download receipt");
  for (const variant of [
    "rbac-module-subject-me-ecommerce-module-order-checkout",
    "rbac-module-subject-me-ecommerce-module-order-checkout-payment",
    "rbac-module-subject-me-ecommerce-module-order-checkout-confirmation",
  ] as const) {
    const html = renderToStaticMarkup(
      <Page variant={variant} orderId={orderId} />,
    );
    expect(html).not.toContain('data-ds-block="host.layout.profile"');
    expect(html).toContain("130 ₽");
    expect(html).toContain(orderId);
  }
});
