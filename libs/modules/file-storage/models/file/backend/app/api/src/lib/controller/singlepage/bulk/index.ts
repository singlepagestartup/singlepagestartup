import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { getHttpErrorType, parseJsonFormData } from "@sps/backend-utils";
import { applyOutputSchema } from "@sps/shared-backend-api";
import { FILE_STORAGE_MAX_UPLOAD_BYTES } from "@sps/shared-utils";
import { Service } from "../../../service";

const entries = z
  .array(
    z.object({
      id: z.uuid().optional(),
      data: z.record(z.string(), z.unknown()),
    }),
  )
  .min(1);

export class Handler {
  constructor(private readonly service: Service) {}

  async execute(c: Context) {
    try {
      const body = await c.req.parseBody({ all: true });
      const parsed = entries.safeParse(parseJsonFormData(body.data));
      if (!parsed.success) {
        throw new Error(
          "Validation error. Expected a nonempty array of file records",
        );
      }
      const creating = c.req.method === "POST";
      const items = parsed.data.map(({ id, data }, index) => {
        const key = `file_${index}`;
        const file = body[key];
        if (
          file !== undefined &&
          (!(file instanceof File) ||
            !file.size ||
            file.size > FILE_STORAGE_MAX_UPLOAD_BYTES)
        ) {
          throw new Error(
            "Validation error. Invalid upload for file record " + index,
          );
        }
        if (creating && !(file instanceof File)) {
          throw new Error(
            "Validation error. File is required for record " + index,
          );
        }
        if (!creating && !id) {
          throw new Error("Validation error. File record ID is required");
        }
        const upload =
          file instanceof File ? { name: "file", file } : undefined;
        return { id, data, upload, key };
      });
      const fields = new Set(["data", ...items.map(({ key }) => key)]);
      if (Object.keys(body).some((key) => !fields.has(key))) {
        throw new Error("Validation error. Unexpected upload field");
      }
      const result = await this.service.bulkUploadRecords(
        creating ? "create" : "update",
        items,
      );
      return c.json({
        data: applyOutputSchema({ c, service: this.service, data: result }),
      });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
