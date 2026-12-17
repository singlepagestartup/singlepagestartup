import { createHash, randomUUID } from "node:crypto";
import { ADMIN_EMAILS } from "@sps/shared-utils";
import type { Service as Form } from "./index";

export interface IDirectSubmission {
  formId: string;
  submissionId?: string;
  sender?: string;
  data: Record<string, unknown>;
}

export class DirectSubmission {
  constructor(private readonly form: Form) {}

  async execute({
    formId,
    submissionId = randomUUID(),
    sender,
    data,
  }: IDirectSubmission) {
    if (
      typeof submissionId !== "string" ||
      !submissionId.trim() ||
      submissionId.length > 128 ||
      !data ||
      typeof data !== "object" ||
      Array.isArray(data)
    ) {
      throw new Error("Validation error. Invalid CRM submission");
    }
    const form = await this.form.findById({ id: formId });
    if (!form) throw new Error("Not Found error. Form not found");
    const key = createHash("sha256")
      .update(
        JSON.stringify(["crm.direct", form.id, sender ?? null, submissionId]),
      )
      .digest("hex");
    const digest = createHash("sha256")
      .update(
        JSON.stringify(data, (_key, value) => {
          if (!value || typeof value !== "object" || Array.isArray(value))
            return value;
          return Object.fromEntries(
            Object.keys(value)
              .sort()
              .map((key) => [key, value[key]]),
          );
        }),
      )
      .digest("hex");
    const { request, created } = await this.form.submit(
      { key, digest, formId: form.id, payload: data },
      (requestId) => this.enqueue(requestId, data),
    );
    if (!created && !sender) {
      throw new Error("Conflict error. Submission already received");
    }
    const [link] = await this.form.module.formsToRequests.find({
      params: {
        filters: {
          and: [
            { column: "formId", method: "eq", value: form.id },
            { column: "requestId", method: "eq", value: request.id },
          ],
        },
      },
    });
    if (!link) throw new Error("Not Found error. Submission link not found");
    return {
      ...form,
      formsToRequests: [{ ...link, request: { ...request, payload: data } }],
    };
  }

  private async enqueue(requestId: string, data: Record<string, unknown>) {
    const recipients = [
      ...new Set(
        ADMIN_EMAILS.split(",")
          .map((email) => email.trim())
          .filter(Boolean),
      ),
    ].sort();
    if (!recipients.length) return;
    const { topic, template } = this.form.modules.notification;
    const [information] = await topic.find({
      params: {
        filters: {
          and: [{ column: "slug", method: "eq", value: "information" }],
        },
      },
    });
    const [website] = await template.find({
      params: {
        filters: {
          and: [
            { column: "variant", method: "eq", value: "request-from-website" },
          ],
        },
      },
    });
    if (!information || !website) {
      throw new Error(
        "Configuration error. CRM notification topic or template not found",
      );
    }
    for (const reciever of recipients) {
      await topic.createForDelivery({
        topicId: information.id,
        templateId: website.id,
        eventKey: `crm:direct:${requestId}`,
        notification: {
          data: { data },
          reciever,
          attachments: [],
        },
      });
    }
  }
}
