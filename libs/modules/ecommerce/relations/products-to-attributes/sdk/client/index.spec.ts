/**
 * BDD Suite: products-to-attributes public SDK.
 *
 * Given: suite fixtures and test doubles are prepared for deterministic behavior.
 * When: a scenario action from this suite is executed.
 * Then: assertions verify expected observable behavior and contracts.
 */

import { api, queryClient, Provider } from "./index";
import {
  api as singlepageApi,
  queryClient as singlepageQueryClient,
  Provider as SinglepageProvider,
} from "./src/lib/singlepage";

describe("products-to-attributes public SDK", () => {
  it("reuses singlepage api and provider contracts", () => {
    expect(api).toBe(singlepageApi);
    expect(queryClient).toBe(singlepageQueryClient);
    expect(Provider).toBe(SinglepageProvider);
  });
});
