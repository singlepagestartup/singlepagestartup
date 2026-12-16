import { createModules } from "@sps/notification/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { internationalization } from "@sps/shared-configuration";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/notification/models/template/backend/repository/database";
import {
  NEXT_PUBLIC_HOST_SERVICE_URL,
  RBAC_SECRET_KEY,
} from "@sps/shared-utils";
import {
  getNotificationTemplateChannel,
  interpolateNotificationTemplate,
} from "@sps/backend-utils";
import {
  type IRenderRequest,
  type IVerificationCode,
  type IModel,
  renderRequestSchema,
} from "@sps/notification/models/template/sdk/model";

const verificationSubjects = {
  ru: {
    registration: "Подтвердите почту для регистрации",
    "add-password": "Подтвердите почту, чтобы добавить вход по паролю",
    "email-change": "Подтвердите смену электронной почты",
  },
  en: {
    registration: "Confirm your email to create your account",
    "add-password": "Confirm your email to add a password",
    "email-change": "Confirm your email change",
  },
};

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  protected hasRenderErrorPayload(data: string): boolean {
    try {
      const parsedData = JSON.parse(data);

      return (
        !!parsedData && typeof parsedData === "object" && "error" in parsedData
      );
    } catch {
      return false;
    }
  }

  protected async fetchRenderedTemplate(params: {
    url: string;
    body: IRenderRequest;
  }): Promise<string | null> {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. Secret key not found");
    }

    const response = await fetch(params.url, {
      method: "POST",
      body: JSON.stringify(params.body),
      signal: AbortSignal.timeout(10000),
      redirect: "error",
      headers: {
        "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
        "Content-Type": "application/json",
      },
    });
    const data = await response.text();

    if (!response.ok || !data.trim() || this.hasRenderErrorPayload(data)) {
      return null;
    }

    return data;
  }

  async renderVerificationCode(params: {
    language?: string;
    data: IVerificationCode;
  }) {
    const requested = params.language?.trim().toLowerCase();
    const { languages, defaultLanguage } = internationalization;
    const language = (
      languages.find(({ code }) => code.toLowerCase() === requested) ??
      languages.find(
        ({ code }) => code.toLowerCase() === requested?.split("-")[0],
      ) ??
      defaultLanguage
    ).code;
    const { purpose } = params.data;
    const variant = "email-verification-code";
    const slugs = [
      `${variant}-${purpose}-${language}`,
      `${variant}-${purpose}`,
      `${variant}-${language}`,
      variant,
    ];
    const templates = await this.find({
      params: {
        filters: { and: [{ column: "slug", method: "inArray", value: slugs }] },
        limit: slugs.length,
      },
    });
    const bySlug = new Map(templates.map((item) => [item.slug, item]));
    const saved = slugs
      .map((slug) => bySlug.get(slug))
      .find((item) => item !== undefined);
    const locale = language.split("-")[0] === "ru" ? "ru" : "en";
    const subject =
      saved?.title?.trim() || verificationSubjects[locale][purpose];
    const html = await this.renderTemplate({
      type: "email",
      template: {
        variant: saved?.variant ?? variant,
        title: subject,
        content: saved?.content ?? null,
      },
      language,
      payload: params.data,
    });
    if (!html || !html.includes(params.data.code)) {
      throw new Error(
        "Internal error. Could not render the verification code.",
      );
    }
    return { subject, html };
  }

  async render(params: {
    id: string;
    type: "email" | "telegram";
    payload?: any;
  }): Promise<string | null> {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. Secret key not found");
    }

    const template = await this.findById({
      id: params.id,
    });

    if (!template) {
      throw new Error("Not Found error. Template not found");
    }

    return this.renderTemplate({
      template,
      type: params.type,
      payload: params.payload,
    });
  }

  protected async renderTemplate(params: {
    template: Pick<IModel, "variant" | "title" | "content">;
    type: "email" | "telegram";
    payload?: unknown;
    language?: string;
  }) {
    const { template } = params;
    const channel = getNotificationTemplateChannel(template.variant);
    if (channel !== params.type) {
      throw new Error(
        "Validation error. Template does not match delivery channel",
      );
    }

    let content: string | null = null;
    if (template.content?.trim()) {
      content = interpolateNotificationTemplate({
        content: template.content,
        payload: params.payload,
      });
    }

    const body = renderRequestSchema.parse({
      variant: template.variant,
      data: params.payload,
      language: params.language,
      template: { title: template.title ?? null, content },
    });
    let path = "/api/email-generator/index.html";
    if (channel === "telegram") {
      path = "/api/telegram-generator";
    }
    const rendered = await this.fetchRenderedTemplate({
      url: NEXT_PUBLIC_HOST_SERVICE_URL + path,
      body,
    });
    return rendered;
  }
}
