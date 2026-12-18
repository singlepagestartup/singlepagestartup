/**
 * BDD Suite: Host email rendering
 * Given a notification payload and the Host email registry
 * When the protected rendering route receives the payload
 * Then it returns the selected email with escaped content and styles.
 */
import { NextRequest } from "next/server";
import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import { POST } from "./route";
import { createRequestSubmissionFixture } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/crm/form/request.fixture";
import { PassThrough } from "node:stream";
import { renderToPipeableStream } from "react-dom/server";
import type { ReactNode } from "react";

// React Email's wrapper dynamically imports react-dom/server, which requires
// Jest VM modules. Use the same React server renderer through a static import
// here; the full React Email wrapper is also exercised by the live HTTP check.
// The actual registry, email components and Tailwind conversion stay real.
jest.mock("react-email", () => ({
  ...jest.requireActual("react-email"),
  render: (element: ReactNode) =>
    new Promise<string>((resolve, reject) => {
      const output = new PassThrough();
      let html = "";
      output.on("data", (chunk) => {
        html += chunk.toString();
      });
      output.on("end", () => resolve(html));
      output.on("error", reject);
      const stream = renderToPipeableStream(element, {
        onAllReady() {
          stream.pipe(output);
        },
        onError: reject,
      });
    }),
}));

function createRequest(
  body: Record<string, unknown>,
  secret = RBAC_SECRET_KEY,
) {
  return new NextRequest(
    "http://localhost:3000/api/email-generator/index.html",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-RBAC-SECRET-KEY": secret ?? "",
      },
      body: JSON.stringify({
        template: { title: "Security summary", content: null },
        ...body,
      }),
    },
  );
}

const orderNotification = {
  ecommerce: {
    order: {
      id: "98bc820d-8be8-4151-92d2-b3725220a0ca",
      status: "approving",
      checkoutAttributesByCurrency: { amount: 124.55, exactAmount: "124.55" },
      ordersToBillingModuleCurrencies: [
        { billingModuleCurrency: { symbol: "₽" } },
      ],
      ordersToProducts: [
        {
          id: "26f59ca7-b94d-4c3a-bebe-6c47b0f3467d",
          quantity: 12455,
          product: {
            title: { ru: "Пополнение счёта в рублях", en: "Ruble deposit" },
          },
        },
      ],
    },
  },
};

