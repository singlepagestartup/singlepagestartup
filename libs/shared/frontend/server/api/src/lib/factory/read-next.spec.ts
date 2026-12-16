/**
 * BDD Suite: Next.js guest reads.
 * Given: a guest collection with individually authorized details.
 * When: a page reads it again after a denial or a change in permissions.
 * Then: eligible responses are cached separately and the next read rechecks omitted details.
 */
import { actions } from "@sps/shared-frontend-api";
import { consistencyRequestOptions } from "@sps/shared-utils";
import { readNext } from "./read-next";

const mockEntries = new Map<string, unknown>();
const mockTags: string[][] = [];
jest.mock("next/cache", () => ({
  unstable_cache:
    (
      load: () => Promise<unknown>,
      parts: string[],
      config: { tags: string[] },
    ) =>
    async () => {
      const key = parts.join(":");
      mockTags.push(config.tags);
      if (!mockEntries.has(key)) mockEntries.set(key, await load());
      return mockEntries.get(key);
    },
}));

const original = process.env.HOST_SERVICE_REVALIDATION_SECRET;
const url = "https://api.example.test/api/items";
const headers = {
  "X-SPS-Public-Cache": "1",
  "X-SPS-Consistency": "registered",
};
const guest = async () =>
  readNext(url, await consistencyRequestOptions(url, { next: {} }));
beforeEach(() => {
  process.env.HOST_SERVICE_REVALIDATION_SECRET = "test";
  mockEntries.clear();
  mockTags.length = 0;
});
afterEach(() => {
  if (original === undefined)
    delete process.env.HOST_SERVICE_REVALIDATION_SECRET;
  else process.env.HOST_SERVICE_REVALIDATION_SECRET = original;
  jest.restoreAllMocks();
});

it("caches a list and each permitted detail independently and rechecks an omitted detail", async () => {
  const id = "0458d633-152f-4dc5-b74b-987a155c61af";
  const request = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json({ metadataOnly: true, data: [{ id }] }, { headers }),
    )
    .mockResolvedValueOnce(Response.json({ error: "Private" }, { status: 403 }))
    .mockResolvedValueOnce(Response.json({ data: { id } }, { headers }))
    .mockResolvedValueOnce(
      Response.json({ error: "Private" }, { status: 403 }),
    );
  const find = () =>
    actions.find(
      {
        host: "https://api.example.test",
        route: "/api/items",
        params: {
          filters: { and: [{ column: "widgetId", method: "eq", value: id }] },
        },
      },
      readNext,
    );
  expect(await find()).toEqual([]);
  expect(await find()).toEqual([{ id }]);
  expect(await find()).toEqual([{ id }]);
  expect(request).toHaveBeenCalledTimes(3);
  const tags = request.mock.calls.map(([, options]) =>
    new Headers(options?.headers).get("X-SPS-Query-Tag"),
  );
  expect(tags[0]).not.toEqual(tags[1]);
  expect(tags[1]).toEqual(tags[2]);
  expect(mockTags).toEqual([
    [tags[0]],
    [tags[1]],
    [tags[0]],
    [tags[1]],
    [tags[0]],
    [tags[1]],
  ]);
  for (const key of mockEntries.keys())
    if (key.startsWith(tags[1]!)) mockEntries.delete(key);
  expect(await find()).toEqual([]);
  expect(request).toHaveBeenCalledTimes(4);
  expect(mockEntries.size).toBe(1);
});

it.each([
  { Authorization: "Bearer user" },
  { Cookie: "session=user" },
  { "X-RBAC-SECRET-KEY": "key" },
  { "X-Other": "tenant" },
  { "Cache-Control": "no-store" },
] as Record<string, string>[])(
  "keeps personalized and explicit bypass requests outside the guest cache",
  async (input) => {
    const request = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json({ data: [] }));
    const options = await consistencyRequestOptions(url, {
      headers: input,
      next: {},
    });
    await readNext(url, options);
    expect(mockTags).toEqual([]);
    expect(request).toHaveBeenCalledWith(
      url,
      expect.objectContaining({ cache: "no-store" }),
    );
  },
);

it("skips the cache without a revalidation secret or a complete API registration", async () => {
  const request = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json({}, { headers: { "X-SPS-Consistency": "registered" } }),
    )
    .mockResolvedValueOnce(
      Response.json({}, { headers: { "X-SPS-Public-Cache": "1" } }),
    )
    .mockResolvedValueOnce(
      Response.json(
        {},
        { headers: { ...headers, "Set-Cookie": "session=guest" } },
      ),
    )
    .mockResolvedValueOnce(Response.json({}, { headers }));
  for (let i = 0; i < 3; i++) expect((await guest()).status).toBe(200);
  delete process.env.HOST_SERVICE_REVALIDATION_SECRET;
  await guest();
  expect(request).toHaveBeenCalledTimes(4);
  expect(mockEntries.size).toBe(0);
});

it("never serves the stale entry during background renewal", async () => {
  jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ data: "public" }, { headers }))
    .mockResolvedValueOnce(Response.json({}, { status: 403 }));
  expect((await guest()).status).toBe(200);
  const now = Date.now();
  jest.spyOn(Date, "now").mockReturnValue(now + 3_601_000);
  expect((await guest()).status).toBe(403);
});

it("honors find revalidate=0 on the list and every detail", async () => {
  const id = "0458d633-152f-4dc5-b74b-987a155c61af";
  const request = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json({ metadataOnly: true, data: [{ id }] }, { headers }),
    )
    .mockResolvedValueOnce(Response.json({ data: { id } }, { headers }));
  expect(
    await actions.find(
      {
        host: "https://api.example.test",
        route: "/api/items",
        revalidate: 0,
        options: { next: { revalidate: 1800 } },
      },
      readNext,
    ),
  ).toEqual([{ id }]);
  expect(mockTags).toEqual([]);
  expect(request).toHaveBeenCalledTimes(2);
  for (const [, init] of request.mock.calls) {
    expect(init?.cache).toBe("no-store");
    expect(new Headers(init?.headers).has("X-SPS-Query-Tag")).toBe(false);
  }
});
