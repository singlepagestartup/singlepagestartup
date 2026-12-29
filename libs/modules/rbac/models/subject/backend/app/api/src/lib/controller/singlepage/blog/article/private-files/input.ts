import { getHttpErrorType } from "@sps/backend-utils";
import { HTTPException } from "hono/http-exception";
import { ZodError } from "zod";

export function articleFileError(error: unknown): never {
  if (error instanceof HTTPException) throw error;
  if (error instanceof ZodError)
    throw new HTTPException(400, {
      message: "Validation error. Invalid article file parameters",
    });
  const { status, message } = getHttpErrorType(error);
  throw new HTTPException(status, {
    message:
      status >= 500
        ? "Internal error. Unable to manage article files"
        : message,
  });
}
export function checkEmptyArticleFileBody(
  body: ReadableStream<Uint8Array> | null,
) {
  if (body)
    throw new HTTPException(400, {
      message: "Validation error. Specify the file and role in the URL",
    });
}
