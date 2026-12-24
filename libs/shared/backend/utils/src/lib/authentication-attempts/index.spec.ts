/**
 * BDD Suite: in-process password attempts.
 *
 * Given: concurrent checks and a bounded set of accounts.
 * When: checks fail, finish late or outlive a window.
 * Then: only failures and pending checks consume slots and lockouts expire.
 */
import { AuthenticationAttempts } from "./index";

beforeEach(() => {
  jest.useFakeTimers({ now: 120_000 });
});
afterEach(() => {
  jest.useRealTimers();
});

it("reserves concurrent attempts, counts failures and releases each successful check once", async () => {
  const attempts = new AuthenticationAttempts(undefined, 2, 3, 60);
  const [a, b, rejected] = await Promise.all(
    Array.from({ length: 3 }, () => attempts.reserve("owner")),
  );
  expect(rejected).toMatchObject({
    allowed: false,
    firstExceeded: true,
    retryAfterInSeconds: 60,
  });
  expect(await attempts.reserve("owner")).toMatchObject({
    allowed: false,
    firstExceeded: false,
  });
  await attempts.finish("owner", a.receipt, true);
  expect(
    (await attempts.finish("owner", b.receipt, false)).previousFailures,
  ).toBe(1);
  await attempts.finish("owner", b.receipt, false);
  const c = await attempts.reserve("owner");
  expect(c.allowed).toBe(true);
  expect((await attempts.reserve("owner")).allowed).toBe(false);
  jest.advanceTimersByTime(60_000);
  const d = await attempts.reserve("owner");
  expect(d.allowed).toBe(true);
  await attempts.finish("owner", c.receipt, true);
  await attempts.finish("owner", d.receipt, true);
  expect(await attempts.reserve("owner")).toMatchObject({
    allowed: false,
    retryAfterInSeconds: 3540,
  });
  jest.advanceTimersByTime(3_540_000);
  expect((await attempts.reserve("owner")).allowed).toBe(true);
});

it("keeps late completions out of the new window and frees capacity after inactivity", async () => {
  const attempts = new AuthenticationAttempts(undefined, 1, 3, 10, 1);
  const previous = await attempts.reserve("first");
  expect((await attempts.reserve("second")).allowed).toBe(false);
  jest.advanceTimersByTime(10_000);
  const current = await attempts.reserve("first");
  expect(current.allowed).toBe(true);
  await attempts.finish("first", previous.receipt, false);
  expect((await attempts.reserve("first")).allowed).toBe(false);
  await attempts.finish("first", current.receipt, false);
  expect((await attempts.reserve("second")).allowed).toBe(true);
  jest.advanceTimersByTime(3_600_000);
  expect((await attempts.reserve("third")).allowed).toBe(true);
});
