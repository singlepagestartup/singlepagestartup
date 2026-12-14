import { getHttpErrorType } from "@sps/backend-utils";
import {
  publicationCreateSchema,
  publicationOrderIndexSchema,
  publicationUpdateSchema,
  publicationWidgetSchema,
} from "@sps/rbac/models/subject/sdk/model/src/lib/blog-publications";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { Service } from "../../../../service";

const id = z.uuid().toLowerCase();
const workspaceQuery = z
  .strictObject({ profileId: id.optional(), articleId: id.optional() })
  .refine(({ profileId, articleId }) => !articleId || Boolean(profileId));
const upload = z.strictObject({
  file: z.instanceof(File),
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
    if (new TextEncoder().encode(raw).byteLength > 256 * 1024) {
      throw new Error("Validation error. Publication request is too large");
    }
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      throw new Error("Validation error. Invalid publication JSON");
    }
    return z.strictObject({ data: schema }).parse(body).data;
  }

  private async respond<T>(
    c: Context,
    execute: () => Promise<T>,
    created = false,
  ) {
    if (c.req.method !== "GET") c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
    try {
      return c.json({ data: await execute() }, created ? 201 : 200);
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
      async () =>
        this.publications.create(
          this.profileScope(c),
          await this.json(c, publicationCreateSchema),
        ),
      true,
    );
  }

  update(c: Context) {
    return this.respond(c, async () =>
      this.publications.update(
        this.articleScope(c),
        await this.json(c, publicationUpdateSchema),
      ),
    );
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
