import {
  approveGuestMetadata,
  deletedRecordRead,
  type IParseQueryMiddlewareGeneric,
  recordCollectionMetadata,
  recordCollectionQuery,
  withRecordReadScope,
} from "@sps/shared-backend-api";
import { route } from "@sps/file-storage/models/file/sdk/model";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import type { Service } from "../../../service";

export class Handler {
  constructor(private readonly service: Service) {}

  async execute(c: Context<IParseQueryMiddlewareGeneric>) {
    c.header("Cache-Control", "private, no-store");
    c.header("Vary", "Authorization, Cookie");
    try {
      const id = c.req.param("uuid");
      if (id) {
        const deleted = deletedRecordRead(c, route);
        const file = await withRecordReadScope(
          route,
          c,
          () => this.service.findReadableMetadata(id, deleted),
          true,
          this.service.repository.appAssembly,
        );
        if (!file) {
          throw new Error("Not Found error. File not found");
        }
        // Private storage returns presentation fields only. Never share them.
        if (!deleted && "file" in file) approveGuestMetadata(c);
        return c.json({ data: file });
      }
      const { deleted, params } = recordCollectionQuery(c, route);
      const data = await withRecordReadScope(
        route,
        c,
        () => this.service.publicMetadata({ params }),
        deleted,
        this.service.repository.appAssembly,
      );
      const result = recordCollectionMetadata(data);
      if (!deleted) approveGuestMetadata(c);
      return c.json(result);
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
