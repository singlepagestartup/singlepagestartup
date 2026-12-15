/**
 * BDD Suite: Current Subject requests.
 *
 * Given: the server and browser have configured API addresses.
 * When: a caller reads the current Subject with an access token.
 * Then: the SDK sends an uncached request only to a configured API and refuses redirects.
 */
import { action } from "./me";

jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  serverHost: "https://api.example.test/internal/",
  clientHost: "https://public.example.test/gateway",
  route: "/api/rbac/subjects",
}));

afterEach(() => jest.restoreAllMocks());

it.each([
  { host: undefined, base: "https://api.example.test/internal" },
  {
    host: "https://public.example.test/gateway/",
    base: "https://public.example.test/gateway",
  },
])(
  "reads the current Subject from $base without caching or following redirects",
  async ({ host, base }) => {
    const subject = { id: "visitor", authenticated: true };
    const request = jest
      .spyOn(global, "fetch")
      .mockResolvedValue(Response.json({ data: subject }));

    await expect(
      action({
        host,
        options: {
          headers: {
            Authorization: "Bearer visitor",
            "Cache-Control": "public",
          },
          method: "POST",
          redirect: "follow",
          cache: "force-cache",
          next: { revalidate: 60, cache: "force-cache" },
        },
      }),
    ).resolves.toEqual(subject);

    const [target, options] = request.mock.calls[0];
    expect(String(target)).toBe(base + "/api/rbac/subjects/authentication/me");
    expect(options).toMatchObject({
      method: "GET",
      redirect: "error",
      cache: "no-store",
      next: { revalidate: 0, cache: "no-store" },
    });
    const headers = new Headers(options?.headers);
    expect(headers.get("Authorization")).toBe("Bearer visitor");
    expect(headers.get("Cache-Control")).toBe("no-store");
  },
);

it.each(["https://other.example.test", "https://api.example.test/other"])(
  "rejects an unconfigured API base %s before sending the token",
  async (host) => {
    const request = jest
      .spyOn(global, "fetch")
      .mockResolvedValue(Response.json({}));
    await expect(
      action({
        host,
        options: { headers: { Authorization: "Bearer visitor" } },
      }),
    ).rejects.toThrow("Expected a configured API host");
    expect(request).not.toHaveBeenCalled();
  },
);
