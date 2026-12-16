/**
 * BDD Suite: Template render generator failures
 *
 * Given a template render delegates to the host generator
 * When the host generator returns a failed render response
 * Then the service returns null instead of propagating generator output as content
 */
import { internationalization } from "@sps/shared-configuration";
import { Service } from ".";
import { IModel } from "@sps/notification/models/template/sdk/model";

function createTemplate(overrides: Partial<IModel> = {}): IModel {
  const now = new Date();

  return {
    id: "template-id",
    createdAt: now,
    updatedAt: now,
    variant: "generate-telegram-social-module-message-created",
    title: "Template title",
    adminTitle: "Template admin title",
    slug: "template-slug",
    ...overrides,
  } as IModel;
}

function createService(overrides: Record<string, jest.Mock> = {}) {
  return Object.assign(Object.create(Service.prototype), {
    findById: jest.fn().mockResolvedValue(createTemplate()),
    ...overrides,
  }) as Service & Record<string, jest.Mock>;
}

describe("template render service", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  /**
   * BDD Scenario: Generator error JSON is treated as not rendered
   *
   * Given the host generator returns non-OK JSON with an error field
   * When the template render service receives that response
   * Then it returns null
   */
  it("returns null when the host generator returns non-OK error JSON", async () => {
    jest.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: "Not Found" }), {
        status: 404,
        headers: {
          "Content-Type": "application/json",
        },
      }) as any,
    );
    const service = createService();

    await expect(
      service.render({ id: "template-id", type: "telegram", payload: {} }),
    ).resolves.toBeNull();
  });

  /**
   * BDD Scenario: A JSON content type does not change how the body is read
   *
   * Given the host generator answers with a JSON content type
   * When the template render service fetches the rendered template
   * Then it returns the body unchanged, because it reads the body as text
   */
  it("returns the body unchanged when the host generator declares JSON", async () => {
    const renderedTemplate = JSON.stringify({
      method: "sendMessage",
      props: ["Message text", { parse_mode: "MarkdownV2" }],
    });
    jest.spyOn(global, "fetch").mockResolvedValue(
      new Response(renderedTemplate, {
        status: 200,
        headers: {
          "Content-Type": "application/json",
        },
      }) as any,
    );
    const service = createService();

    await expect(
      service.render({ id: "template-id", type: "telegram", payload: {} }),
    ).resolves.toBe(renderedTemplate);
  });

  /**
   * BDD Scenario: Empty generator body is treated as not rendered
   *
   * Given the host generator returns a successful response with an empty body
   * When the template render service receives that response
   * Then it returns null
   */
  it("returns null when the host generator returns an empty body", async () => {
    jest.spyOn(global, "fetch").mockResolvedValue(
      new Response("", {
        status: 200,
      }) as any,
    );
    const service = createService();

    await expect(
      service.render({ id: "template-id", type: "telegram", payload: {} }),
    ).resolves.toBeNull();
  });
  it.each(["content-email", "project-security-email"])(
    "passes saved copy and original data to Host for %s",
    async (variant) => {
      const fetch = jest
        .spyOn(global, "fetch")
        .mockResolvedValue(new Response("<html>Host layout</html>"));
      const service = createService({
        findById: jest.fn().mockResolvedValue(
          createTemplate({
            variant,
            content: "{{project}}: {{counts.failed}}",
          }),
        ),
      });
      const payload = { project: "<project>", counts: { failed: 7 } };
      const content = await service.render({
        id: "template-id",
        type: "email",
        payload,
      });
      expect(content).toBe("<html>Host layout</html>");
      const [url, request] = fetch.mock.calls[0];
      expect(String(url)).toMatch(/\/api\/email-generator\/index.html$/);
      expect(request).toMatchObject({ method: "POST", redirect: "error" });
      expect(JSON.parse(request?.body as string)).toEqual({
        variant,
        data: payload,
        template: { title: "Template title", content: "<project>: 7" },
      });
    },
  );

  it("leaves content optional for existing component templates", async () => {
    const fetch = jest
      .spyOn(global, "fetch")
      .mockResolvedValue(new Response("{}"));
    await createService().render({
      id: "template-id",
      type: "telegram",
      payload: { id: 1 },
    });
    const request = fetch.mock.calls[0][1];
    expect(JSON.parse(request?.body as string)).toMatchObject({
      data: { id: 1 },
      template: { title: "Template title", content: null },
    });
  });

  it("rejects a mismatched delivery channel for a saved template", async () => {
    const service = createService({
      findById: jest
        .fn()
        .mockResolvedValue(
          createTemplate({ variant: "content-email", content: "Text" }),
        ),
    });
    await expect(
      service.render({ id: "template-id", type: "telegram" }),
    ).rejects.toThrow("does not match delivery channel");
  });
});

describe("verification email templates", () => {
  const data = {
    code: "012345",
    purpose: "registration",
    expiresInMinutes: 10,
  } as const;

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ["registration", "en", "Confirm your email to create your account"],
    ["add-password", "ru", "Подтвердите почту, чтобы добавить вход по паролю"],
    ["email-change", "en", "Confirm your email change"],
  ] as const)(
    "renders %s with the built-in %s subject without seeding a project",
    async (purpose, language, subject) => {
      const fetch = jest
        .spyOn(global, "fetch")
        .mockResolvedValue(new Response("<p>012345</p>"));
      const service = createService({ find: jest.fn().mockResolvedValue([]) });
      const result = await service.renderVerificationCode({
        language,
        data: { ...data, purpose },
      });
      expect(result).toEqual({ subject, html: "<p>012345</p>" });
      const [url, request] = fetch.mock.calls[0];
      expect(String(url)).toMatch(/\/api\/email-generator\/index.html$/);
      expect(request?.method).toBe("POST");
      expect(JSON.parse(request?.body as string)).toEqual({
        language,
        variant: "email-verification-code",
        template: { title: subject, content: null },
        data: { ...data, purpose },
      });
    },
  );

  it("prefers an exact purpose and language over the shared template and interpolates its copy", async () => {
    const fetch = jest
      .spyOn(global, "fetch")
      .mockResolvedValue(new Response("<p>Код 012345</p>"));
    const service = createService({
      find: jest.fn().mockResolvedValue([
        createTemplate({
          slug: "email-verification-code",
          variant: "email-verification-code",
        }),
        createTemplate({
          slug: "email-verification-code-registration-ru",
          variant: "project-email",
          title: "Ваша регистрация",
          content: "Код {{code}} на {{expiresInMinutes}} мин.",
        }),
      ]),
    });
    const result = await service.renderVerificationCode({
      language: "ru-RU",
      data,
    });
    expect(result.subject).toBe("Ваша регистрация");
    expect(JSON.parse(fetch.mock.calls[0][1]?.body as string)).toMatchObject({
      language: "ru",
      variant: "project-email",
      template: { title: result.subject, content: "Код 012345 на 10 мин." },
    });
  });

  it("uses the project language when omitted and rejects markup without the code", async () => {
    const fetch = jest
      .spyOn(global, "fetch")
      .mockResolvedValue(new Response("<p>Missing</p>"));
    const service = createService({ find: jest.fn().mockResolvedValue([]) });
    await expect(service.renderVerificationCode({ data })).rejects.toThrow(
      "Could not render",
    );
    expect(JSON.parse(fetch.mock.calls[0][1]?.body as string).language).toBe(
      internationalization.defaultLanguage.code,
    );
  });
});
