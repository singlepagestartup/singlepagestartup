import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Page } from "../..";

test("both routes use one sign-in form, only the method selector offers Google and EVM", () => {
  for (const variant of [
    "rbac-module-subject-me-authentication-select-method",
    "rbac-module-subject-me-authentication-select-method-split",
  ] as const) {
    const html = renderToStaticMarkup(<Page variant={variant} />);
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html.match(/<form\b/g)).toHaveLength(1);
    expect(html).toContain('type="email"');
    expect(html).toContain('type="password"');
    const hasProviders =
      variant === "rbac-module-subject-me-authentication-select-method";
    expect(html.includes("Google")).toBe(hasProviders);
    expect(html.includes("Кошелёк EVM")).toBe(hasProviders);
    expect(html).toContain(
      'href="/rbac/subject/authentication/email-and-password/registration"',
    );
    expect(html).toContain(
      'href="/rbac/subject/authentication/email-and-password/forgot-password"',
    );
    expect(html).not.toContain('role="tablist"');
  }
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
  const reset = renderToStaticMarkup(<Page variant={variant} language="en" />);
  expect(reset.match(/type="password"/g)).toHaveLength(2);
  expect(reset).toContain("Save password");
});
