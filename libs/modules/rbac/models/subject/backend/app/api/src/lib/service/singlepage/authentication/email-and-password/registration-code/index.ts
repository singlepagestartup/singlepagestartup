import { Service as VerificationDelivery } from "../../../../startup/authentication/email-and-password/verification-delivery";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { FindServiceProps } from "@sps/shared-backend-api";
import { RateLimitError } from "@sps/backend-utils";
import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import type { SubjectServiceDependencies } from "../../../index";

const actionType = "password-registration-code";
const invalidCode =
  "Validation error. Invalid or expired verification code. Request a new code.";

export interface IRequestProps {
  subjectId?: string;
  googleAccount?: string;
  roles?: { slug: string }[];
  data: {
    login: string;
    purpose?: "registration" | "add-password";
    previousChallengeId?: string;
    language?: string;
  };
}

export interface IVerifyProps extends IRequestProps {
  data: IRequestProps["data"] & {
    challengeId: string;
    code: string;
  };
}

interface IBinding {
  purpose: NonNullable<IRequestProps["data"]["purpose"]>;
  login: string;
  contextHash: string;
  rateKey: string;
}

export class ResendRateLimitError extends RateLimitError {
  constructor(readonly retryAfterSeconds: number) {
    super(429);
  }
}

export class Service {
  constructor(
    private readonly service: SubjectServiceDependencies<"repository">,
  ) {}

  async request(props: IRequestProps) {
    const binding = this.binding(props);
    const payload = this.ratePayload(binding);
    return new VerificationDelivery(this.service).issue({
      lockKey: `registration-code:${binding.rateKey}`,
      filters: [
        { column: "payload->>rateKey", method: "eq", value: binding.rateKey },
      ],
      email: binding.login,
      language: props.data.language,
      purpose: binding.purpose,
      payload,
      resendError: (seconds) => new ResendRateLimitError(seconds),
      activeFields: (id, code) => ({
        contextHash: binding.contextHash,
        codeHash: this.digest("code", binding.contextHash, id, code),
      }),
      onActivated: async (challengeId) => {
        const action = this.service.module.action;
        if (props.subjectId) {
          const previous = await action.find({
            params: {
              filters: {
                and: [
                  { column: "id", method: "ne", value: challengeId },
                  ...this.activeFilters(binding),
                ],
              },
            },
          });
          for (const candidate of previous) {
            await this.consume(candidate.id, binding);
          }
        } else {
          const previousId = z.uuid().safeParse(props.data.previousChallengeId);
          if (previousId.success) {
            await this.consume(previousId.data, binding);
          }
        }
      },
    });
  }

  async verify(props: IVerifyProps) {
    const { challengeId, code } = props.data;
    if (!z.uuid().safeParse(challengeId).success || !/^\d{6}$/.test(code)) {
      throw new Error(invalidCode);
    }

    const binding = this.binding(props);
    const action = await this.service.module.action.findById({
      id: challengeId,
    });
    const codeHash = action?.payload?.codeHash;
    if (typeof codeHash !== "string" || !/^[0-9a-f]{64}$/.test(codeHash)) {
      throw new Error(invalidCode);
    }

    const consumed = await this.consume(challengeId, binding);
    if (!consumed) {
      throw new Error(invalidCode);
    }

    const submittedHash = this.digest(
      "code",
      binding.contextHash,
      challengeId,
      code,
    );
    if (
      !timingSafeEqual(
        Buffer.from(submittedHash, "hex"),
        Buffer.from(codeHash, "hex"),
      )
    ) {
      throw new Error(invalidCode);
    }
  }

  private binding(props: IRequestProps): IBinding {
    const purpose = props.data.purpose ?? "registration";
    const login = props.data.login.trim().toLowerCase();
    const roleSlugs = [...new Set(props.roles?.map(({ slug }) => slug))].sort();
    return {
      purpose,
      login,
      contextHash: this.digest(
        "context",
        purpose,
        login,
        roleSlugs,
        props.subjectId ?? null,
        props.googleAccount ?? null,
      ),
      rateKey: this.digest("resend", purpose, login),
    };
  }

  private digest(
    ...fields:
      | [scope: "resend", purpose: IBinding["purpose"], login: string]
      | [scope: "code", contextHash: string, challengeId: string, code: string]
      | [
          scope: "context",
          purpose: IBinding["purpose"],
          login: string,
          roles: string[],
          subjectId: string | null,
          googleAccount: string | null,
        ]
  ) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is required");
    }
    return createHmac("sha256", RBAC_SECRET_KEY)
      .update(JSON.stringify([actionType, ...fields]))
      .digest("hex");
  }

  private ratePayload(binding: IBinding) {
    return {
      type: actionType,
      purpose: binding.purpose,
      rateKey: binding.rateKey,
    };
  }

  private activeFilters(binding: IBinding) {
    return [
      { column: "payload->>type", method: "eq", value: actionType },
      { column: "payload->>state", method: "eq", value: "active" },
      {
        column: "payload->>contextHash",
        method: "eq",
        value: binding.contextHash,
      },
      { column: "consumedAt", method: "isNull", value: null },
      { column: "expiresAt", method: "gt", value: new Date().toISOString() },
    ] satisfies NonNullable<
      NonNullable<FindServiceProps["params"]>["filters"]
    >["and"];
  }

  private consume(id: string, binding: IBinding) {
    return this.service.module.action.consume({
      id,
      data: { consumedAt: new Date(), payload: this.ratePayload(binding) },
      filters: { and: this.activeFilters(binding) },
    });
  }
}
