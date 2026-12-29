import type { Context } from "hono";
import type { Service } from "../../../../service/singlepage/ecommerce/customer-work/storefront/dialog";
import { storefrontError, storefrontScope } from "./input";
import { storefrontDialogSchema } from "@sps/rbac/models/subject/sdk/model";

export class Handler {
  constructor(protected readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    c.header("Cache-Control", "private, no-store");
    try {
      const { subjectId, options } = storefrontScope(c);
      const files: File[] = [];
      let payload: unknown;
      if (
        c.req
          .header("content-type")
          ?.toLowerCase()
          .startsWith("multipart/form-data")
      ) {
        const form = await c.req.formData();
        const fields = form.getAll("data");
        if (fields.length !== 1 || typeof fields[0] !== "string")
          throw new Error("Validation error. Provide the dialogue input once");
        try {
          payload = JSON.parse(fields[0]);
        } catch {
          throw new Error("Validation error. Invalid dialogue input");
        }
        for (const [name, value] of form.entries()) {
          if (name === "data") continue;
          if (name !== "files" || typeof value === "string")
            throw new Error("Validation error. Invalid attachment");
          files.push(value);
        }
      } else {
        payload = await c.req.json().catch(() => undefined);
      }
      const input = storefrontDialogSchema.parse(payload);
      const data = await this.service.execute(subjectId, input, {
        ...options,
        files,
      });
      c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
      return c.json({ data });
    } catch (error) {
      storefrontError(error);
    }
  }
}
