import { getHttpErrorType } from "@sps/backend-utils";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { Service as ProtectedFile } from "../../service/startup/protected-file";

export class Handler {
  constructor(private readonly files: ProtectedFile) {}

  async execute(c: Context) {
    try {
      const id = z.uuid().parse(c.req.param("fileId"));
      const subjectId = z.uuid().parse(c.get("signedInSubjectId"));
      return await this.files.content({
        subjectId,
        fileId: id,
        current: c.req.param("id") === "me",
        request: c.req.raw,
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        throw new HTTPException(422, {
          message: "Validation error. Invalid file id",
        });
      }
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
