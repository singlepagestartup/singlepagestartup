import {
  approveGuestMetadata,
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
          () => this.service.findReadableMetadata(id),
          true,
          this.service.repository.appAssembly,
        );
        if (!file) {
          throw new Error("Not Found error. File not found");
        }
        // Private storage returns presentation fields only. Never share them.
        if ("file" in file) approveGuestMetadata(c);
        return c.json({ data: file });
      }
      const data = await withRecordReadScope(
        route,
        c,
        () =>
          this.service.publicMetadata({
            params: c.var.parsedQuery,
          }),
        false,
        this.service.repository.appAssembly,
      );
      const result = recordCollectionMetadata(data);
      approveGuestMetadata(c);
      return c.json(result);
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
