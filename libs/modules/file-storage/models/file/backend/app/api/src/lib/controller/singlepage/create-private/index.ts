import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType, parseSingleFileUpload } from "@sps/backend-utils";
import type { Service } from "../../../service";

export class Handler {
  constructor(private readonly service: Service) {}

  async execute(c: Context) {
    try {
      const body = await c.req.parseBody({ all: true });
      const { upload } = parseSingleFileUpload(body);
      if (!upload) {
        throw new Error("Validation error. File is required");
      }
      const data = await this.service.createPrivateFile(upload.file);
      return c.json({ data }, 201);
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, {
        message:
          status >= 500 ? "Internal error. File could not be stored" : message,
        cause: details,
      });
    }
  }
}
