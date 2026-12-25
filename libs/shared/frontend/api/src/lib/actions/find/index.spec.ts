/**
 * BDD Suite: Collection and detail reads.
 * Given: an ordered collection whose records have individual read permissions.
 * When: a caller requests the records or just their metadata.
 * Then: the SDK preserves order, omits denied details and respects cancellation and cache options.
 */
import { REACT_QUERY_MAX_CONCURRENT_QUERIES } from "@sps/shared-utils";
import { action as find } from ".";
import { action as count } from "../count";
import { action as findById } from "../find-by-id";

const route = "/api/blog/articles-to-website-builder-module-widgets";
const host = "https://api.example.test";
const first = "ce69455f-45bf-4aba-8ccf-a76fa08e69cc";
const second = "a43137dc-e532-4847-a3b6-a383084741cf";
const denied = "9751eb7e-755c-42d2-8b5a-b01b3aeff1a6";
const metadata = [first, denied, second, first].map((id, orderIndex) => ({
  id,
  orderIndex,
}));
const list = () => Response.json({ metadataOnly: true, data: metadata });

afterEach(() => jest.restoreAllMocks());

it.each([401, 403, 404])(
  "loads permitted records once in placement order and omits %i details",
  async (status) => {
    const fetch = jest
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (url, options) => {
        expect(new Headers(options?.headers).get("Authorization")).toBe(
          "Bearer reader",
        );
        if (String(url).includes("?limit=")) return list();
        expect(options?.cache).toBe("no-store");
        const id = String(url).slice((host + route + "/").length, -1);
        if (id === denied)
          return Response.json({ error: "Unavailable" }, { status });
        if (id === first)
          await new Promise((resolve) => setTimeout(resolve, 5));
        return Response.json({ data: { id, title: "visible" } });
      });
    const onCollectionRead = jest.fn();
    const result = await find({
      route,
      host,
      onCollectionRead,
      params: { limit: 4 },
      options: { headers: new Headers({ Authorization: "Bearer reader" }) },
    });
    expect(result).toEqual(
      [first, second, first].map((id) => ({ id, title: "visible" })),
    );
    expect(onCollectionRead).toHaveBeenCalledTimes(1);
    expect(onCollectionRead).toHaveBeenCalledWith([
      first,
      denied,
      second,
      first,
    ]);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      host + route + "?limit=4",
      ...[first, denied, second].map((id) => host + route + "/" + id + "?"),
    ]);
  },
);

it("confirms full and empty lists without inventing detail positions", async () => {
  const reads: (readonly string[] | undefined)[] = [];
  const onCollectionRead = (ids?: readonly string[]) => {
    reads.push(ids);
  };
  const data = [{ id: first, title: "visible" }];
  jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ data }))
    .mockResolvedValueOnce(Response.json({ metadataOnly: true, data: [] }));
  await expect(find({ route, host, onCollectionRead })).resolves.toEqual(data);
  await expect(find({ route, host, onCollectionRead })).resolves.toEqual([]);
  expect(reads).toEqual([undefined, undefined]);
});

it.each([false, true])(
  "isolates list cache headers and preserves explicit no-store (%s)",
  async (explicit) => {
    const fetch = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        Response.json({ metadataOnly: true, data: [{ id: first }] }),
      )
      .mockResolvedValueOnce(Response.json({ data: { id: first } }));
    const signal = new AbortController().signal;
    await find({
      route,
      host,
      params: { filters: { and: [{ column: "title", value: "private" }] } },
      options: {
        signal,
        headers: explicit ? { "Cache-Control": "no-store" } : undefined,
      },
    });
    const [list, detail] = fetch.mock.calls.map(([, options]) => options);
    expect(new Headers(list?.headers).get("Cache-Control")).toBe("no-store");
    expect(new Headers(detail?.headers).get("Cache-Control")).toBe(
      explicit ? "no-store" : null,
    );
    expect(detail?.cache).toBe("no-store");
    expect(detail?.signal).toBe(signal);
  },
);

it("limits simultaneous detail requests on a large page", async () => {
  const rows = Array.from(
    { length: REACT_QUERY_MAX_CONCURRENT_QUERIES + 2 },
    () => ({ id: crypto.randomUUID() }),
  );
  let running = 0;
  let peak = 0;
  jest.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    if (url === host + route + "?")
      return Response.json({ metadataOnly: true, data: rows });
    running++;
    peak = Math.max(peak, running);
    await new Promise((resolve) => setTimeout(resolve, 5));
    running--;
    const id = new URL(String(url)).pathname.split("/").at(-1);
    return Response.json({ data: { id } });
  });
  expect(await find({ route, host })).toEqual(rows);
  expect(peak).toBe(REACT_QUERY_MAX_CONCURRENT_QUERIES);
});

