/**
 * Given a browser with an active session and a separate public API origin,
 * when the operator submits selected URLs, the client SDK sends one
 * uncached request with its bearer token and keeps the provider status.
 */
import { api } from "./index";
import { useMutation } from "@tanstack/react-query";

jest.mock("@sps/host/models/page/sdk/model", () => ({
  clientHost: "https://api.site.test",
  route: "/api/host/pages",
}));
jest.mock("@tanstack/react-query", () => ({
  useMutation: jest.fn(),
}));
jest.mock("@sps/shared-frontend-client-api", () => ({
  factory: () => ({}),
  queryClient: {},
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  authorization: { headers: () => ({ Authorization: "Bearer fixture" }) },
}));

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
