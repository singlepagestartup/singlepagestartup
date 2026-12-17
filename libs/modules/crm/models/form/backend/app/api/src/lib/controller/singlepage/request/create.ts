import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { Service } from "../../../service";
import {
  getHttpErrorType,
  rbacSecretMatches,
  readRbacSecret,
} from "@sps/backend-utils";

export class Handler {
  constructor(private readonly service: Service) {}

  async execute(c: Context): Promise<Response> {
    try {
      const formId = c.req.param("id");
      const body = await c.req.parseBody();
      if (
        !formId ||
        typeof body.data !== "string" ||
        (body.submissionId !== undefined &&
          typeof body.submissionId !== "string")
      ) {
        throw new Error("Validation error. Invalid CRM submission");
      }
      let data;
      try {
        data = JSON.parse(body.data);
      } catch {
        throw new Error("Validation error. Invalid form data");
      }
      const subjectId = c.get("signedInSubjectId");
      const sender = rbacSecretMatches(readRbacSecret(c))
        ? "service"
        : typeof subjectId === "string" && subjectId
          ? "subject:" + subjectId
          : undefined;
      const result = await this.service.submitDirect({
        formId,
        data,
        submissionId: body.submissionId,
        sender,
      });
      return c.json({ data: result }, 201);
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
