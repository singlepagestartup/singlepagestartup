/**
 * BDD Suite: Memory cache replacement.
 * Given: a live cache entry and an observer validating its value.
 * When: a caller peeks at the entry or replaces it during validation.
 * Then: a peek records no read and a pending validation cannot evict the replacement.
 */
import { observeMemoryCache, util } from "./memory-cache";

it("peeks at a live entry without tracking a read or evicting peers on replacement", () => {
  const cache = util({ ttlMs: 1_000, maxSize: 2 });
  const reads: string[] = [];
  const stop = observeMemoryCache(({ type }) => {
    reads.push(type);
  });
  jest.useFakeTimers();
  try {
    cache.set("a", "first");
    cache.set("b", "second");
    cache.set("b", "updated");
    expect(cache.peek("b")).toBe("updated");
    expect(reads).toEqual(["set", "set", "set"]);
    expect(cache.get("a")).toBe("first");
    expect(reads.at(-1)).toBe("get");
    jest.advanceTimersByTime(1_000);
    expect(cache.peek("a")).toBeUndefined();
  } finally {
    stop();
    jest.useRealTimers();
  }
});

it.each([true, false])(
  "never returns or evicts a replacement while validating an older value (%s)",
  async (valid) => {
    const cache = util({ ttlMs: 30_000 });
    cache.set("permission", "old");
    const remove = observeMemoryCache(({ type }) => {
      if (type !== "validate") return;
      cache.set("permission", "replacement");
      return valid;
    });
    try {
      await expect(cache.getAsync("permission")).resolves.toBeUndefined();
    } finally {
      remove();
    }
    expect(cache.get("permission")).toBe("replacement");
  },
);
