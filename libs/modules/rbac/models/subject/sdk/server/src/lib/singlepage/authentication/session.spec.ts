/**
 * BDD Suite: inherited session SDK.
 * Given: a Startup override points the SDK at its own API.
 * When: a server or a browser requests renewal.
 * Then: the server retains its pair and only the browser uses the cookie.
 */
import { action } from "./refresh";

afterEach(() => {
  jest.restoreAllMocks();
});

it("keeps a legacy JSON pair out of the browser and sends no refresh body", async () => {
  const fetchRequest = jest
    .spyOn(global, "fetch")
    .mockResolvedValue(
      Response.json({ data: { jwt: "access", refresh: "legacy" } }),
    );
  const result = await action({
    host: "https://api.example.org",
    browserSession: "a".repeat(24),
    options: { credentials: "omit", headers: { "X-SPS-Consistency": "1" } },
  });
  expect(result).toEqual({ jwt: "access" });
  const [url, request] = fetchRequest.mock.calls[0];
  expect(new URL(String(url)).origin).toBe("https://api.example.org");
  expect(request?.credentials).toBe("include");
  expect(request?.body).toBeUndefined();
  expect(new Headers(request?.headers).get("X-SPS-Session")).toBe(
    "a".repeat(24),
  );
  expect(new Headers(request?.headers).get("X-SPS-Consistency")).toBe("1");
});

it("keeps multipart renewal and the returned pair for a server client", async () => {
  const pair = { jwt: "access", refresh: "next" };
  const fetchRequest = jest
    .spyOn(global, "fetch")
    .mockResolvedValue(Response.json({ data: pair }));
  await expect(action({ data: { refresh: "existing" } })).resolves.toEqual(
    pair,
  );
  const request = fetchRequest.mock.calls[0][1];
  expect((request?.body as FormData).get("data")).toBe(
    JSON.stringify({ refresh: "existing" }),
  );
  expect(new Headers(request?.headers).has("X-SPS-Session")).toBe(false);
});
