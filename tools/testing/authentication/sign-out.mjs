/**
 * BDD Scenario: русские настройки аккаунта и выход (#240, 0856-01).
 * Given: новый зарегистрированный пользователь видит в настройках свою почту.
 * When: он открывает «Заказы», «Чаты» и переходит по ссылке о хранении
 *       материалов, возвращается в настройки и нажимает «Выйти».
 * Then: все переходы сохраняют русский язык, после выхода открывается форма
 *       входа без уведомлений об отзыве токена. Настройки скрывают личные данные, а прежний
 *       токен, новый гость и другой покупатель не получают данные владельца.
 */
import { expect } from "bun:test";
import { register } from "./registration.mjs";
import { observeSignOut } from "./session.mjs";
import { steps } from "./steps.mjs";

const subjectRoute = "/api/rbac/subjects/";

function readIdentityAccess(
  page,
  url,
  authorization,
  email,
  identityId = null,
) {
  return page.evaluate(
    async ({ url, authorization, email, identityId }) => {
      const response = await fetch(url, {
        headers: { authorization },
        cache: "no-store",
        redirect: "error",
      });
      const body = await response.text();
      let payload;
      try {
        payload = JSON.parse(body);
      } catch {
        return { status: response.status, json: false };
      }
      const identity = Array.isArray(payload?.data)
        ? payload.data.find((item) => item.email === email)
        : null;
      return {
        status: response.status,
        identityId: identity?.id ?? null,
        revoked: payload?.error?.includes("Token revoked") === true,
        disclosed:
          payload?.data !== undefined ||
          body.includes(email) ||
          (identityId !== null && body.includes(identityId)),
      };
    },
    { url, authorization, email, identityId },
  );
}

async function readSettingsCredential(page, path, url, expectedEmail) {
  const [request, email] = await Promise.all([
    page.waitForRequest(
      (request) =>
        request.method() === "GET" && request.url().split("?")[0] === url,
    ),
    steps
      .reopenAccountSettings(page, path)
      .then(() => steps.readAccountEmail(page)),
  ]);
  expect(email === expectedEmail).toBe(true);
  const authorization = await request.headerValue("authorization");
  expect(Boolean(authorization)).toBe(true);
  return authorization;
}

export async function signOut(visitors) {
  const account = visitors.account();
  const { page, id } = await visitors.arrive();
  const { api } = visitors.servers;
  const paths = steps.accountSettingsRoutes();
  await register(page, visitors.servers, account);

  const settings = await steps.openAccountSettings(page);
  expect(settings.path).toBe(paths.settings);
  expect(settings.projects).toBe(0);
  for (const destination of ["orders", "chats", "privacy"]) {
    const opened = await steps.openAccountSettingsLink(page, destination);
    expect(opened.href).toBe(paths[destination]);
    expect(opened.path).toBe(paths[destination]);
    if (destination !== "privacy")
      await steps.reopenAccountSettings(page, settings.path);
  }

  const identityUrl = api + subjectRoute + id + "/identities";
  // Recheck the credential that actually reached the API.
  const authorization = await readSettingsCredential(
    page,
    settings.path,
    identityUrl,
    account.email,
  );
  const ownerRead = await readIdentityAccess(
    page,
    identityUrl,
    authorization,
    account.email,
  );
  expect(ownerRead.status).toBe(200);
  expect(Boolean(ownerRead.identityId)).toBe(true);

  async function checkDenied(reader, credential, status) {
    const denied = await readIdentityAccess(
      reader,
      identityUrl,
      credential,
      account.email,
      ownerRead.identityId,
    );
    expect(denied.status).toBe(status);
    expect(denied.revoked).toBe(status === 401);
    expect(denied.disclosed).toBe(false);
  }

  // The redirect replaces the document, so a toast can disappear before
  // the sign-in form is ready. Observe the departing screen as well.
  let showedRevocation = false;
  await page.exposeFunction("reportRevocationNotice", () => {
    showedRevocation = true;
  });
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      if (/token revoked/i.test(document.body.innerText)) {
        observer.disconnect();
        void window.reportRevocationNotice();
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  });
  const { guestId, signedOut, guestAuthorization } = await leaveAccount(
    page,
    visitors,
  );
  expect(showedRevocation).toBe(false);
  expect(signedOut.screen).not.toMatch(/token revoked/i);
  expect(guestId).not.toBe(id);
  expect(signedOut.screen.includes(account.email)).toBe(false);
  expect(signedOut.email === account.email).toBe(false);
  await checkDenied(page, authorization, 401);

  const reopened = await steps.reopenSignedOutSettings(page, settings.path);
  expect(reopened.screen).not.toMatch(/token revoked/i);
  expect(reopened.path).toBe(paths.signIn);
  expect(reopened.settings).toBe(0);
  expect(reopened.screen.includes(account.email)).toBe(false);
  expect(reopened.email === account.email).toBe(false);

  expect(Boolean(guestAuthorization)).toBe(true);
  expect(guestAuthorization === authorization).toBe(false);

  // Reopening settings must not restore the previous owner's access.
  await checkDenied(page, authorization, 401);
  await checkDenied(page, guestAuthorization, 403);

  const other = await visitors.arrive();
  const buyer = visitors.account();
  expect(other.id).not.toBe(id);
  await register(other.page, visitors.servers, buyer);
  const otherAuthorization = await readSettingsCredential(
    other.page,
    paths.settings,
    api + subjectRoute + other.id + "/identities",
    buyer.email,
  );
  await checkDenied(other.page, otherAuthorization, 403);
}

export async function leaveAccount(page, visitors) {
  const paths = steps.accountSettingsRoutes();
  const { guestId, guestAuthorization } = await observeSignOut(
    page,
    visitors,
    () => steps.submitAccountSignOut(page),
  );
  const signedOut = await steps.readAccountSignIn(page);
  expect(signedOut.path).toBe(paths.signIn);
  expect(signedOut.settings).toBe(0);
  return { guestId, signedOut, guestAuthorization };
}
