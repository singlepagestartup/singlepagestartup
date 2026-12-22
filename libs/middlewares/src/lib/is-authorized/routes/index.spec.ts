/**
 * BDD Suite: is-authorized allowed-routes matcher.
 *
 * Given: the composed allow-list matcher (singlepage + startup + options).
 * When: representative auth-free and protected paths are tested.
 * Then: public framework endpoints are allowed (method-aware); protected model
 *       routes are not — the route list is now a tested, extensible unit.
 */

import { Hono } from "hono";
import { sign } from "hono/jwt";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { Middleware } from "..";
import { createAllowedRoutesMatcher, startupAllowedRoutes } from "./index";

jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: { authenticationIsAuthorized: jest.fn() },
}));

describe("is-authorized allowed routes", () => {
  const matcher = createAllowedRoutesMatcher();
  const uuid = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";

  it.each(["primary", uuid])(
    "delegates reading the %s store catalog to RBAC",
    (store) => {
      expect(
        matcher.matches(`/api/ecommerce/stores/${store}/products`, "GET"),
      ).toBe(false);
    },
  );

  it.each(["GET", "POST"])(
    "delegates %s for the consultant and order discussion to RBAC",
    (method) => {
      const path = `/api/rbac/subjects/${uuid}`;
      expect(
        matcher.matches(
          `${path}/ecommerce-module/stores/primary/conversations`,
          method,
        ),
      ).toBe(false);
      expect(
        matcher.matches(`${path}/stores/${uuid}/customer-work`, method),
      ).toBe(false);
    },
  );

  const subjects = "/api/rbac/subjects";
  const profile = `${subjects}/${uuid}/social-module/profiles/${uuid}`;
  const thread = `${subjects}/${uuid}/customer-work/threads/${uuid}`;
  const attachment = `${thread}/messages/${uuid}/attachments/${uuid}`;

  it.each([
    ["GET", thread],
    ["GET", attachment],
    ["HEAD", attachment],
    ...["website-builder/widgets", "file-storage/files"].flatMap((resource) =>
      ["", "/", "/count", `/${uuid}`, "/dump"].map((suffix) => [
        "GET",
        `/api/${resource}${suffix}`,
      ]),
    ),
    ["GET", `/api/file-storage/files/${uuid}/content`],
    ["HEAD", `/api/file-storage/files/${uuid}/content`],
    ["POST", `${subjects}/blog-module/articles/${uuid}/private-files`],
    ["GET", `${subjects}/${uuid}/blog-module/publications`],
    ["POST", `${profile}/publication-products`],
    ["PATCH", `${profile}/publications/${uuid}`],
    ["POST", `${subjects}/${uuid}/ecommerce-module/orders/${uuid}/support`],
  ])(
    "allows %s %s only for the subject holding that permission",
    async (method, path) => {
      const owner = await sign({ subject: { id: uuid } }, "test-secret");
      const other = await sign(
        { subject: { id: "other-subject" } },
        "test-secret",
      );
      const app = new Hono();
      app.use(new Middleware().init());
      // Hono routes HEAD through the corresponding GET handler.
      app.on(method === "HEAD" ? "GET" : method, path, (c) =>
        c.text("Private resource"),
      );
      const request = (token: string) =>
        app.request(path, {
          method,
          headers: { Authorization: `Bearer ${token}` },
        });

      const authorize = jest.mocked(
        rbacModuleSubjectApi.authenticationIsAuthorized,
      );
      let granted = true;
      authorize.mockImplementation(async ({ params, options }) => {
        if (
          granted &&
          new Headers(options?.headers).get("Authorization") === owner &&
          params.permission.route === path &&
          params.permission.method === method
        ) {
          return { ok: true, public: false };
        }
        throw new Error("Permission error. Access denied");
      });

      try {
        expect((await request(owner)).status).toBe(200);
        expect((await request(other)).status).toBe(403);
        granted = false;
        expect((await request(owner)).status).toBe(403);
      } finally {
        authorize.mockReset();
      }
    },
  );

  it.each(["quote", "address-suggestions"])(
    "delegates the offer %s read to the project's RBAC permission",
    (operation) => {
      const path = `/api/ecommerce/stores-to-products/${uuid}/${operation}`;
      expect(matcher.matches(path, "POST")).toBe(false);
    },
  );

  /**
   * BDD Scenario: Public framework endpoints are allowed for their methods.
   */
  it("allows public framework endpoints", () => {
    expect(matcher.matches("/favicon.ico", "GET")).toBe(true);
    expect(matcher.matches("/api/rbac/subjects/authentication/me", "GET")).toBe(
      true,
    );
    expect(
      matcher.matches(
        "/api/rbac/subjects/authentication/email-and-password/authentication",
        "POST",
      ),
    ).toBe(true);
    expect(matcher.matches("/api/host/page", "GET")).toBe(false);
    expect(matcher.matches("/api/broadcast/channels", "GET")).toBe(false);
  });

  it("sends only diagnostic reads to their session-checking route middleware", () => {
    const path = `${subjects}/diagnostics`;
    for (const suffix of ["/events", "/events/" + uuid, "/summary"]) {
      expect(matcher.matches(path + suffix, "GET")).toBe(true);
      expect(matcher.matches(path + suffix, "HEAD")).toBe(true);
      for (const method of ["POST", "PATCH", "DELETE"]) {
        expect(matcher.matches(path + suffix, method)).toBe(false);
      }
    }
    expect(matcher.matches(path + "/purge", "GET")).toBe(false);
    expect(matcher.matches(path + "/summary/extra", "GET")).toBe(false);
  });

  /**
   * BDD Scenario: Method constraints are honored.
   */
  it("does not allow a public-GET endpoint for a mutating method", () => {
    expect(matcher.matches("/api/host/pages", "POST")).toBe(false);
    expect(matcher.matches("/api/broadcast/channels", "POST")).toBe(false);
  });

  /**
   * BDD Scenario: Protected model routes require auth.
   */
  it("does not allow protected model routes", () => {
    expect(matcher.matches("/api/ecommerce/orders", "GET")).toBe(false);
    expect(matcher.matches("/api/social/messages", "POST")).toBe(false);
  });

  it("sends the Subject UUID GET through the same authorization as other records", () => {
    const path = "/api/rbac/subjects/3f2504e0-4f89-11d3-9a0c-0305e82c3301";
    expect(matcher.matches(path, "GET")).toBe(false);
    expect(matcher.matches(`${path}/`, "GET")).toBe(false);
    for (const method of ["POST", "PATCH", "DELETE"]) {
      expect(matcher.matches(path, method)).toBe(false);
    }
    for (const route of [
      "/api/rbac/subjects",
      "/api/rbac/subjects/count",
      "/api/rbac/subjects/dump",
      `${path}/identities`,
      `/prefix${path}`,
    ]) {
      expect(matcher.matches(route, "GET")).toBe(false);
    }
  });

  it("requires RBAC permission for the buyer's model favorites", () => {
    const path = `/api/rbac/subjects/${uuid}/social-module/profiles/${uuid}/chats/${uuid}/openrouter/model-favorites`;
    expect(matcher.matches(path, "GET")).toBe(false);
    expect(matcher.matches(path, "PATCH")).toBe(false);
    expect(matcher.matches(path, "POST")).toBe(false);
    expect(matcher.matches(`${path}/other`, "GET")).toBe(false);
  });

  it("checks Host records and URL resolution through permissions", () => {
    for (const suffix of ["", "/", "/count", `/${uuid}`]) {
      expect(matcher.matches(`/api/host/widgets${suffix}`, "GET")).toBe(false);
    }
    expect(matcher.matches("/api/host/widgets/dump", "GET")).toBe(false);
    expect(matcher.matches("/api/host/pages/find-by-url", "GET")).toBe(false);
    expect(matcher.matches("/api/host/pages/urls", "GET")).toBe(false);
    expect(matcher.matches("/api/host/pages/url-segment-value", "GET")).toBe(
      false,
    );
    expect(
      matcher.matches("/api/website-builder/widgets-to-sliders/dump", "GET"),
    ).toBe(false);
  });

  /**
   * BDD Scenario: a public module read embedded in another path.
   *
   * Given: the composed allow-list matcher with the module read rules
   *        anchored at both ends.
   * When: paths that end like a public read but start under another module
   *       are tested.
   * Then: none is allowed, so the read rules open only the reads they name.
   */
  it("does not allow a public module read embedded in another path", () => {
    expect(matcher.matches("/api/ecommerce/orders/api/host/pages", "GET")).toBe(
      false,
    );
    expect(
      matcher.matches("/api/agent/agents/api/host/pages/count", "GET"),
    ).toBe(false);
    expect(
      matcher.matches(`/api/rbac/subjects/api/host/pages/${uuid}`, "GET"),
    ).toBe(false);
    expect(
      matcher.matches("/api/social/profiles/api/host/pages/urls", "GET"),
    ).toBe(false);
  });

  /**
   * BDD Scenario: the favicon rule opens the favicon only.
   *
   * Given: the composed allow-list matcher.
   * When: the favicon path, a protected route ending in favicon.ico and a
   *       look-alike file name are tested.
   * Then: only GET /favicon.ico is allowed.
   */
  it("allows the favicon without opening paths that end in it", () => {
    expect(matcher.matches("/favicon.ico", "GET")).toBe(true);
    expect(matcher.matches("/api/agent/agents/favicon.ico", "GET")).toBe(false);
    expect(matcher.matches("/favicon.ico/extra", "GET")).toBe(false);
    expect(matcher.matches("/faviconxico", "GET")).toBe(false);
  });

  /**
   * BDD Scenario: the broadcast rule opens the channel list only.
   *
   * Given: the composed allow-list matcher.
   * When: the channel list, which the observer reads without a credential,
   *       and every other read the former prefix rule admitted are tested.
   * Then: the observer uses its service credential and public callers need permission.
   */
  it("checks broadcast collections and details through RBAC", () => {
    expect(matcher.matches("/api/broadcast/channels", "GET")).toBe(false);

    expect(matcher.matches("/api/broadcast/channels/", "GET")).toBe(false);
    expect(matcher.matches("/api/broadcast/channels/count", "GET")).toBe(false);
    expect(matcher.matches(`/api/broadcast/channels/${uuid}`, "GET")).toBe(
      false,
    );
    expect(
      matcher.matches(`/api/broadcast/channels/${uuid}/messages`, "GET"),
    ).toBe(false);
    expect(matcher.matches("/api/broadcast/channels-to-messages", "GET")).toBe(
      false,
    );
    expect(
      matcher.matches(`/api/broadcast/channels-to-messages/${uuid}`, "GET"),
    ).toBe(false);
    expect(
      matcher.matches("/api/broadcast/channels-to-messages/dump", "GET"),
    ).toBe(false);
  });

  it("allows session, registration and sign-in routes for their own methods", () => {
    const routes: Array<[string, string]> = [
      ["GET", "is-authorized"],
      ["GET", "me"],
      ["GET", "init"],
      ["POST", "refresh"],
      ["POST", "logout"],
      ["POST", "ethereum-virtual-machine"],
      ["POST", "ethereum-virtual-machine/nonce"],
      ["POST", "email-and-password/registration"],
      ["POST", "email-and-password/authentication"],
      ["POST", "oauth/exchange"],
      ["POST", "oauth/google"],
      ["GET", "oauth/google/callback"],
    ];

    for (const [method, route] of routes) {
      expect(
        matcher.matches(`/api/rbac/subjects/authentication/${route}`, method),
      ).toBe(true);
    }
  });

  it.each(["forgot-password", "reset-password"])(
    "requires RBAC permission for POST %s",
    (action) => {
      const path = `/api/rbac/subjects/authentication/email-and-password/${action}`;
      expect(matcher.matches(path, "POST")).toBe(false);
    },
  );

  /**
   * BDD Scenario: the authentication rules open no other path or method.
   *
   * Given: the composed allow-list matcher.
   * When: paths and methods the former authentication rules admitted beyond
   *       the registered routes are tested: the other method of a route, a
   *       name that starts like a route, a sub-path, an unknown POST path and
   *       a path that embeds the prefix.
   * Then: none is allowed.
   */
  it("does not allow other methods or paths under the authentication prefix", () => {
    const prefix = "/api/rbac/subjects/authentication";

    expect(matcher.matches(`${prefix}/me`, "POST")).toBe(false);
    expect(matcher.matches(`${prefix}/init`, "POST")).toBe(false);
    expect(matcher.matches(`${prefix}/is-authorized`, "POST")).toBe(false);
    expect(matcher.matches(`${prefix}/refresh`, "GET")).toBe(false);
    const nonce = `${prefix}/ethereum-virtual-machine/nonce`;
    expect(matcher.matches(nonce, "GET")).toBe(false);
    expect(matcher.matches(`${nonce}/extra`, "POST")).toBe(false);

    expect(matcher.matches(`${prefix}/oauth/google`, "GET")).toBe(false);
    expect(matcher.matches(`${prefix}/oauth/google/callback`, "POST")).toBe(
      false,
    );

    expect(matcher.matches(`${prefix}/meanwhile`, "GET")).toBe(false);
    expect(matcher.matches(`${prefix}/me/extra`, "GET")).toBe(false);
    expect(matcher.matches(`${prefix}/init/`, "GET")).toBe(false);
    expect(
      matcher.matches(`${prefix}/oauth/google/callback/extra`, "GET"),
    ).toBe(false);

    expect(matcher.matches(`${prefix}/unknown`, "POST")).toBe(false);
    expect(matcher.matches(`${prefix}/`, "POST")).toBe(false);
    expect(matcher.matches(`${prefix}/email-and-password`, "POST")).toBe(false);

    expect(matcher.matches(`/api/ecommerce/orders${prefix}/me`, "GET")).toBe(
      false,
    );
  });

  /**
   * BDD Scenario: the permission graph is decided by the permission service.
   *
   * Given: the composed allow-list matcher.
   * When: the reads of permissions, roles-to-permissions and subjects-to-roles
   *       that the former rules admitted are tested.
   * Then: none is allowed, so the permission rows decide them like every
   *       other route.
   */
  it("does not allow the permission graph reads", () => {
    for (const path of [
      "/api/rbac/permissions",
      "/api/rbac/permissions/count",
      `/api/rbac/permissions/${uuid}`,
      "/api/rbac/permissions/find-by-route",
      "/api/rbac/permissions/resolve-by-route",
      "/api/rbac/roles-to-permissions",
      "/api/rbac/roles-to-permissions/count",
      `/api/rbac/roles-to-permissions/${uuid}`,
      "/api/rbac/subjects-to-roles",
      "/api/rbac/subjects-to-roles/count",
      `/api/rbac/subjects-to-roles/${uuid}`,
      "/api/rbac/subjects-to-roles/dump",
    ]) {
      expect(matcher.matches(path, "GET")).toBe(false);
    }
  });

  /**
   * BDD Scenario: the revalidation rule is gone.
   *
   * Given: the composed allow-list matcher.
   * When: the path the removed rule named is tested.
   * Then: it is not allowed, because no route serves it.
   */
  it("does not allow the revalidation path no route serves", () => {
    expect(matcher.matches("/api/revalidation/revalidate", "GET")).toBe(false);
  });

  it("does not exempt the cache-clear route from RBAC", () => {
    expect(matcher.matches("/api/http-cache/clear", "GET")).toBe(false);
  });

  it("checks the Agent scheduler and job routes through RBAC", () => {
    expect(matcher.matches("/api/agent/agents/cron", "POST")).toBe(false);
    expect(matcher.matches("/api/agent/agents/cron", "GET")).toBe(false);
    expect(matcher.matches("/api/agent/agents/cron/extra", "POST")).toBe(false);
    expect(matcher.matches("/api/agent/agents", "POST")).toBe(false);
    expect(matcher.matches("/api/agent/agents/dummy", "POST")).toBe(false);
  });

  it("checks the execution scheduler through RBAC", () => {
    expect(matcher.matches("/api/rbac/executions/cron", "POST")).toBe(false);
    expect(matcher.matches("/api/rbac/executions/cron", "GET")).toBe(false);
    expect(matcher.matches("/api/rbac/executions/cron/extra", "POST")).toBe(
      false,
    );
  });

  it("ignores constructor rules that try to bypass permissions on new routes", () => {
    const extended = createAllowedRoutesMatcher([
      { regexPath: /\/api\/crm\/public-webhooks\/.*/, methods: ["POST"] },
    ]);

    expect(extended.matches("/api/crm/public-webhooks/stripe", "POST")).toBe(
      false,
    );
    expect(extended.matches("/api/crm/public-webhooks/stripe", "GET")).toBe(
      false,
    );
  });

  it("lets constructor deny rules narrow the framework exceptions", () => {
    const extended = createAllowedRoutesMatcher([
      {
        regexPath: /^\/api\/host\/pages\/seo\/?$/,
        methods: ["GET"],
        deny: true,
      },
    ]);

    expect(extended.matches("/api/host/pages/seo", "GET")).toBe(false);
    expect(extended.matches("/favicon.ico", "GET")).toBe(true);
  });

  it("applies Startup restrictions while ignoring additive Startup rules", () => {
    const originalRules = [...startupAllowedRoutes];
    startupAllowedRoutes.push(
      { regexPath: /^\/api\/project\/data$/, methods: ["GET"] },
      { regexPath: /^\/favicon\.ico$/, methods: ["GET"], deny: true },
    );

    try {
      const extended = createAllowedRoutesMatcher();
      expect(extended.matches("/api/project/data", "GET")).toBe(false);
      expect(extended.matches("/favicon.ico", "GET")).toBe(false);
      expect(extended.matches("/api/host/pages/seo", "GET")).toBe(true);
    } finally {
      startupAllowedRoutes.splice(
        0,
        startupAllowedRoutes.length,
        ...originalRules,
      );
    }
  });
});

