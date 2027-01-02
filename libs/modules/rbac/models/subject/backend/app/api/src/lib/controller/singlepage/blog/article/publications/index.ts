import { getHttpErrorType } from "@sps/backend-utils";
import {
  publicationMediaFields,
  type TPublicationMediaKind,
  publicationInlineImageLimits,
  type IPublicationInlineImageInput,
} from "@sps/rbac/models/subject/sdk/model";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";

export const id = z.uuid().toLowerCase();
const mediaByField = new Map<string, TPublicationMediaKind>(
  (Object.keys(publicationMediaFields) as TPublicationMediaKind[]).map(
    (kind) => [publicationMediaFields[kind], kind],
  ),
);

export abstract class Handler<T> {
  constructor(protected readonly operation: T) {}

  protected profileScope(c: Context) {
    return {
      subjectId: id.parse(c.get("signedInSubjectId")),
      profileId: id.parse(c.req.param("profileId")),
    };
  }

  protected articleScope(c: Context) {
    return {
      ...this.profileScope(c),
      articleId: id.parse(c.req.param("articleId")),
    };
  }

  protected empty(c: Context) {
    z.null().parse(c.req.raw.body);
    z.strictObject({}).parse(c.req.queries());
  }

  protected async json<T>(c: Context, schema: z.ZodType<T>) {
    if (
      !/^application\/json(?:\s*;|$)/i.test(c.req.header("content-type") ?? "")
    ) {
      throw new Error("Validation error. Expected a JSON publication request");
    }
    const raw = await c.req.text();
    return z.strictObject({ data: schema }).parse(this.decode(raw)).data;
  }

  protected decode(raw: string): unknown {
    if (new TextEncoder().encode(raw).byteLength > 256 * 1024) {
      throw new Error("Validation error. Publication request is too large");
    }
    try {
      return JSON.parse(raw);
    } catch {
      throw new Error("Validation error. Invalid publication JSON");
    }
  }

  protected async publication<T>(c: Context, schema: z.ZodType<T>) {
    if (
      !/^multipart\/form-data\s*;/i.test(c.req.header("content-type") ?? "")
    ) {
      return { data: await this.json(c, schema), inlineImages: [] };
    }
    let form: FormData;
    try {
      form = await c.req.formData();
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      throw new Error(
        "Validation error. Invalid multipart publication request",
      );
    }
    const [raw, ...duplicateData] = form.getAll("data");
    if (typeof raw !== "string" || duplicateData.length) {
      throw new Error("Validation error. Expected one publication data field");
    }
    const inlineImages: IPublicationInlineImageInput[] = [];
    for (const [name, value] of form.entries()) {
      if (name === "data") {
        continue;
      }
      const part: unknown = value;
      const prefix = name.split(":")[0];
      const kind = mediaByField.get(prefix);
      if (!kind || !name.includes(":") || !(part instanceof File)) {
        throw new Error("Validation error. Invalid publication media field");
      }
      const fileId = id.parse(name.slice(name.indexOf(":") + 1));
      inlineImages.push({
        id: fileId,
        file: part,
        kind,
      });
      if (inlineImages.length > publicationInlineImageLimits.maxCount) {
        throw new Error(
          "Validation error. Too many publication photos or videos",
        );
      }
    }
    return { data: schema.parse(this.decode(raw)), inlineImages };
  }

  protected async respond<T>(
    c: Context,
    execute: () => Promise<T>,
    created = false,
  ): Promise<Response> {
    if (c.req.method !== "GET") {
      c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
    }
    try {
      const data = await execute();
      return c.json({ data }, created ? 201 : 200);
    } catch (error) {
      if (error instanceof z.ZodError) {
        throw new HTTPException(422, {
          message: "Validation error. Invalid publication fields",
        });
      }
      const { status, message } = getHttpErrorType(error);
      throw new HTTPException(status, {
        message:
          status >= 500
            ? "Internal error. Unable to manage publication"
            : message,
      });
    }
  }
}
