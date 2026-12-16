/**
 * BDD Suite: Host private media requests.
 * Given: a private file target and the visitor's session.
 * When: the browser requests metadata or a byte range.
 * Then: Host forwards only the required credentials and preserves range and denial responses.
 */
import { NextRequest } from "next/server";
import { GET, HEAD } from "./route";

const mockMediaResponse = jest.fn();
jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  privateMediaTarget: jest.requireActual(
    "@sps/rbac/models/subject/sdk/server/src/lib/singlepage/private-media",
  ).privateMediaTarget,
  api: {
    privateMediaResponse: (...args: unknown[]) => mockMediaResponse(...args),
  },
}));

jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  customerWorkAttachmentPath: jest.fn(),
  protectedFileContentPath: jest.fn(),
  serverHost: "https://api.example.test",
}));

const fileId = "a0c743fc-39a4-4d85-9b18-d9880e4e6d50";
const context = (media = ["files", fileId]) => ({
  params: Promise.resolve({ media }),
});

function request(options?: ConstructorParameters<typeof NextRequest>[1]) {
  const headers = new Headers(options?.headers);
  if (!headers.has("Cookie"))
    headers.set("Cookie", "rbac.subject.jwt=fixture.jwt");
  return new NextRequest(
    `https://host.example.test/api/private-media/files/${fileId}`,
    {
      ...options,
      headers,
    },
  );
}

afterEach(() => mockMediaResponse.mockReset());

it("relays a partial response without buffering it or forwarding other credentials", async () => {
  const req = request({
    headers: {
      Range: "bytes=4-6",
      "Sec-Fetch-Dest": "video",
      "If-Range": '"sample"',
      Authorization: "Bearer user-header",
      "X-RBAC-SECRET-KEY": "user-header",
    },
  });
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("abc"));
      controller.close();
    },
  });
  mockMediaResponse.mockResolvedValue(
    new Response(stream, {
      status: 206,
      headers: {
        "Accept-Ranges": "bytes",
        "Content-Type": "video/mp4",
        "Content-Range": "bytes 4-6/7",
        "Content-Length": "3",
        "Set-Cookie": "upstream-cookie=yes",
        "Cache-Control": "public",
      },
    }),
  );
  const res = await GET(req, context());
  expect(mockMediaResponse).toHaveBeenCalledWith({
    target: ["files", fileId],
    accessToken: "fixture.jwt",
    method: "GET",
    destination: "video",
    range: "bytes=4-6",
    ifRange: '"sample"',
    signal: req.signal,
  });
  expect(res.body).toBe(stream);
  expect(await res.text()).toBe("abc");
  expect(res.status).toBe(206);
  expect(res.headers.get("Content-Range")).toBe("bytes 4-6/7");
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  expect(res.headers.has("Set-Cookie")).toBe(false);
});

it("keeps HEAD metadata while omitting its body", async () => {
  mockMediaResponse.mockResolvedValue(
    new Response(null, {
      headers: {
        "Content-Type": "audio/wav",
        "Content-Length": "53",
        "Content-Disposition": "inline; filename*=UTF-8''sample.wav",
      },
    }),
  );
  const res = await HEAD(request({ method: "HEAD" }), context());
  expect(mockMediaResponse).toHaveBeenCalledWith(
    expect.objectContaining({ method: "HEAD" }),
  );
  expect(res.headers.get("Content-Length")).toBe("53");
  expect(res.headers.get("Content-Disposition")).toBe(
    "inline; filename*=UTF-8''sample.wav",
  );
  expect(res.body).toBeNull();
});

it("keeps 416 range information and discards upstream error details", async () => {
  mockMediaResponse.mockResolvedValue(
    new Response("private error details", {
      status: 416,
      headers: { "Content-Range": "bytes */7" },
    }),
  );
  const res = await GET(request(), context());
  expect(res.status).toBe(416);
  expect(res.headers.get("Content-Range")).toBe("bytes */7");
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  expect(res.body).toBeNull();
});

it("rejects invalid targets and unsigned requests without calling RBAC", async () => {
  expect((await GET(request(), context(["files", "../api"]))).status).toBe(404);
  const res = await GET(request({ headers: { Cookie: "" } }), context());
  expect(res.status).toBe(401);
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  expect(mockMediaResponse).not.toHaveBeenCalled();
});

it("keeps protected work attachment context and upstream denial status", async () => {
  const work = ["work", fileId, fileId, fileId, fileId];
  mockMediaResponse.mockResolvedValue(
    new Response("details from RBAC", { status: 403 }),
  );
  const res = await GET(request(), context(work));
  expect(mockMediaResponse).toHaveBeenCalledWith(
    expect.objectContaining({ target: work }),
  );
  expect(res.status).toBe(403);
  expect(res.body).toBeNull();
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
});
