import { getHttpErrorType } from "@sps/backend-utils";
import {
  publicationMediaFields,
  type TPublicationMediaKind,
  publicationCreateSchema,
  publicationInlineImageLimits,
  publicationOrderIndexSchema,
  publicationUpdateSchema,
  publicationWidgetSchema,
  type IPublicationInlineImageInput,
} from "@sps/rbac/models/subject/sdk/model";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { Service } from "../../../../service";

const id = z.uuid().toLowerCase();
const mediaByField = new Map<string, TPublicationMediaKind>(
  (Object.keys(publicationMediaFields) as TPublicationMediaKind[]).map(
    (kind) => [publicationMediaFields[kind], kind],
  ),
);
const workspaceQuery = z
  .strictObject({ profileId: id.optional(), articleId: id.optional() })
  .refine(({ profileId, articleId }) => !articleId || Boolean(profileId));
const deleteQuery = z.strictObject({
  // Hono's queries() retains duplicates, which a destructive command must reject.
  cascade: z.tuple([z.enum(["true", "false"])]).optional(),
});
const upload = z.strictObject({
  file: z.instanceof(File),
  purpose: z.enum(["attachment", "material", "download"]).optional(),
  orderIndex: z
    .string()
    .regex(/^\d{1,10}$/)
    .transform(Number)
    .pipe(publicationOrderIndexSchema),
});

export class Handler {
  constructor(protected readonly publications: Service["authorPublications"]) {}

  private profileScope(c: Context) {
    return {
      subjectId: id.parse(c.get("signedInSubjectId")),
      profileId: id.parse(c.req.param("profileId")),
    };
  }

  private articleScope(c: Context) {
    return {
      ...this.profileScope(c),
      articleId: id.parse(c.req.param("articleId")),
    };
  }

  private async json<T>(c: Context, schema: z.ZodType<T>) {
    if (
      !/^application\/json(?:\s*;|$)/i.test(c.req.header("content-type") ?? "")
    ) {
      throw new Error("Validation error. Expected a JSON publication request");
    }
    const raw = await c.req.text();
    return z.strictObject({ data: schema }).parse(this.decode(raw)).data;
  }

  private decode(raw: string): unknown {
    if (new TextEncoder().encode(raw).byteLength > 256 * 1024) {
      throw new Error("Validation error. Publication request is too large");
    }
    try {
      return JSON.parse(raw);
    } catch {
      throw new Error("Validation error. Invalid publication JSON");
    }
  }

  private async publication<T>(c: Context, schema: z.ZodType<T>) {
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

  private async respond<T>(
    c: Context,
    execute: () => Promise<T>,
    created = false,
  ) {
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

  workspace(c: Context) {
    return this.respond(c, () =>
      withConsistencySnapshot(() =>
        this.publications.workspace({
          subjectId: id.parse(c.get("signedInSubjectId")),
          ...workspaceQuery.parse(c.req.query()),
        }),
      ),
    );
  }

  create(c: Context) {
    return this.respond(
      c,
      async () => {
        const { data, inlineImages } = await this.publication(
          c,
          publicationCreateSchema,
        );
        return this.publications.create(
          this.profileScope(c),
          data,
          inlineImages,
        );
      },
      true,
    );
  }

  update(c: Context) {
    return this.respond(c, async () => {
      const { data, inlineImages } = await this.publication(
        c,
        publicationUpdateSchema,
      );
      return this.publications.update(this.articleScope(c), data, inlineImages);
    });
  }

  delete(c: Context) {
    return this.respond(c, () => {
      z.null().parse(c.req.raw.body);
      const { cascade } = deleteQuery.parse(c.req.queries());
      const scope = this.articleScope(c);
      return this.publications.delete(
        cascade?.[0] === "true" ? { ...scope, cascade: true } : scope,
      );
    });
  }

  widget(c: Context) {
    return this.respond(c, async () =>
      this.publications.widget(
        this.articleScope(c),
        await this.json(c, publicationWidgetSchema),
      ),
    );
  }

  file(c: Context) {
    return this.respond(c, async () => {
      if (
        !/^multipart\/form-data\s*;/i.test(c.req.header("content-type") ?? "")
      ) {
        throw new Error("Validation error. Expected a multipart file upload");
      }
      const input = upload.parse(await c.req.parseBody({ all: true }));
      return this.publications.file(this.articleScope(c), input);
    });
  }
}
