import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../service";
import { getHttpErrorType, parseSingleFileUpload } from "@sps/backend-utils";

export class Handler {
  service: Service;

  constructor(service: Service) {
    this.service = service;
  }

  async execute(c: Context, next: any): Promise<Response> {
    try {
      const uuid = c.req.param("uuid");

      if (!uuid) {
        throw new Error("Validation error. Invalid id. Got: " + uuid);
      }

      const body = await c.req.parseBody({ all: true });

      const { upload, metadata } = parseSingleFileUpload(body);
      if (!upload) {
        if (!metadata) {
          throw new Error("Validation error. File metadata is required");
        }

        const entity = await this.service.updatePublicMetadata(uuid, metadata);
        return c.json({ data: entity }, 200);
      }

      const entity = await this.service.replaceUpload(uuid, {
        upload,
        metadata,
      });

      return c.json(
        {
          data: entity,
        },
        201,
      );
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
