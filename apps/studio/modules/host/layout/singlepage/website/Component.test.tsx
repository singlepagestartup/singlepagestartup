import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Layout } from "../../index";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget/index";
import { Component as Page } from "../../../page/index";

test("website Layout receives account/cart slots and keeps them out of main", () => {
  const html = renderToStaticMarkup(
    <Layout
      variant="website"
      subjectAccount={<button>Subject slot</button>}
      cartButton={<button>Cart slot</button>}
      cartDrawer={<aside>Controlled drawer</aside>}
    >
      <section>Page content</section>
    </Layout>,
  );
  const header = html.match(/<header\b[\s\S]*?<\/header>/)?.[0] ?? "";
  expect(header).toContain("Subject slot");
  expect(header).toContain("Cart slot");
  expect(header).toContain('data-ds-block="website-builder.logotype.default"');
  expect(header).toContain(
    'data-ds-block="website-builder.buttons-array.navbar-default"',
  );
  expect(html).toContain("Controlled drawer");
  const mains = html.match(/<main\b[\s\S]*?<\/main>/g) ?? [];
  expect(html.match(/<main\b/g)).toHaveLength(1);
  expect(mains).toHaveLength(1);
  expect(mains[0]).toContain("<section>Page content</section>");
  expect(mains[0]).not.toContain("Subject slot");
  expect(mains[0]).not.toContain("Cart slot");
  expect(mains[0]).not.toContain("Controlled drawer");
  expect(mains[0]).not.toContain("website-builder.widget.footer-compact");
  expect(html).toContain(
    'data-ds-block="website-builder.widget.footer-compact"',
  );
  expect(html).not.toContain('data-ds-block="rbac.subject.me-account"');
  expect(html).not.toContain('data-ds-block="ecommerce.cart.drawer-default"');
});

test("website Layout delegates sign in to Subject and cart to Ecommerce", () => {
  const html = renderToStaticMarkup(
    <Layout variant="website" signedIn={false} />,
  );
  expect(html).toContain('data-ds-block="rbac.subject.me-account"');
  expect(html).toContain('data-ds-block="ecommerce.cart.button-default"');
  expect(html).toContain("Войти");
  expect(html).not.toContain("Admin Panel");
  expect(html).not.toContain('href="/admin"');
});

test("website pages place their content inside the Layout's only main", () => {
  const pages = [
    { variant: "root" },
    { variant: "ecommerce-module-product-find" },
    { variant: "rbac-module-subject-me-settings" },
    { variant: "social-module-chat-id-thread-id" },
    { variant: "privacy" },
    { variant: "terms" },
  ] as const;
  for (const props of pages) {
    const html = renderToStaticMarkup(<Page {...props} />);
    expect(html.match(/<main\b/g)).toHaveLength(1);
    const content = html.match(/<main\b[\s\S]*?<\/main>/)?.[0] ?? "";
    expect(content).toContain(`data-ds-page="host.page.${props.variant}"`);
    expect(content).not.toContain(
      'data-ds-block="website-builder.widget.navbar-default"',
    );
    expect(content).not.toContain(
      'data-ds-block="website-builder.widget.footer-',
    );
  }
});

test("Website Builder navbar uses slots without implementing Subject account state", () => {
  const html = renderToStaticMarkup(
    <WebsiteBuilderModuleWidget
      variant="navbar-default"
      subjectAccount={<button>Account slot</button>}
      cartButton={<button>Cart slot</button>}
    />,
  );
  expect(html).toContain("Account slot");
  expect(html).toContain("Cart slot");
  expect(html).not.toContain("Admin Panel");
  expect(html).not.toContain("Sign In");
  expect(html).not.toContain("Sign Out");
});