// Verify the actual email component tree, escaping and compiled styles.
describe("Host email rendering", () => {
  beforeEach(() => jest.spyOn(console, "error").mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it("renders both CRM steps and the submitting Subject with the admin email template", async () => {
    const { service, props, deps, notificationTemplate } =
      createRequestSubmissionFixture();
    notificationTemplate.variant =
      "generate-email-crm-form-request-created-admin";
    await service.execute(props);
    const [{ data }] = deps.notify.mock.calls[0];
    const response = await POST(
      createRequest({
        variant: notificationTemplate.variant,
        template: { title: notificationTemplate.title, content: null },
        data: data.notification.notification.data,
      }),
    );
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("User text");
    expect(html).toContain("Live chosen option");
    expect(html).toContain("Second step notes");
    expect(html).toContain(props.subjectId);
  });

  it("shows a ruble deposit for an administrator with an orders link and escaped comment", async () => {
    const response = await POST(
      createRequest({
        variant: "generate-email-ecommerce-order-status-changed-admin",
        language: "ru-RU",
        template: { title: "Статус заказа изменился", content: null },
        data: {
          ...orderNotification,
          comment: "Пополнение <карты> & комментарий\nВторая строка",
          internal: "reference-only-field",
        },
      }),
    );
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toMatch(/<h1[^>]*>Статус заказа изменился<\/h1>/);
    expect(html).toContain("Ожидает подтверждения");
    expect(html).toContain("124,55\u00a0₽");
    expect(html).toContain("Пополнение счёта в рублях");
    expect(html).toContain("Пополнение &lt;карты&gt; &amp; комментарий");
    expect(html).toContain("Вторая строка");
    expect(html).toContain(orderNotification.ecommerce.order.id);
    expect(html).toMatch(/href="[^"]+\/ru\/admin\/ecommerce\/order"/);
    expect(html).not.toContain("12455");
    expect(html).not.toContain("reference-only-field");
  });

  it("keeps the existing buyer email rendering for the same order payload", async () => {
    const response = await POST(
      createRequest({
        variant: "generate-email-ecommerce-order-status-changed-default",
        data: orderNotification,
      }),
    );
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("124.55");
    expect(html).toContain("Пополнение счёта в рублях");
  });

  it("renders editable copy in the Host layout and escapes it exactly once", async () => {
    const response = await POST(
      createRequest({
        variant: "content-email",
        language: "ru",
        template: {
          title: "<Security> & project",
          content:
            "<script>alert(1)</script> & test\nNext line\n\nSecond paragraph",
        },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    const html = await response.text();
    expect(html).toContain('lang="ru"');
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("&lt;Security&gt; &amp; project");
    expect(html).not.toContain("&amp;lt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("Second paragraph");
    expect(html).toMatch(/max-width:\s*600px/);
    expect(html).toMatch(/font-size:\s*15px/);
  });

  it("renders a standalone web URL as an actionable link in a configured email", async () => {
    const url = "https://example.test/ru/social/chats/test/threads/target";
    const response = await POST(
      createRequest({
        variant: "content-email",
        data: { url },
        template: {
          title: "Chat",
          content: `New message\n\n${url}\n\njavascript:alert(1)`,
        },
      }),
    );
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain(`href="${url}"`);
    expect(html).not.toContain('href="javascript:');
  });

  it("keeps existing component payloads working without saved content", async () => {
    const response = await POST(
      createRequest({
        variant: "generate-email-agent-result-admin",
        data: { title: "Existing agent result" },
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("Existing agent result");
  });

  it("puts the one-time code in the fragment of the reset form link", async () => {
    const response = await POST(
      createRequest({
        variant: "reset-password",
        data: { code: "example-code" },
      }),
    );
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain(
      "/rbac/subject/authentication/email-and-password/reset-password#code=example-code",
    );
    expect(html).not.toContain("?code=");
  });

  it.each([
    ["ru", "registration", "Введите код на странице регистрации"],
    ["ru", "add-password", "чтобы добавить вход с паролем"],
    ["ru", "email-change", "чтобы подтвердить адрес почты"],
    ["ru-RU", "email-change", "чтобы подтвердить адрес почты"],
    ["en", "registration", "Enter this code on the registration page"],
    ["en", "add-password", "to add password sign-in"],
    ["en", "email-change", "to verify your email address"],
  ])(
    "renders a %s verification email for %s",
    async (language, purpose, intro) => {
      const title = "Localized email subject";
      const russian = language.startsWith("ru");
      const response = await POST(
        createRequest({
          variant: "email-verification-code",
          language,
          template: { title, content: null },
          data: { code: "042591", purpose, expiresInMinutes: 10 },
        }),
      );
      expect(response.status).toBe(200);
      const html = await response.text();
      expect(html).toContain(`lang="${language}"`);
      expect(html).toContain(intro);
      expect(html.match(/\b042591\b/g)).toHaveLength(1);
      expect(html.match(/Localized email subject/g)).toHaveLength(1);
      expect(html).toContain(
        russian ? "Код действует 10 мин." : "This code expires in 10 minutes.",
      );
      expect(html).toContain(
        russian
          ? "Если вы не запрашивали код"
          : "If you didn’t request this code",
      );
    },
  );

  it("shows the SinglePageStartup name, editable heading and code without loading external images", async () => {
    const response = await POST(
      createRequest({
        variant: "singlepagestartup-email-verification-code",
        language: "ru",
        template: {
          title: "Подтвердите почту",
          content: "Введите код регистрации.",
        },
        data: { code: "012390", purpose: "registration", expiresInMinutes: 10 },
      }),
    );
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("SinglePageStartup");
    expect(html).not.toContain("<img");
    expect(html).toMatch(/<h1[^>]*>Подтвердите почту<\/h1>/);
    expect(html).toContain("Введите код регистрации.");
    expect(html.match(/\b012390\b/g)).toHaveLength(1);
    expect(html).toContain("Код действует 10 мин.");
  });

  it.each([
    "email-verification-code",
    "singlepagestartup-email-verification-code",
  ])(
    "uses escaped copy instead of a duplicate code block in %s",
    async (variant) => {
      const response = await POST(
        createRequest({
          variant,
          template: {
            title: null,
            content:
              "<script>alert(1)</script> & code 042591\n\nUse it to continue.",
          },
          data: {
            code: "042591",
            purpose: "registration",
            expiresInMinutes: 1,
          },
        }),
      );
      expect(response.status).toBe(200);
      const html = await response.text();
      expect(html).toContain(
        "&lt;script&gt;alert(1)&lt;/script&gt; &amp; code 042591",
      );
      expect(html).toContain("Use it to continue.");
      expect(html).toContain("This code expires in 1 minute.");
      expect(html.match(/\b042591\b/g)).toHaveLength(1);
      expect(html).not.toContain("Enter this code on the registration page");
      expect(html).not.toContain("One-time code");
      expect(html).not.toContain("<script>");
    },
  );

  it("keeps the code block when the editable copy contains a longer reference number", async () => {
    const response = await POST(
      createRequest({
        variant: "email-verification-code",
        template: { title: null, content: "Account reference 1042591." },
        data: { code: "042591", purpose: "add-password", expiresInMinutes: 10 },
      }),
    );
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("Account reference 1042591.");
    expect(html).toContain("One-time code");
    expect(html.match(/\b042591\b/g)).toHaveLength(1);
  });

  it.each([
    { code: "private code" },
    { code: "042591\n" },
    { code: 425911 },
    { purpose: "reset-password" },
    { expiresInMinutes: 0 },
    { expiresInMinutes: 1.5 },
    { unrelated: "private data" },
  ])(
    "refuses an invalid verification payload without disclosing it in the error or logs",
    async (patch) => {
      const response = await POST(
        createRequest({
          variant: "email-verification-code",
          data: {
            code: "042591",
            purpose: "registration",
            expiresInMinutes: 10,
            ...patch,
          },
        }),
      );
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        error: "Not Found error. Template unavailable",
      });
      expect(console.error).toHaveBeenCalledWith(
        "Email generator render failed",
      );
      expect(console.error).toHaveBeenCalledTimes(1);
    },
  );

  it("fails empty default content before delivery", async () => {
    const response = await POST(createRequest({ variant: "content-email" }));
    expect(response.status).toBe(404);
  });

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
    const request = createRequest({ variant: "content-email" }, "wrong-secret");
    const json = jest.spyOn(request, "json");
    const response = await POST(request);
    expect(response.status).toBe(403);
    expect(json).not.toHaveBeenCalled();
  });

  it("rejects malformed input without returning internal details", async () => {
    const response = await POST(
      createRequest({ variant: "content-email", template: { content: 42 } }),
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "Not Found error. Template unavailable",
    });
  });
});
