import { newContext } from "../browser-chromium.mjs";
import { expect } from "bun:test";
import { randomUUID } from "node:crypto";
import { steps } from "./steps.mjs";

export {
  button,
  confirmation,
  link,
  login,
  mismatch,
  openRecovery,
  requestRegistrationCode,
  sendRegistration,
  submit,
  submitLogin,
  tryMismatchedPasswords,
  tryWithoutCode,
  visit,
  waitForAccount,
} from "./session-ui.mjs";

const authentication = "/api/rbac/subjects/authentication/";
const navigationTimeout = 120000;

export function credentials(run) {
  const email = "auth-" + randomUUID() + "@example.test";
  run?.emails.add(email);
  return { email, password: randomUUID() + "Aa3!" };
}

// A registration redirect can leave a session request from the previous page in flight.
async function sessionAfterNavigation(page) {
  await page.waitForEvent("framenavigated", {
    predicate: (frame) => frame === page.mainFrame(),
    timeout: navigationTimeout,
  });
  const response = await page.waitForResponse(
    (r) =>
      r.request().method() === "GET" &&
      new URL(r.url()).pathname === authentication + "me",
    { timeout: navigationTimeout },
  );
  expect(response.status()).toBe(200);
  return (await response.json()).data;
}

export async function session(page, authenticated) {
  const [data, navigation] = await Promise.all([
    sessionAfterNavigation(page),
    steps.openSessionPage(page),
  ]);
  expect(navigation.ok()).toBe(true);
  expect(data.id).toBeTruthy();
  expect(data.authenticated).toBe(authenticated);
  const menuVisible = authenticated
    ? await steps.readSignedInMenu(page)
    : await steps.readGuestMenu(page);
  expect(menuVisible).toBe(true);
  return data.id;
}

export async function visitor(browser, servers, run) {
  const context = await newContext(browser, servers);
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  expect(await context.cookies()).toHaveLength(0);
  const id = await session(page, false);
  run.guests.add(id);
  return { page, id };
}

export async function observeSignOut(page, visitors, submitSignOut) {
  const { api } = visitors.servers;
  let guestId, guestAuthorization;
  const guestSession = page.waitForResponse(async (response) => {
    const url = new URL(response.url());
    if (
      url.origin !== api ||
      url.pathname !== authentication + "me" ||
      response.request().method() !== "GET" ||
      response.status() !== 200
    )
      return false;
    // A response from the previous document may disappear during navigation.
    const result = await response.json().catch(() => null);
    const data = result?.data;
    if (!data?.id || data.authenticated !== false) return false;
    guestId = data.id;
    visitors.trackGuest(guestId);
    guestAuthorization = await response.request().headerValue("authorization");
    return true;
  });
  // The redirect can discard the POST body. The API suite covers its schema.
  const logoutResponse = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.origin === api &&
      url.pathname === authentication + "logout" &&
      response.request().method() === "POST"
    );
  });
  const [logout] = await Promise.all([
    logoutResponse,
    guestSession,
    submitSignOut(),
  ]);
  expect(Boolean(guestId)).toBe(true);
  expect(logout.status()).toBe(200);
  return { guestId, guestAuthorization };
}

export async function expectPageLandmark(page) {
  const main = page.getByRole("main");
  await main.waitFor({ state: "visible" });
  expect(await main.count()).toBe(1);
  expect(await main.locator("main, [role=main]").count()).toBe(0);
  expect(
    await main
      .locator(
        '[data-model="widget"][data-variant="navbar-default"], [data-model="widget"][data-variant="footer-default"]',
      )
      .count(),
  ).toBe(0);
}