it("exempts only GET Page SEO while protecting preview operations", () => {
  const matcher = createAllowedRoutesMatcher();
  expect(matcher.matches("/api/host/pages/seo", "GET")).toBe(true);
  expect(matcher.matches("/api/host/pages/seo/", "GET")).toBe(true);
  expect(matcher.matches("/api/host/pages/seo", "POST")).toBe(false);
  expect(matcher.matches("/api/host/pages/seo/other", "GET")).toBe(false);
  expect(matcher.matches("/api/host/pages/seo-preview", "POST")).toBe(false);
  expect(matcher.matches("/api/host/pages/seo-preview/page", "POST")).toBe(
    false,
  );
  expect(
    matcher.matches("/api/host/pages/seo-preview/page/other", "POST"),
  ).toBe(false);
  expect(matcher.matches("/api/host/pages/seo-preview", "PATCH")).toBe(false);
  expect(matcher.matches("/api/host/pages/seo-preview/export", "POST")).toBe(
    false,
  );
  expect(matcher.matches("/api/host/metadata", "POST")).toBe(false);
  expect(matcher.matches("/api/host/metadata/seo", "GET")).toBe(false);
  expect(matcher.matches("/api/host/metadata/preview", "POST")).toBe(false);
});

it("checks Page content through permissions", () => {
  const matcher = createAllowedRoutesMatcher();
  expect(matcher.matches("/api/host/pages/content", "GET")).toBe(false);
  expect(matcher.matches("/api/host/pages/content", "POST")).toBe(false);
  expect(matcher.matches("/api/host/pages/content", "PATCH")).toBe(false);
  expect(matcher.matches("/api/host/pages/content/anything", "GET")).toBe(
    false,
  );
  expect(matcher.matches("/api/host/metadata/content", "GET")).toBe(false);
});

it("requires RBAC permission before the Page indexing guard", () => {
  const matcher = createAllowedRoutesMatcher();
  const path = "/api/host/pages/indexing";
  expect(matcher.matches(path, "POST")).toBe(false);
  expect(matcher.matches(path, "GET")).toBe(false);
  expect(matcher.matches(path + "/submit", "POST")).toBe(false);
});
