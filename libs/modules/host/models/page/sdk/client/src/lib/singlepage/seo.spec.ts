/**
 * BDD Suite: Page SEO preview transport.
 * Given: a legacy Metadata draft or authenticated Page draft.
 * When: the client requests a preview, with or without an editor activation.
 * Then: the API receives the draft and the appropriate query identity is used.
 */
import { api } from "./index";
import { useQuery } from "@tanstack/react-query";
import { consistencyQueryKey } from "@sps/shared-frontend-client-api";
jest.mock("@tanstack/react-query", () => ({
  useQuery: jest.fn((options) => options),
}));
jest.mock("@sps/shared-frontend-client-api", () => ({
  factory: () => ({}),
  consistencyQueryKey: jest.fn(() => [
    "private-preview",
    { principal: "admin" },
  ]),
  queryClient: {},
  Provider: () => null,
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  authorization: { headers: () => ({ Authorization: "Bearer fixture" }) },
}));
jest.mock("@sps/shared-utils", () => ({
  NEXT_PUBLIC_API_SERVICE_URL: "https://api.site.test",
  entityMetadataSchema: jest.requireActual("@sps/shared-utils/metadata")
    .entityMetadataSchema,
  responsePipe: async ({ res }: { res: Response }) => {
    if (!res.ok) throw new Error("Preview failed");
    return res.json();
  },
  transformResponseItem: (result: { data: unknown }) => result.data,
}));
describe("Page client SEO preview transport", () => {
  const fetcher = jest.fn();
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = fetcher;
  });
  it("calls Page API with unsaved form values and unwraps its data envelope", async () => {
    const draft = {
      url: "/blog/one",
      metadata: { title: "Draft" },
    };
    api.previewSeo(draft);
    const options = jest.mocked(useQuery).mock.calls[0][0] as any;
    expect(consistencyQueryKey).not.toHaveBeenCalled();
    expect(options.enabled).toBe(false);
    expect(options.gcTime).toBe(0);
    fetcher.mockResolvedValue(
      Response.json({
        data: { metadata: { title: "Resolved" }, structuredData: [] },
      }),
    );
    expect(await options.queryFn()).toEqual({
      metadata: { title: "Resolved" },
      structuredData: [],
    });
    expect(fetcher.mock.calls[0][0]).toMatch(
      /\/api\/host\/pages\/seo-preview$/,
    );
    expect(fetcher.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify(draft),
        cache: "no-store",
      }),
    );
  });
  it("sends an authenticated Page draft to the private preview route", async () => {
    const draft = {
      url: "/en/blog/one",
      page: {
        id: "440a13f6-cebb-4b9d-9e2d-adfc3e4544ee",
        metadata: { seo: { twitter: { title: { en: null } } } },
      },
    };
    const result = {
      metadata: { title: "Resolved" },
      sources: { title: "page-seo" },
      structuredData: [],
    };
    api.previewSeo(draft);
    const options = jest.mocked(useQuery).mock.calls[0][0] as any;
    expect(consistencyQueryKey).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/host\/pages\/seo-preview\/page$/),
      undefined,
      "https://api.site.test",
    );
    expect(options.queryKey).toEqual([
      "private-preview",
      { principal: "admin" },
      draft,
    ]);
    fetcher.mockResolvedValue(Response.json({ data: result }));
    expect(await options.queryFn()).toEqual(result);
    const [url, request] = fetcher.mock.calls[0];
    expect(url).toMatch(/\/api\/host\/pages\/seo-preview\/page$/);
    expect(new Headers(request.headers).get("Authorization")).toBe(
      "Bearer fixture",
    );
    expect(request).toMatchObject({
      method: "POST",
      body: JSON.stringify(draft),
      cache: "no-store",
      credentials: "omit",
    });
  });

  it("isolates editor activations in the authenticated query key without changing the draft request", async () => {
    const draft = {
      url: "/en/blog/one",
      page: { id: "440a13f6-cebb-4b9d-9e2d-adfc3e4544ee" },
    };
    api.previewSeo(draft, "editor:0");
    api.previewSeo(draft, "editor:1");
    const [first, second] = jest
      .mocked(useQuery)
      .mock.calls.map(([options]) => options as any);
    expect(first.queryKey).toEqual([
      "private-preview",
      { principal: "admin" },
      draft,
      "editor:0",
    ]);
    expect(second.queryKey).toEqual([
      "private-preview",
      { principal: "admin" },
      draft,
      "editor:1",
    ]);
    fetcher.mockImplementation(() =>
      Promise.resolve(Response.json({ data: { structuredData: [] } })),
    );
    await first.queryFn();
    await second.queryFn();
    expect(fetcher.mock.calls.map(([, request]) => request.body)).toEqual([
      JSON.stringify(draft),
      JSON.stringify(draft),
    ]);
  });
});
