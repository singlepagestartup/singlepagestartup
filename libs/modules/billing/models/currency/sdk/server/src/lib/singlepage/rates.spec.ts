import { api } from "@sps/billing/models/currency/sdk/server";
import { route, serverHost } from "@sps/billing/models/currency/sdk/model";

afterEach(() => {
  jest.restoreAllMocks();
});

it("reads the requested pair, source and time window without rounding the rate", async () => {
  const observation = {
    rate: "90.25000000000000001",
    observedAt: "2026-04-01T04:30:00Z",
  };
  const fetcher = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ data: [observation] }));
  const params = {
    quoteCurrencyId: "quote",
    provider: "simulated",
    from: "2026-04-01T00:00:00+03:00",
    to: "2026-04-02T00:00:00+03:00",
    limit: 50,
  };

  const result = await api.rateHistory({
    id: "base",
    host: "http://localhost",
    params,
    options: { headers: { Authorization: "Bearer example" } },
  });

  expect(result).toEqual([observation]);
  const [input, init] = fetcher.mock.calls[0];
  const url = new URL(String(input));
  expect(url.pathname).toBe(`${route}/base/rates`);
  expect(Object.fromEntries(url.searchParams)).toEqual({
    ...params,
    limit: "50",
  });
  expect(init).toMatchObject({ method: "GET", cache: "no-store" });
  const headers = new Headers(init?.headers);
  expect(headers.get("Authorization")).toBe("Bearer example");
  expect(headers.get("X-SPS-Consistency")).toBe("1");
});

it("sends a manual refresh only to the configured API host with its operator header", async () => {
  const data = { status: "imported", inserted: 2 };
  const fetcher = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json({ data }));
  const request = {
    id: "base",
    host: "https://another.example",
    options: { headers: { "X-RBAC-SECRET-KEY": "example" } },
  };
  await expect(api.refreshRates(request)).resolves.toEqual(data);
  expect(fetcher).toHaveBeenCalledWith(
    `${serverHost}${route}/base/rates/refresh`,
    expect.objectContaining({
      method: "POST",
      headers: request.options.headers,
      redirect: "error",
    }),
  );
});
