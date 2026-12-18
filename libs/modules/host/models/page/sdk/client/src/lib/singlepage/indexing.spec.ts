/**
 * Given a browser with an active session and a separate public API origin,
 * when the operator submits selected URLs, the client SDK sends one
 * uncached request with its bearer token and keeps the provider status.
 */
import { api } from "./index";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@sps/shared-frontend-client-api";

jest.mock("@sps/host/models/page/sdk/model", () => ({
  clientHost: "https://api.site.test",
  route: "/api/host/pages",
}));
jest.mock("@tanstack/react-query", () => ({
  useMutation: jest.fn(),
  useQuery: jest.fn(),
}));
jest.mock("@sps/shared-frontend-client-api", () => ({
  factory: () => ({}),
  queryClient: { setQueryData: jest.fn() },
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  authorization: { headers: () => ({ Authorization: "Bearer fixture" }) },
}));

beforeEach(() => {
  jest.clearAllMocks();
});

it("submits only the chosen URLs via the public Page API without retries", async () => {
  const urls = ["https://site.test/en/blog"];
  const data = { status: 202, key: "verified", submitted: urls, skipped: [] };
  const fetcher = jest
    .spyOn(global, "fetch")
    .mockResolvedValue(Response.json({ data }));
  try {
    api.submitIndexing();
    const options = jest.mocked(useMutation).mock.calls[0][0];
    expect(options.retry).toBe(false);
    const submit = options.mutationFn as unknown as (
      input: string[],
    ) => Promise<unknown>;
    expect(await submit(urls)).toEqual(data);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, request] = fetcher.mock.calls[0];
    expect(url).toBe("https://api.site.test/api/host/pages/indexing");
    expect(new Headers(request?.headers).get("authorization")).toBe(
      "Bearer fixture",
    );
    expect(request).toMatchObject({
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      body: JSON.stringify({ action: "submit", urls }),
    });
  } finally {
    fetcher.mockRestore();
  }
});

it("starts a background scan with the distinct scan action and updates the shared status", async () => {
  const data = { status: "running", pendingUrls: [], pending: 0 };
  const fetcher = jest
    .spyOn(global, "fetch")
    .mockResolvedValue(Response.json({ data }));
  try {
    api.scanIndexing();
    const options = jest.mocked(useMutation).mock.calls[0][0];
    expect(options.retry).toBe(false);
    const scan = options.mutationFn as unknown as () => Promise<unknown>;
    expect(await scan()).toEqual(data);
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.site.test/api/host/pages/indexing",
      expect.objectContaining({
        body: JSON.stringify({ action: "scan" }),
        cache: "no-store",
        credentials: "omit",
        method: "POST",
      }),
    );
    const onSuccess = options.onSuccess as unknown as (value: unknown) => void;
    onSuccess(data);
    expect(queryClient.setQueryData).toHaveBeenCalledWith(
      ["/api/host/pages/indexing", "check"],
      expect.any(Function),
    );
    const update = jest.mocked(queryClient.setQueryData).mock.calls[0][1] as (
      previous: unknown,
    ) => unknown;
    expect(update({ key: "verified", scan: { status: "idle" } })).toEqual({
      key: "verified",
      scan: data,
    });
  } finally {
    fetcher.mockRestore();
  }
});

it("reads check status on demand with a cancellable authenticated SDK request", async () => {
  const data = { key: "verified", scan: { status: "complete" } };
  const fetcher = jest
    .spyOn(global, "fetch")
    .mockResolvedValue(Response.json({ data }));
  try {
    api.checkIndexing();
    const options = jest.mocked(useQuery).mock.calls[0][0];
    expect(options.enabled).toBe(false);
    expect(options.retry).toBe(false);
    const controller = new AbortController();
    const request = options.queryFn as (props: {
      signal: AbortSignal;
    }) => Promise<unknown>;
    expect(await request({ signal: controller.signal })).toEqual(data);
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.site.test/api/host/pages/indexing",
      expect.objectContaining({
        body: JSON.stringify({ action: "check" }),
        signal: controller.signal,
      }),
    );
    const [, optionsRead] = fetcher.mock.calls[0];
    expect(new Headers(optionsRead?.headers).get("authorization")).toBe(
      "Bearer fixture",
    );
  } finally {
    fetcher.mockRestore();
  }
});
