import { getHttpErrorType, parseSingleFileUpload } from "@sps/backend-utils";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { Service } from "../../../../service";
import type { IArticlePrivateFileChange } from "@sps/rbac/models/subject/sdk/model/src/lib/blog-article-private-files";

const id = z.uuid().toLowerCase();
const metadata = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("upload"),
    roleId: id,
    orderIndex: z.int().min(0).max(2147483647),
  }),
  z.strictObject({
    action: z.enum(["grant", "revoke"]),
    roleId: id,
    fileId: id,
  }),
]);

export class Handler {
  constructor(readonly service: Service["blogArticlePrivateFiles"]) {}

  async read(c: Context) {
    const articleId = id.safeParse(c.req.param("articleId"));
    if (!articleId.success) {
      throw new HTTPException(422, {
        message: "Validation error. Invalid Article ID",
      });
    }
    const subjectId = id.parse(c.get("signedInSubjectId"));
    const data = await this.service.readPlacements(articleId.data, subjectId);
    return c.json({ data });
  }

  private async parseChange(c: Context): Promise<IArticlePrivateFileChange> {
    if (
      !/^multipart\/form-data\s*;/i.test(c.req.header("content-type") ?? "")
    ) {
      throw new Error("Validation error. Expected multipart form data");
    }
    const body = await c.req.parseBody({ all: true });
    if (
      typeof body.data !== "string" ||
      body.data.length > 1024 ||
      Object.keys(body).some((key) => key !== "file" && key !== "data") ||
      (body.file !== undefined && !(body.file instanceof File))
    ) {
      throw new Error("Validation error. Invalid article file fields");
    }
    const input = parseSingleFileUpload(body);
    const parsed = metadata.safeParse(input.metadata);
    if (!parsed.success)
      throw new Error("Validation error. Invalid article file change");
    if (parsed.data.action === "upload") {
      if (!input.upload) throw new Error("Validation error. File is required");
      return { ...parsed.data, file: input.upload.file };
    }
    if (input.upload) throw new Error("Validation error. Unexpected file");
    return parsed.data;
  }

  async execute(c: Context) {
    try {
      const articleId = id.safeParse(c.req.param("articleId"));
      if (!articleId.success)
        throw new Error("Validation error. Invalid Article ID");
      const data =
        c.req.method === "POST"
          ? await this.service.change(articleId.data, await this.parseChange(c))
          : await this.service.list(articleId.data);
      return c.json({ data });
    } catch (error) {
      const { status, message } = getHttpErrorType(error);
      throw new HTTPException(status, {
        message:
          status >= 500
            ? "Internal error. Unable to manage article files"
            : message,
      });
    }
  }
}
