/**
 * BDD Suite: subject cart aggregate cache policy.
 *
 * Given: cart data can change through checkout jobs and cleanup outside the browser.
 * When: a cart aggregate is requested through the subject SDK.
 * Then: the request bypasses browser, Next.js, and API HTTP caches.
 */

import { action as list } from "./list";
import { action as quantity } from "./quantity";
import { action as total } from "./total";
import { action as ordersToProducts } from "../orders-to-products/list";

jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  ...jest.requireActual("@sps/rbac/models/subject/sdk/model"),
  serverHost: "http://api.test",
  clientHost: "https://public-api.example.test/gateway",
}));

const subjectId = "019414a0-811e-7234-a789-12e456789abc";

describe("subject cart aggregate cache policy", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = jest.fn().mockImplementation(async () => {
      return new Response(JSON.stringify({ data: [] }), {
        headers: {
          "Content-Type": "application/json",
        },
      });
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  /**
   * BDD Scenario: every cart aggregate bypasses stale HTTP data.
   *
   * Given: a caller supplies its own request headers and a cache preference.
   * When: list, quantity, total, and order lines are fetched.
   * Then: caller headers are preserved while no-store remains enforced.
   */
  const callerHeaders = {
    Authorization: "Bearer test",
    "cache-control": "private",
  };
  it.each([
    ["record", callerHeaders],
    ["Headers", new Headers(callerHeaders)],
  ] as const)(
    "forces no-store on every cart aggregate with %s headers",
    async (_kind, headers) => {
      const props = {
        id: subjectId,
        host: "http://api.test",
        options: {
          cache: "force-cache" as const,
          next: { revalidate: 60 },
          headers,
        },
      };

      await list(props);
      await quantity(props);
      await total(props);
      await ordersToProducts(props);

      expect(global.fetch).toHaveBeenCalledTimes(4);

      for (const [, options] of (global.fetch as jest.Mock).mock.calls) {
        expect(options).toMatchObject({
          cache: "no-store",
          next: { revalidate: 0 },
          credentials: "include",
          method: "GET",
        });
        const headers = new Headers(options.headers);
        expect(headers.get("Authorization")).toBe("Bearer test");
        expect(headers.get("Cache-Control")).toBe("no-store");
      }
    },
  );
  it.each([
    ["quantity", quantity],
    ["total", total],
  ] as const)(
    "%s sends authenticated requests only to the configured cart endpoint",
    async (operation, read) => {
      for (const [host, base] of [
        [undefined, "http://api.test"],
        ["http://api.test/", "http://api.test"],
        [
          "https://public-api.example.test/gateway",
          "https://public-api.example.test/gateway",
        ],
      ] as const) {
        await read({
          id: subjectId,
          host,
          params: { filters: { and: [{ value: "paid & reserved" }] } },
          options: {
            redirect: "follow",
            headers: { Authorization: "Bearer test" },
          },
        });
        const [target, init] = (global.fetch as jest.Mock).mock.lastCall!;
        const url = new URL(target);
        expect(url.origin + url.pathname).toBe(
          `${base}/api/rbac/subjects/${subjectId}/ecommerce-module/orders/${operation}`,
        );
        expect(url.searchParams.get("filters[and][0][value]")).toBe(
          "paid & reserved",
        );
        expect(init.redirect).toBe("error");
        expect(new Headers(init.headers).get("Authorization")).toBe(
          "Bearer test",
        );
      }
    },
  );
  it.each([quantity, total])(
    "rejects an unconfigured base or invalid ID before dispatch",
    async (read) => {
      await expect(
        read({ id: subjectId, host: "https://unconfigured.example.test" }),
      ).rejects.toThrow("Validation error");
      await expect(read({ id: "not-a-subject-uuid" })).rejects.toThrow(
        "Validation error",
      );
      expect(global.fetch).not.toHaveBeenCalled();
    },
  );
});
