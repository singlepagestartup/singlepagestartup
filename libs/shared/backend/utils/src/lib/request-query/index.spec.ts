/**
 * Given a Hono query with missing, empty and already decoded parameters.
 * When an API handler reads nested keys through qs.
 * Then missing keys stay absent and supplied strings keep their exact values.
 */
import { parseRequestQuery } from "./index";

it("keeps empty and decoded values when parsing nested parameters", () => {
  expect(
    parseRequestQuery({
      "permission[route]": "/api/a+b%20c",
      "permission[method]": "GET",
      "permission[type]": undefined,
      search: "",
    }),
  ).toEqual({
    permission: { route: "/api/a+b%20c", method: "GET" },
    search: "",
  });
});
