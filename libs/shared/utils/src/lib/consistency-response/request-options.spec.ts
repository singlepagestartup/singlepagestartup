import { consistencyRequestOptions } from "./request-options";

it("keeps a guest query for a day unless the caller requests a shorter lifetime", async () => {
  const url = "https://api.example.test/api/items";
  for (const [requested, expected] of [
    [undefined, 86400],
    [86400, 86400],
    [172800, 86400],
    [60, 60],
  ]) {
    const result = await consistencyRequestOptions(url, {
      next: { revalidate: requested },
    });
    expect(result.next.revalidate).toBe(expected);
  }
});

it("keeps private Next fetches dynamic without disabling the authorized API cache", async () => {
  const result = await consistencyRequestOptions("http://localhost/api/items", {
    next: {},
    headers: { Authorization: "private-token" },
  });
  expect(result.cache).toBe("no-store");
  expect(result.next?.revalidate).toBe(0);
  expect(
    new Headers(result.headers as HeadersInit).get("Cache-Control"),
  ).toBeNull();
});

it("preserves an explicit API cache bypass", async () => {
  const result = await consistencyRequestOptions("http://localhost/api/items", {
    next: {},
    headers: { "Cache-Control": "no-store" },
  });
  expect(new Headers(result.headers as HeadersInit).get("Cache-Control")).toBe(
    "no-store",
  );
  expect(result.cache).toBe("no-store");
});

it("isolates guest queries from legacy collection-wide registrations", async () => {
  const url = "https://api.example.test/api/items?limit=5";
  const guest = async (language: string) => {
    const { headers, next } = await consistencyRequestOptions(url, {
      headers: { "Accept-Language": language },
      next: {},
    });
    const tag = new Headers(headers as HeadersInit).get("X-SPS-Query-Tag");
    expect(next.tags).toEqual([tag]);
    return tag;
  };
  const old = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify([url, null, "ru", null])),
  );
  const tag = await guest("ru");
  expect(tag).toMatch(/^sps:q:[a-f0-9]{64}$/);
  expect(tag).not.toEqual("sps:q:" + Buffer.from(old).toString("hex"));
  expect(tag).toEqual(await guest("ru"));
  expect(tag).not.toEqual(await guest("en"));
});
