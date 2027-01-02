import { parseSingleFileUpload } from "@sps/backend-utils";
import type { Context } from "hono";
import {
  articlePrivateFileFindSchema,
  articlePrivateFileCreateSchema,
} from "@sps/rbac/models/subject/sdk/model";
import { articleFileError } from "./input";
import type { Service } from "../../../../../service/singlepage/blog-module/article/private-files/create";
export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context) {
    try {
      const { articleId } = articlePrivateFileFindSchema.parse(c.req.param());
      if (
        !/^multipart\/form-data\s*;/i.test(c.req.header("content-type") ?? "")
      )
        throw new Error("Validation error. Expected multipart form data");
      const body = await c.req.parseBody({ all: true });
      if (
        typeof body.data !== "string" ||
        body.data.length > 1024 ||
        !(body.file instanceof File) ||
        Object.keys(body).some((key) => key !== "file" && key !== "data")
      ) {
        throw new Error("Validation error. Invalid article file fields");
      }
      const input = parseSingleFileUpload(body);
      const metadata = articlePrivateFileCreateSchema.parse(input.metadata);
      if (!input.upload) throw new Error("Validation error. File is required");
      const data = await this.operation.execute(
        articleId,
        metadata,
        input.upload.file,
      );
      return c.json({ data });
    } catch (error) {
      articleFileError(error);
    }
  }
}
