import { publicationOrderIndexSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Context } from "hono";
import { z } from "zod";
import type { Service } from "../../../../../service";

import { Handler as ParentHandler } from "./index";
const upload = z.strictObject({
  file: z.instanceof(File),
  purpose: z.enum(["attachment", "material", "download"]).optional(),
  orderIndex: z
    .string()
    .regex(/^\d{1,10}$/)
    .transform(Number)
    .pipe(publicationOrderIndexSchema),
});
export class Handler extends ParentHandler<
  Service["authorPublications"]["file"]
> {
  execute(c: Context) {
    return this.respond(c, async () => {
      if (
        !/^multipart\/form-data\s*;/i.test(c.req.header("content-type") ?? "")
      ) {
        throw new Error("Validation error. Expected a multipart file upload");
      }
      const input = upload.parse(await c.req.parseBody({ all: true }));
      return this.operation(this.articleScope(c), input);
    });
  }
}
