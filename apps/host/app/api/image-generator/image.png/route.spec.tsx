import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

/**
 * Exercise the route's image-source boundary in Bun, which supports the font
 * import.meta URLs used by Next. Only outbound HTTP is substituted, so the
 * response contains the actual rendered PNG or the public error body.
 */
it("renders saved raster templates without trusting caller image URLs or adding credentials", () => {
  const script = String.raw`
import assert from "node:assert/strict";
import { deflate } from "pako";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { API_SERVICE_URL } from "@sps/shared-utils";

const id = "00000000-0000-4000-8000-000000000001";
const variant = "generate-template-ecommerce-order-receipt-default";
const metadataUrl = API_SERVICE_URL + "/api/file-storage/files/" + id;
const contentUrl = metadataUrl + "/content";
const png = await sharp({ create: { width: 512, height: 512, channels: 3, background: "#ff00ff" } }).png().toBuffer();
let template;
let blob;
let denied;
let contentDenied;
let requests;

const fetchLocal = globalThis.fetch;
globalThis.fetch = async (input, options) => {
  const request = new Request(input, options);
  if (request.url.startsWith("data:")) return fetchLocal(request);
  const url = request.url.replace(/\?$/, "");
  requests.push({ url, headers: request.headers });
  if (url === metadataUrl) {
    if (denied) {
      return Response.json({ error: "Permission error. Template access denied" }, { status: 403 });
    }
    return Response.json({ data: template ?? null });
  }
  if (url === contentUrl) {
    return new Response(blob, { status: contentDenied ? 403 : 200 });
  }
  throw new Error("Unexpected raw network request");
};
const { GET } = await import("./apps/host/app/api/image-generator/image.png/route.tsx");
process.chdir("apps/host");

function reset() {
  template = { id, variant, size: png.length };
  blob = new Blob([png], { type: "text/html" });
  denied = false;
  contentDenied = false;
  requests = [];
}

function request(file = { id, file: "http://169.254.169.254/latest/meta-data/" }, requestedVariant = variant) {
  const order = {
    id: "order-1",
    ordersToProducts: [],
    ordersToBillingModuleCurrencies: [{ billingModuleCurrency: { symbol: "USD" } }],
    checkoutAttributesByCurrency: { amount: 100 },
  };
  const data = Buffer.from(deflate(JSON.stringify({ fileStorage: file === null ? {} : { file }, ecommerce: { order } }))).toString("base64");
  const query = new URLSearchParams({ variant: requestedVariant, data, backgroundImage: "http://127.0.0.1/secret" });
  return new NextRequest("http://localhost/api/image-generator/image.png?" + query);
}

function assertGuestRequests(...urls) {
  assert.deepEqual(requests.map(({ url }) => url).sort(), urls.sort());
  for (const { headers } of requests) {
    for (const name of ["Authorization", "Cookie", "X-RBAC-SECRET-KEY"]) {
      assert.equal(headers.has(name), false);
    }
  }
}

async function renderedPixels(request) {
  const response = await GET(request);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "image/png");
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  return sharp(bytes).ensureAlpha().raw().toBuffer();
}

function hasPixel(pixels, matches) {
  for (let i = 0; i < pixels.length; i += 4) {
    if (matches(pixels[i], pixels[i + 1], pixels[i + 2])) return true;
  }
  return false;
}

const isTemplatePixel = (r, g, b) => r >= 240 && b >= 240 && r - g >= 15;

async function assertUnavailable(request) {
  const response = await GET(request);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Not Found error. Template unavailable" });
}

for (const requestedVariant of [variant, "generate-template-ecommerce-product-attachment-default"]) {
  reset();
  template.variant = requestedVariant;
  assert(hasPixel(await renderedPixels(request(undefined, requestedVariant)), isTemplatePixel));
  assertGuestRequests(metadataUrl, contentUrl);
}

reset();
assert.equal(hasPixel(await renderedPixels(request(null)), isTemplatePixel), false);
await assertUnavailable(request(null, "generate-template-ecommerce-product-attachment-default"));
assertGuestRequests();

for (const invalid of ["../secret", "http://127.0.0.1/secret", "00000000-0000-4000-8000-000000000001/../../secret"]) {
  reset();
  await assertUnavailable(request({ id: invalid }));
  assertGuestRequests();
}

for (const kind of ["missing", "wrong-variant", "large-metadata", "denied"]) {
  reset();
  if (kind === "missing") { template = undefined; }
  if (kind === "wrong-variant") { template.variant = "default"; }
  if (kind === "large-metadata") { template.size = 5 * 1024 * 1024 + 1; }
  if (kind === "denied") { denied = true; }
  await assertUnavailable(request());
  assertGuestRequests(metadataUrl);
}

reset();
contentDenied = true;
await assertUnavailable(request());
assertGuestRequests(metadataUrl, contentUrl);

for (const bytes of [Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"), Buffer.from("<html>secret</html>"), Buffer.alloc(5 * 1024 * 1024 + 1)]) {
  reset();
  blob = new Blob([bytes], { type: "image/png" });
  await assertUnavailable(request());
  assertGuestRequests(metadataUrl, contentUrl);
}

reset();
const ogPixels = await renderedPixels(request(undefined, "generate-template-opengraph-image-default"));
assert.equal(hasPixel(ogPixels, isTemplatePixel), false);
assertGuestRequests();
`;
  const result = spawnSync(
    "bun",
    ["--tsconfig-override", "tsconfig.base.json", "--eval", script],
    {
      cwd: resolve(__dirname, "../../../../../.."),
      encoding: "utf8",
      timeout: 30000,
    },
  );

  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || String(result.error));
  }
}, 35000);
