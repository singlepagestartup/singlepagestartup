import {
  recordCollectionMetadata,
  withRecordReadScope,
} from "@sps/shared-backend-api";
import { route } from "@sps/file-storage/models/file/sdk/model";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import type { Service } from "../../../service";

export class Handler {
  constructor(private readonly service: Service) {}

  async execute(c: Context) {
    c.header("Cache-Control", "private, no-store");
    c.header("Vary", "Authorization, Cookie");
    try {
      const id = c.req.param("uuid");
      if (id) {
        const file = await withRecordReadScope(
          route,
          c,
          () => this.service.findReadableFile(id),
          true,
        );
        if (!file || (await this.service.isProtectedPublicReceipt(file))) {
          throw new Error("Not Found error. File not found");
        }
        return c.json({ data: file });
      }
      const data = await withRecordReadScope(route, c, () =>
        this.service.publicMetadata({
          params: c.var.parsedQuery,
        }),
      );
      return c.json(recordCollectionMetadata(data));
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
