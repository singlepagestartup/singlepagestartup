import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Layout } from "../..";

test("Default uses the website shell with the same account, cart, content and footer slots", () => {
  function render(variant: "default" | "website") {
    return renderToStaticMarkup(
      <Layout
        variant={variant}
        language="en"
        signedIn
        subjectAccount={<button>Account slot</button>}
        cartButton={<button>Cart slot</button>}
        cartDrawer={<aside>Drawer slot</aside>}
      >
        <h1>Layout content</h1>
      </Layout>,
    );
  }
  const html = render("default");
  expect(html).toContain('data-ds-block="host.layout.default"');
  expect(html).toContain("Layout content");
  expect(html).not.toContain("Journal layout");
  expect(
    html
      .replace(
        'data-ds-block="host.layout.default"',
        'data-ds-block="host.layout.website"',
      )
      .replace(
        'data-model="layout" data-variant="default"',
        'data-model="layout" data-variant="website"',
      ),
  ).toBe(render("website"));
});
