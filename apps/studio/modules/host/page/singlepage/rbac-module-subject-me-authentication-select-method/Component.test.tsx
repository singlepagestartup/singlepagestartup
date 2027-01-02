import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";

test("sign-in has one email form and both alternate providers", () => {
  const html = renderToStaticMarkup(
    <Page
      variant="rbac-module-subject-me-authentication-select-method"
      language="en"
    />,
  );
  expect(html.match(/<h1\b/g)).toHaveLength(1);
  expect(html.match(/<form\b/g)).toHaveLength(1);
  expect(html).toContain('type="email"');
  expect(html).toContain('type="password"');
  expect(html).toContain("Google");
  expect(html).toContain("EVM wallet");
  expect(html).toContain(
    'href="/rbac/subject/authentication/email-and-password/registration"',
  );
  expect(html).toContain(
    'href="/rbac/subject/authentication/email-and-password/forgot-password"',
  );
  expect(html).not.toContain('role="tablist"');
});

test("recovery asks for an email before opening a link and does not render a password field without a link", () => {
  const variant = "rbac-module-subject-me-authentication-reset-password";
  const request = renderToStaticMarkup(
    <Page variant={variant} mode="request" />,
  );
  expect(request).toContain('type="email"');
  expect(request).not.toContain('type="password"');
  const sent = renderToStaticMarkup(
    <Page variant={variant} mode="request" sent />,
  );
  expect(sent).toContain(
    'href="/rbac/subject/authentication/email-and-password/reset-password"',
  );
  const missing = renderToStaticMarkup(<Page variant={variant} missingLink />);
  expect(missing).toContain('role="alert"');
  expect(missing).not.toContain('type="password"');
  expect(missing).toMatch(
    /href="[^"]+forgot-password" class="[^"]*bg-primary[^"]*"/,
  );
  const reset = renderToStaticMarkup(<Page variant={variant} language="en" />);
  expect(reset.match(/type="password"/g)).toHaveLength(2);
  expect(reset).toContain("Save password");
});
