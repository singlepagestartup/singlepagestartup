import { z } from "zod";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";

const messageSource = z.strictObject({
  threadId: z.uuid(),
  messageId: z.uuid(),
  imageIds: z.array(z.uuid()),
});

const fileInput = z.union([
  z.strictObject({ attachment: z.int().positive() }),
  z.strictObject({
    fileName: z.string().min(1),
    mimeType: z.string().min(1),
    contentBase64: z.base64().min(1),
  }),
]);

interface IFileContext {
  id: string;
  options: { headers: Record<string, string> };
  source: unknown;
  dryRun: boolean;
}

async function file(value: unknown, context: IFileContext) {
  const input = fileInput.parse(value);
  if ("contentBase64" in input) {
    if (context.dryRun) return value;
    return new File(
      [Buffer.from(input.contentBase64, "base64")],
      input.fileName,
      { type: input.mimeType },
    );
  }
  const message = messageSource.parse(context.source);
  const attachmentId = message.imageIds[input.attachment - 1];
  if (!attachmentId)
    throw new Error(
      "Image count: " +
        message.imageIds.length +
        ". Count only images from 1, skipping documents.",
    );
  if (context.dryRun) return value;
  const blob = await rbacModuleSubjectApi.customerWorkAttachment({
    id: context.id,
    options: context.options,
    threadId: message.threadId,
    messageId: message.messageId,
    attachmentId,
  });
  return new File([blob], "photo", { type: blob.type });
}

// Follow only File fields declared by the SDK. Ordinary JSON and URLs
// are never interpreted as an attachment or a filesystem path.
async function resolveFile(
  value: unknown,
  path: string[],
  context: IFileContext,
): Promise<unknown> {
  const [key, ...rest] = path;
  if (!key) return file(value, context);
  if (key === "*") {
    if (!Array.isArray(value)) throw new Error("Expected an SDK file array");
    const result: unknown[] = [];
    for (const entry of value)
      result.push(await resolveFile(entry, rest, context));
    return result;
  }
  const record = z.record(z.string(), z.unknown()).parse(value);
  if (record[key] !== undefined)
    record[key] = await resolveFile(record[key], rest, context);
  return record;
}

export async function sdkFileArguments(
  props: Record<string, unknown>,
  paths: string[],
  context: IFileContext,
) {
  const result = { ...props };
  for (const path of paths) {
    const [key, ...rest] = path.split(".");
    if (result[key] !== undefined)
      result[key] = await resolveFile(result[key], rest, context);
  }
  return result;
}
