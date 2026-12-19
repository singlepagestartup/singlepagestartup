import { GET } from "./route";

let mockSiteUrl = "";

jest.mock("@sps/shared-utils", () => ({
  get NEXT_PUBLIC_HOST_SERVICE_URL() {
    return mockSiteUrl;
  },
}));

it.each([
  ["https://singlepagestartup.com/", "https://singlepagestartup.com"],
  ["https://example.test/ru", "https://example.test"],
  [
    "https://preview.singlepagestartup.com/",
    "https://preview.singlepagestartup.com",
  ],
  ["http://localhost:3000/", "http://localhost:3000"],
  [
    "https://singlepagestartup.com/%0d%0aDisallow:%20/?q=<script>alert(1)</script>",
    "https://singlepagestartup.com",
  ],
])(
  "includes the inherited signals and uses the configured origin for %s",
  async (siteUrl, origin) => {
    mockSiteUrl = siteUrl;
    const response = await GET();
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/plain; charset=utf-8",
    );
    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=0, s-maxage=60",
    );
    expect(body).toBe(
      `User-agent: *\nAllow: /\nContent-Signal: search=yes, ai-input=yes, ai-train=yes\n\nSitemap: ${origin}/sitemap.xml\n`,
    );
  },
);

it.each([
  [
    { aiTrain: false },
    "Content-Signal: search=yes, ai-input=yes, ai-train=no\n",
  ],
  [{ aiInput: null }, "Content-Signal: search=yes, ai-train=yes\n"],
  [{ search: null, aiInput: null, aiTrain: null }, ""],
])("applies the Startup override %j", async (override, expected) => {
  mockSiteUrl = "https://example.test/";
  const startupModule =
    "../../../../libs/shared/configuration/src/lib/robots/startup";
  jest.doMock(startupModule, () => ({ contentSignals: override }));

  try {
    let response: Response | undefined;
    await jest.isolateModulesAsync(async () => {
      const { GET: getWithOverride } = await import("./route");
      response = await getWithOverride();
    });

    expect(await response?.text()).toBe(
      `User-agent: *\nAllow: /\n${expected}\nSitemap: https://example.test/sitemap.xml\n`,
    );
  } finally {
    jest.dontMock(startupModule);
  }
});

it("identifies the release for warmup independently of IndexNow", async () => {
  const previous = process.env.NEXT_DEPLOYMENT_ID;
  mockSiteUrl = "https://example.test";
  try {
    process.env.NEXT_DEPLOYMENT_ID = "next-host";
    expect((await GET()).headers.get("X-SPS-Deployment")).toBe("next-host");
    delete process.env.NEXT_DEPLOYMENT_ID;
    expect((await GET()).headers.has("X-SPS-Deployment")).toBe(false);
  } finally {
    if (previous === undefined) delete process.env.NEXT_DEPLOYMENT_ID;
    else process.env.NEXT_DEPLOYMENT_ID = previous;
  }
});
