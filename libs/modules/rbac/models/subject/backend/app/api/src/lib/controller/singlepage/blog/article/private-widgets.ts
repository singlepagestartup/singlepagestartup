import { getHttpErrorType } from "@sps/backend-utils";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { Service } from "../../../../service";

const id = z.uuid().toLowerCase();
const node = z.object({
  type: z.enum([
    "doc",
    "paragraph",
    "heading",
    "bulletList",
    "orderedList",
    "listItem",
    "blockquote",
    "codeBlock",
    "hardBreak",
    "horizontalRule",
    "text",
    "copyButton",
  ]),
  content: z.array(z.unknown()).optional(),
  text: z.string().optional(),
  attrs: z.record(z.string(), z.unknown()).optional(),
});

function isTextDocument(value: string) {
  if (!value) {
    return true;
  }
  let document: unknown;
  try {
    document = JSON.parse(value);
  } catch {
    return false;
  }

  const root = node.safeParse(document);
  if (!root.success || root.data.type !== "doc" || !root.data.content?.length) {
    return false;
  }

  const pending = root.data.content.map((child) => ({ child, depth: 1 }));
  let text = false;
  while (pending.length > 0) {
    const entry = pending.pop()!;
    const parsed = node.safeParse(entry.child);
    if (entry.depth > 60 || !parsed.success || parsed.data.type === "doc") {
      return false;
    }
    const data = parsed.data;
    if (data.type === "text") {
      if (typeof data.text !== "string") {
        return false;
      }
      text ||= Boolean(data.text.trim());
    }
    if (data.type === "copyButton" && typeof data.attrs?.text === "string") {
      text ||= Boolean(data.attrs.text.trim());
    }
    for (const child of data.content ?? []) {
      pending.push({ child, depth: entry.depth + 1 });
    }
  }
  return text;
}

const title = z.string().trim().max(512);
const description = z.string().trim().max(65_536).refine(isTextDocument);
const fields = {
  orderIndex: z.int().min(0).max(2147483647),
  title: z.strictObject({ en: title.default(""), ru: title.default("") }),
  description: z
    .strictObject({
      en: description.default(""),
      ru: description.default(""),
    })
    .refine(({ en, ru }) => Boolean(en || ru)),
};
const change = z.strictObject({
  data: z.discriminatedUnion("action", [
    z.strictObject({ action: z.literal("create"), roleId: id, ...fields }),
    z.strictObject({ action: z.literal("update"), placementId: id, ...fields }),
    z.strictObject({ action: z.enum(["grant", "revoke"]), roleId: id }),
  ]),
});

export class Handler {
  constructor(private readonly widgets: Service["blogArticlePrivateWidgets"]) {}

  async read(c: Context) {
    try {
      const articleId = id.parse(c.req.param("articleId"));
      const subjectId = id.parse(c.get("signedInSubjectId"));
      const data = await this.widgets.read(articleId, subjectId);
      return c.json({ data });
    } catch (error) {
      throw this.failure(error);
    }
  }

  async settings(c: Context) {
    try {
      const articleId = id.parse(c.req.param("articleId"));
      if (c.req.method === "POST") {
        c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
        const body: unknown = await c.req.json().catch(() => undefined);
        const parsed = change.parse(body);
        const data = await this.widgets.change(articleId, parsed.data);
        return c.json({ data });
      }

      const data = await this.widgets.settings(articleId);
      return c.json({ data });
    } catch (error) {
      throw this.failure(error);
    }
  }

  private failure(error: unknown) {
    if (error instanceof z.ZodError) {
      return new HTTPException(422, {
        message: "Validation error. Invalid Article Widget fields",
      });
    }
    const { status, message } = getHttpErrorType(error);
    return new HTTPException(status, {
      message:
        status >= 500
          ? "Internal error. Unable to read or save Article Widgets"
          : message,
    });
  }
}
