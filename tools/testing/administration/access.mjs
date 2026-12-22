/**
 * BDD Scenario: administration access by role and locale (#240, 0273-01).
 * Given: a guest, a registered member and an existing administrator have
 *        independent browser sessions.
 * When: each opens a public page and the same Admin V2 page, and the admin
 *       signs in from the localized redirect and later signs out.
 * Then: only the administrator can open Admin V1, see the Admin V2 page
 *       management screen and read protected role data. Sign-in preserves
 *       the locale and requested admin path. After logout both screens and
 *       the old credential are denied, and a fresh login restores access.
 */
import { expect } from "bun:test";
import { observeSignOut } from "../authentication/session.mjs";
import { register } from "../authentication/registration.mjs";
import { steps } from "./steps.mjs";

const authentication = "/api/rbac/subjects/authentication/";
const roleRoute = "/api/rbac/roles";
const assignmentRoute = "/api/rbac/subjects-to-roles";

function apiResponse(page, api, path, method = "GET") {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.origin === api &&
      url.pathname === path &&
      response.request().method() === method
    );
  });
}

async function openPublic(page, api, route, authenticated) {
  const navigation = page.waitForEvent("framenavigated", {
    predicate: (frame) => frame === page.mainFrame(),
    timeout: 120000,
  });
  const [, response] = await Promise.all([
    steps.openAdminAccessPublic(page, route, authenticated),
    navigation.then(() => apiResponse(page, api, authentication + "me")),
  ]);
  expect(response.status()).toBe(200);
  const { data } = await response.json();
  expect(data.authenticated).toBe(authenticated);
  expect(Boolean(data.id)).toBe(true);
  const authorization = await response.request().headerValue("authorization");
  expect(Boolean(authorization)).toBe(true);
  return { id: data.id, authorization };
}

// A collection can return public metadata. Exercise the same private
// records before sign-in, as the administrator and after revocation.
async function readGrant(page, api, authorization, admin) {
  const urls = [
    api + roleRoute + "/" + admin.roleId,
    api + assignmentRoute + "/" + admin.assignmentId,
  ];
  return page.evaluate(
    async ({ urls, authorization }) => {
      return Promise.all(
        urls.map(async (url) => {
          const response = await fetch(url, {
            headers: { authorization },
            cache: "no-store",
            redirect: "error",
          });
          const payload = await response.json().catch(() => null);
          return {
            status: response.status,
            data: payload?.data,
            json: !!payload,
          };
        }),
      );
    },
    { urls, authorization },
  );
}

async function expectDenied(page, api, session, admin, status = 403) {
  for (const result of await readGrant(
    page,
    api,
    session.authorization,
    admin,
  )) {
    expect(result.status).toBe(status);
    expect(result.json).toBe(true);
    expect(result.data).toBeUndefined();
  }
}

async function expectNoControls(page, route, path) {
  expect(await steps.readAdminAccessControls(page, route)).toEqual({
    path,
    toolbar: false,
    legacy: false,
    dashboard: false,
  });
}

async function expectSignInRedirect(page, route) {
  const signIn = await steps.readAdminAccessSignIn(page, route);
  expect(signIn).toEqual({
    path: route.signInPath,
    returnTo: route.returnTo,
    dashboard: false,
  });
}

async function expectDashboard(page, route) {
  expect(await steps.readAdminAccessDashboard(page)).toEqual({
    path: route.adminPath,
    addPage: true,
  });
}

export async function adminAccess(visitors, admin) {
  const account = admin.credentials;
  const { api } = visitors.servers;
  const routes = steps.adminAccessRoutes();
  expect(routes.map((route) => route.language).sort()).toEqual(["en", "ru"]);
  const guest = await visitors.arrive();
  const member = await visitors.arrive();
  const memberAccount = visitors.account();
  await register(member.page, visitors.servers, memberAccount);
  const administrator = await visitors.arrive();

  for (const route of routes) {
    const guestSession = await openPublic(guest.page, api, route, false);
    expect(guestSession.id).toBe(guest.id);
    await expectNoControls(guest.page, route, route.publicPath);
    await expectDenied(guest.page, api, guestSession, admin);
    await steps.openAdminAccessProtected(guest.page, route);
    await expectSignInRedirect(guest.page, route);

    const memberSession = await openPublic(member.page, api, route, true);
    expect(memberSession.id).toBe(member.id);
    await expectNoControls(member.page, route, route.publicPath);
    await steps.openAdminAccessProtected(member.page, route);
    await expectDenied(member.page, api, memberSession, admin);
    await expectNoControls(member.page, route, route.adminPath);

    const { page } = administrator;
    await steps.openAdminAccessProtected(page, route);
    await expectSignInRedirect(page, route);
    await steps.submitAdminAccessSignIn(page, route, account);
    await expectDashboard(page, route);

    const adminSession = await openPublic(page, api, route, true);
    expect(adminSession.id).toBe(admin.id);
    const [role, assignment] = await readGrant(
      page,
      api,
      adminSession.authorization,
      admin,
    );
    expect(role.status).toBe(200);
    expect(role.data).toMatchObject({ id: admin.roleId, slug: "admin" });
    expect(assignment.status).toBe(200);
    expect(assignment.data).toMatchObject({
      id: admin.assignmentId,
      subjectId: admin.id,
      roleId: admin.roleId,
    });
    expect(await steps.openAdminAccessLegacy(page, route)).toEqual({
      path: route.publicPath,
      hostPage: true,
    });

    const { guestId: signedOutSubject } = await observeSignOut(
      page,
      visitors,
      () => steps.signOutAdminAccess(page, route),
    );
    expect(signedOutSubject).not.toBe(adminSession.id);
    expect(await steps.readAdminAccessSignIn(page, route)).toEqual({
      path: route.signInPath,
      returnTo: null,
      dashboard: false,
    });
    await expectDenied(page, api, adminSession, admin, 401);
    const restoredGuest = await openPublic(page, api, route, false);
    expect(restoredGuest.id).toBe(signedOutSubject);
    await expectNoControls(page, route, route.publicPath);
    await expectDenied(page, api, restoredGuest, admin);
    await steps.openAdminAccessProtected(page, route);
    await expectSignInRedirect(page, route);
  }

  // Re-enter the last denied URL with new credentials after the final logout.
  const route = routes.at(-1);
  await steps.submitAdminAccessSignIn(administrator.page, route, account);
  await expectDashboard(administrator.page, route);
}
