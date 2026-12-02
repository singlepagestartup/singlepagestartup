import { renderToStaticMarkup } from "react-dom/server";
import { internationalization } from "@sps/shared-configuration";
import { ChatNotice } from "./Notice";

it.each([
  ["ru", "ru"],
  ["en", "en"],
  ["unconfigured", internationalization.defaultLanguage.code],
])("links to the configured sign-in page for %s", (language, locale) => {
  const html = renderToStaticMarkup(<ChatNotice language={language} />);
  expect(html).toContain(
    `href="/${locale}/rbac/subject/authentication/email-and-password"`,
  );
});