it("keeps an explicit metadata reader on one request and rejects unmarked data", async () => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(list())
    .mockResolvedValueOnce(
      Response.json({ data: [{ id: first, title: "old content" }] }),
    );
  expect(await find({ route, host, metadataOnly: true })).toEqual(metadata);
  expect(fetch).toHaveBeenCalledTimes(1);
  await expect(find({ route, host, metadataOnly: true })).rejects.toThrow(
    "Missing collection metadata marker",
  );
});

it("rejects malformed or mismatched IDs and propagates unexpected failures", async () => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json({ metadataOnly: true, data: [{ id: "../other" }] }),
    )
    .mockResolvedValueOnce(
      Response.json({ metadataOnly: true, data: [{ id: first }] }),
    )
    .mockResolvedValueOnce(Response.json({ data: { id: second } }))
    .mockResolvedValueOnce(
      Response.json({ metadataOnly: true, data: [{ id: first }] }),
    )
    .mockResolvedValueOnce(
      Response.json({ error: "Service failed" }, { status: 500 }),
    );
  await expect(find({ route, host })).rejects.toThrow(
    "Invalid collection record ID",
  );
  expect(fetch).toHaveBeenCalledTimes(1);
  await expect(find({ route, host })).rejects.toThrow(
    "Unexpected detail record ID",
  );
  const onCollectionRead = jest.fn();
  await expect(find({ route, host, onCollectionRead })).rejects.toMatchObject({
    status: 500,
  });
  expect(onCollectionRead).not.toHaveBeenCalled();
});

it("bypasses Next caching for content details, hidden searches, sorts and counts", async () => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () =>
      Response.json({ metadataOnly: true, data: [] }),
    );
  const query = {
    filters: {
      and: [{ column: "title->>ru", method: "ilike", value: "private" }],
    },
  };
  await find({ route, host, params: query });
  await count({ route, host, params: query });
  await find({
    route,
    host,
    params: { orderBy: { and: [{ column: "variant", method: "desc" }] } },
  });
  await findById({ route, host, id: first });
  const orderBy = { and: [{ column: "orderIndex", method: "asc" }] };
  await find({
    route: "/api/website-builder/widgets",
    host,
    params: { orderBy },
  });
  expect(fetch.mock.calls.map(([, options]) => options?.cache)).toEqual(
    Array(5).fill("no-store"),
  );
  fetch.mockClear();
  await find({ route, host, params: { limit: 3, orderBy } });
  await count({ route: "/api/ecommerce/orders", host, params: query });
  expect(fetch.mock.calls.map(([, options]) => options?.cache)).toEqual([
    undefined,
    "no-store",
  ]);
});

describe("Given: a caller cancels an outstanding collection request", () => {
  it.each([
    ["list", find],
    ["count", count],
  ] as const)(
    "When: requesting the %s Then: the transport stops before returning data",
    async (_, action) => {
      const controller = new AbortController();
      const request = action(
        { host, route, options: { signal: controller.signal } },
        async (_url, init) => {
          init?.signal?.throwIfAborted();
          return Response.json({ data: [] });
        },
      );
      controller.abort();
      await expect(request).rejects.toMatchObject({ name: "AbortError" });
    },
  );
});

it("keeps the restricted view through hydration without sharing a Next cache entry", async () => {
  const read = jest.fn(async (url: string, options: RequestInit) => {
    expect(options.cache).toBe("no-store");
    expect(options).toHaveProperty("next", { revalidate: 0 });
    expect(new Headers(options.headers).get("Cache-Control")).toBe("no-store");
    if (url === host + route + "?deleted=only&limit=1") {
      return Response.json({ metadataOnly: true, data: [{ id: first }] });
    }
    if (url === host + route + "/count?deleted=only&limit=1") {
      return Response.json({ data: 1 });
    }
    expect(url).toBe(host + route + "/" + first + "?deleted=only");
    return Response.json({
      data: { id: first, deletedAt: "2026-01-02T03:04:05.000Z" },
    });
  });
  const input = {
    route,
    host,
    params: { deleted: "only", limit: 1 },
    options: { next: { revalidate: 120 } },
  };
  expect(await find(input, read)).toMatchObject([{ id: first }]);
  expect(await count(input, read)).toBe(1);
  expect(read).toHaveBeenCalledTimes(3);
});
