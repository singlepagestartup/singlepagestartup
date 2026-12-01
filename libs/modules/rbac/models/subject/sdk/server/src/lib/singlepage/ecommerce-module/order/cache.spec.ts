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
        id: "subject-id",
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
});
