import { createRequire } from "node:module";

const { chromium } = createRequire(
  process.env.SPS_PLAYWRIGHT_DIR + "/package.json",
)("playwright");

export function launchBrowser() {
  return chromium.launch({ headless: process.env.SPS_HEADED !== "1" });
}

export async function newContext(browser, { host, api }) {
  const context = await browser.newContext({ locale: "ru-RU", baseURL: host });
  await context.route("**/*", (route) => {
    const target = new URL(route.request().url());
    return [host, api].includes(target.origin)
      ? route.continue()
      : route.abort();
  });
  return context;
}

export async function choose(page, scope, label, value) {
  const field = scope.getByRole("combobox", { name: label, exact: true });
  await field.waitFor();
  if (await field.isEnabled()) {
    await field.click();
    await page.getByRole("option", { name: value, exact: true }).click();
  }
  await field.getByText(value, { exact: true }).waitFor();
}
