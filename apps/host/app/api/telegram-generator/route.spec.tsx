/**
 * BDD Suite: Telegram notification rendering.
 *
 * Given: a CRM submission has two steps, or a request supplies a saved template.
 * When: the Host Telegram generator receives the render request.
 * Then: it returns a Telegram message for valid input and rejects invalid requests.
 */
import { NextRequest } from "next/server";
import { createRequestSubmissionFixture } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/crm/form/request.fixture";
import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import { POST } from "./route";

function createRequest(
  body: Record<string, unknown>,
  secret = RBAC_SECRET_KEY,
) {
  return new NextRequest("http://localhost:3000/api/telegram-generator", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-RBAC-SECRET-KEY": secret ?? "",
    },
    body: JSON.stringify({
      template: { title: "Security summary", content: null },
      ...body,
    }),
  });
}

describe("Host Telegram rendering", () => {
  beforeEach(() => jest.spyOn(console, "error").mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it("renders saved content as one escaped message", async () => {
    const response = await POST(
      createRequest({
        variant: "content-telegram",
        template: { title: "Security", content: "<b>Project</b> & 7" },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      method: "sendMessage",
      props: ["&lt;b&gt;Project&lt;/b&gt; &amp; 7", { parse_mode: "HTML" }],
    });
  });

  it("preserves the existing social-message component contract", async () => {
    const response = await POST(
      createRequest({
        variant: "generate-telegram-social-module-message-created",
        data: { socialModule: { message: { description: "Hello" } } },
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      method: "sendMessage",
      props: ["Hello", { parse_mode: "MarkdownV2" }],
    });
  });

  it("renders both steps of a submitted CRM form in one Telegram message", async () => {
    const { deps, service, props, notificationTemplate } =
      createRequestSubmissionFixture();
    const sink: Response[] = [];
    deps.notify.mockImplementation(async ({ data }) => {
      const response = await POST(
        createRequest({
          variant: notificationTemplate.variant,
          template: { title: notificationTemplate.title, content: null },
          language: "en",
          data: data.notification.notification.data,
        }),
      );
      sink.push(response);
      return {
        notificationService: {
          notifications: [{ id: "sink-delivery", status: "sent" }],
        },
      };
    });

    await service.execute(props);

    expect(sink).toHaveLength(1);
    const [response] = sink;
    expect(response.status).toBe(200);
    const rendered = await response.json();
    expect(rendered).toEqual({
      method: "sendMessage",
      props: [expect.any(String), { parse_mode: "MarkdownV2" }],
    });
    const [message] = rendered.props;
    for (const value of [
      "Live support title",
      "First step",
      "Second step",
      "Live text label",
      "Live chosen option",
      "User text",
      "Second step notes",
      "42",
    ]) {
      expect(message).toContain(value);
    }
  });

  it.each(["", "x".repeat(4001), "&".repeat(801)])(
    "rejects empty or oversized rendered content",
    async (content) => {
      const response = await POST(
        createRequest({
          variant: "content-telegram",
          template: { title: "Security", content },
        }),
      );
      expect(response.status).toBe(404);
    },
  );

  it.each(["constructor", "toString", "no-such-variant"])(
    "rejects unknown variant %s",
    async (variant) => {
      const response = await POST(
        createRequest({ variant, data: { marker: "private marker" } }),
      );
      expect(response.status).toBe(404);
      const body = await response.text();
      expect(body).not.toContain("private marker");
    },
  );

  it("rejects unauthenticated rendering before parsing the body", async () => {
    const request = createRequest(
      { variant: "content-telegram" },
      "wrong-secret",
    );
    const json = jest.spyOn(request, "json");
    const response = await POST(request);
    expect(response.status).toBe(403);
    expect(json).not.toHaveBeenCalled();
  });

  it("rejects malformed input without returning internal details", async () => {
    const response = await POST(
      createRequest({ variant: "content-telegram", template: { content: 42 } }),
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "Not Found error. Template unavailable",
    });
  });
});
