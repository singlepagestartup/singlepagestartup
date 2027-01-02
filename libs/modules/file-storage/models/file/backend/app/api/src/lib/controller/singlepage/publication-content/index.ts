import { withRecordReadScope } from "@sps/shared-backend-api";
import { route } from "@sps/file-storage/models/file/sdk/model";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import type { Service } from "../../../service";
export class Handler {
  constructor(readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    c.header("Cache-Control", "private, no-store");
    c.header("Vary", "Authorization, Cookie");
    try {
      const id = c.req.param("uuid");
      if (!id) {
        throw new Error("Validation error. File id required");
      }
      return await withRecordReadScope(
        route,
        c,
        () => this.service.publicationContent.execute(id, c.req.raw),
        true,
        this.service.repository.appAssembly,
      );
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
