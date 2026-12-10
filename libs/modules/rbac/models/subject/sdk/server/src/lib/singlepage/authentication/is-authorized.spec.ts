import { action } from "./is-authorized";

jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  serverHost: "https://api.example.test/internal",
  clientHost: "https://public.example.test/gateway",
  route: "/api/rbac/subjects",
}));

afterEach(() => jest.restoreAllMocks());

it.each([
  [undefined, "https://api.example.test/internal"],
  [
    "https://public.example.test/gateway/",
    "https://public.example.test/gateway",
  ],
])(
  "checks the requested permission on the configured API (%s)",
  async (host, base) => {
    const request = jest
      .spyOn(global, "fetch")
      .mockResolvedValue(Response.json({ data: { ok: true } }));
    const permission = {
      route: "/api/ecommerce/orders?view=open&sort=date",
      method: "PATCH",
      type: "HTTP",
    } as const;
    await expect(
      action({
        host,
        params: { permission },
        options: {
          headers: new Headers({ Authorization: "Bearer visitor" }),
          next: { revalidate: 0 },
        },
      }),
    ).resolves.toEqual({ ok: true });

    const [target, options] = request.mock.calls[0];
    const url = new URL(String(target));
    expect(url.origin + url.pathname).toBe(
      base + "/api/rbac/subjects/authentication/is-authorized",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      "permission[route]": permission.route,
      "permission[method]": "PATCH",
      "permission[type]": "HTTP",
    });
    expect(options).toMatchObject({
      method: "GET",
      redirect: "error",
      credentials: "include",
      next: { revalidate: 0 },
    });
    expect(new Headers(options?.headers).get("Authorization")).toBe(
      "Bearer visitor",
    );
  },
);

it("rejects an unconfigured API base locally", async () => {
  const request = jest
    .spyOn(global, "fetch")
    .mockResolvedValue(Response.json({}));
  await expect(
    action({
      host: "unconfigured",
      params: { permission: { route: "/api/host/pages", method: "GET" } },
    }),
  ).rejects.toThrow("Expected a configured API host");
  expect(request).not.toHaveBeenCalled();
});
