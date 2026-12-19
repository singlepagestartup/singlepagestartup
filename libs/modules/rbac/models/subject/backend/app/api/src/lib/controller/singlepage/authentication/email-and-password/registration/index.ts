import { browserSession, sessionResponse } from "../../session";
import type { Context, Next } from "hono";
import { HTTPException } from "hono/http-exception";
import { authorization, getHttpErrorType } from "@sps/backend-utils";
import { RBAC_PRIVILEGED_CONTEXT_KEY } from "@sps/shared-utils";
import { z } from "zod";
import type { Service } from "../../../../../service";

const registrationContext = z.object({
  login: z
    .string("Enter a valid email address.")
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address.")),
  purpose: z.enum(["registration", "add-password"]).default("registration"),
  roles: z.array(z.object({ slug: z.string().min(1) })).optional(),
});

const requestInput = registrationContext.extend({
  previousChallengeId: z.uuid().optional(),
  language: z.string().min(1).max(35).optional(),
});

const registrationInput = registrationContext.extend({
  challengeId: z.uuid(
    "Request a verification code before completing registration.",
  ),
  code: z
    .string("Enter the six-digit verification code.")
    .regex(/^\d{6}$/, "Enter the six-digit verification code."),
  password: z
    .string("Enter a password.")
    .min(8, "Use at least eight characters for your password.")
    .refine(
      (password) => Buffer.byteLength(password, "utf8") <= 72,
      "Use a password of no more than 72 bytes.",
    ),
});

// A partial or malformed challenge must never fall back to operator approval.
const operatorRegistrationInput = registrationInput.or(
  registrationInput
    .pick({ login: true, password: true })
    .extend({ purpose: z.literal("registration").default("registration") })
    .strict(),
);

async function parseInput<TSchema extends z.ZodType>(
  c: Context,
  schema: TSchema,
): Promise<z.output<TSchema>> {
  let input: unknown;
  try {
    const body = await c.req.parseBody();
    if (typeof body.data === "string") {
      input = JSON.parse(body.data);
    }
  } catch {
    throw new HTTPException(400, { message: "Invalid registration request." });
  }

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new HTTPException(400, {
      message:
        parsed.error.issues[0]?.message ?? "Invalid registration request.",
    });
  }

  return parsed.data;
}

function registrationError(c: Context, error: unknown) {
  const { status, message, details } = getHttpErrorType(error);
  if (status === 429) {
    if (
      error instanceof Error &&
      "retryAfterSeconds" in error &&
      typeof error.retryAfterSeconds === "number" &&
      Number.isFinite(error.retryAfterSeconds) &&
      error.retryAfterSeconds > 0
    ) {
      c.header("Retry-After", String(Math.ceil(error.retryAfterSeconds)));
    } else if (error instanceof HTTPException) {
      const retryAfter = error.res?.headers.get("Retry-After");
      if (retryAfter) {
        c.header("Retry-After", retryAfter);
      }
    }
  }

  if (error instanceof HTTPException) {
    return error;
  }
  return new HTTPException(status, { message, cause: details });
}

export class Handler {
  constructor(readonly service: Service) {}

  async requestCode(c: Context): Promise<Response> {
    c.header("Cache-Control", "no-store");
    try {
      const data = await parseInput(c, requestInput);
      const subjectId = await this.readSubjectId(c, data.purpose);
      const result =
        await this.service.authenticationEmailAndPasswordRegistrationCode({
          data,
          roles: data.roles ?? [],
          subjectId,
        });

      return c.json(
        {
          data: {
            challengeId: result.challengeId,
            expiresInSeconds: result.expiresInSeconds,
            retryAfterSeconds: result.retryAfterSeconds,
          },
        },
        202,
      );
    } catch (error) {
      throw registrationError(c, error);
    }
  }

  async execute(c: Context, _next?: Next): Promise<Response> {
    try {
      const session = browserSession(c);
      const operator =
        c.get(RBAC_PRIVILEGED_CONTEXT_KEY) === true &&
        session === undefined &&
        authorization(c) === undefined;
      const data = await parseInput(
        c,
        operator ? operatorRegistrationInput : registrationInput,
      );
      const subjectId = await this.readSubjectId(c, data.purpose);
      const result = await this.service.authenticationLoginAndPassowrd({
        data,
        type: "registration",
        roles: "roles" in data ? (data.roles ?? []) : [],
        emailVerifiedByOperator: operator && !("challengeId" in data),
        subjectId,
      });

      return sessionResponse(c, session, result);
    } catch (error) {
      throw registrationError(c, error);
    }
  }

  private async readSubjectId(
    c: Context,
    purpose: z.output<typeof registrationContext>["purpose"],
  ) {
    const token = authorization(c);
    if (token === undefined) {
      if (purpose === "add-password") {
        throw new HTTPException(401, { message: "Sign in to add a password." });
      }
      return undefined;
    }

    const subject = await this.service.me({ token });
    if (!subject) {
      throw new HTTPException(401, {
        message: "Authentication error. Subject not found",
      });
    }
    return subject.id;
  }
}
