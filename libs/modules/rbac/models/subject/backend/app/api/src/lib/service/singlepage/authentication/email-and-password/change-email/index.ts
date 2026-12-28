import { Service as VerificationDelivery } from "../../../../startup/authentication/email-and-password/verification-delivery";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import { Service as Accounts } from "../../../../startup/authentication/accounts";
import type { Service as SubjectService } from "../../../index";

export interface IRequestProps {
  subjectId: string;
  identityId: string;
  data: { email?: string; verificationId?: string; language?: string };
}

export interface IVerifyProps {
  subjectId: string;
  identityId: string;
  data: { challengeId: string; code: string };
}

interface IChallenge {
  type: "email-change-code" | "email-change-current-verified";
  subjectId: string;
  identityId: string;
  currentEmail: string;
  email: string;
  state?: "pending" | "active";
  codeHash?: string;
  verificationId?: string;
}

const expiresInSeconds = 600;
const resendInMilliseconds = 60_000;

export class Service {
  constructor(readonly service: SubjectService) {}

  private hash(value: string) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    }
    return createHmac("sha256", RBAC_SECRET_KEY).update(value).digest("hex");
  }

  private async ownIdentity(subjectId: string, identityId: string) {
    const links = await this.service.module.subjectsToIdentities.find({
      params: {
        filters: {
          and: [{ column: "identityId", method: "eq", value: identityId }],
        },
        limit: 2,
      },
    });
    if (
      links.length !== 1 ||
      links[0].subjectId !== subjectId ||
      links[0].variant !== "default"
    ) {
      throw new Error(
        "Authorization error. The identity does not belong to this Subject",
      );
    }
    const identity = await this.service.module.identity.findById({
      id: identityId,
    });
    if (!identity?.email || identity.provider !== "email_and_password") {
      throw new Error(
        "Validation error. An email and password identity is required",
      );
    }
    return { ...identity, email: identity.email };
  }

  private async readAction(
    id: string,
    identity: { id: string; email: string },
    subjectId: string,
    type: IChallenge["type"],
  ) {
    const action = await this.service.module.action.findById({ id });
    const payload = action?.payload as IChallenge | undefined;
    if (
      !action ||
      action.consumedAt ||
      new Date(action.expiresAt).getTime() <= Date.now() ||
      payload?.type !== type ||
      payload.state === "pending" ||
      payload.subjectId !== subjectId ||
      payload.identityId !== identity.id ||
      payload.currentEmail?.toLowerCase() !== identity.email.toLowerCase()
    ) {
      throw new Error(
        "Validation error. This verification has expired. Request a new code.",
      );
    }
    return { action, payload };
  }

  private async consume(id: string, payload: IChallenge) {
    const now = new Date();
    const usedPayload = { ...payload };
    delete usedPayload.codeHash;

    const claimed = await this.service.module.action.consume({
      id,
      data: { consumedAt: now, payload: usedPayload },
      filters: {
        and: [
          { column: "consumedAt", method: "isNull", value: null },
          { column: "expiresAt", method: "gt", value: now.toISOString() },
          { column: "payload->>type", method: "eq", value: payload.type },
          {
            column: "payload->>subjectId",
            method: "eq",
            value: payload.subjectId,
          },
          {
            column: "payload->>identityId",
            method: "eq",
            value: payload.identityId,
          },
          {
            column: "payload->>currentEmail",
            method: "eq",
            value: payload.currentEmail,
          },
        ],
      },
    });
    if (!claimed) {
      throw new Error(
        "Validation error. This verification was already used. Request a new code.",
      );
    }
  }

  private legacyRateId(payload: IChallenge, minute: number) {
    const stage = payload.verificationId ? "new" : "current";
    const value = this.hash(
      `${payload.subjectId}:${payload.identityId}:${stage}:${minute}`,
    );
    return `${value.slice(0, 8)}-${value.slice(8, 12)}-4${value.slice(13, 16)}-a${value.slice(17, 20)}-${value.slice(20, 32)}`;
  }

  private matchesCode(
    action: { id: string; createdAt: Date },
    payload: IChallenge,
    code: string,
  ) {
    if (!payload.codeHash || !/^[0-9a-f]{64}$/.test(payload.codeHash)) {
      return false;
    }
    const expected = Buffer.from(payload.codeHash, "hex");
    const matchesId = (id: string) =>
      timingSafeEqual(Buffer.from(this.hash(`${id}:${code}`), "hex"), expected);

    if (matchesId(action.id)) {
      return true;
    }
    if (payload.state) {
      return false;
    }

    // Older callers hashed the proposed ID before PostgreSQL assigned the row
    // ID. A request at a minute boundary may have used the preceding bucket.
    const minute = Math.floor(
      new Date(action.createdAt).getTime() / resendInMilliseconds,
    );
    return (
      matchesId(this.legacyRateId(payload, minute)) ||
      matchesId(this.legacyRateId(payload, minute - 1))
    );
  }

  async request(props: IRequestProps) {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    }
    const { subjectId, identityId, data } = props;
    const changingEmail = data.email !== undefined;
    const stage = changingEmail ? "new" : "current";
    const identity = await this.ownIdentity(subjectId, identityId);
    const currentEmail = identity.email.toLowerCase();
    let email = currentEmail;
    let verificationId: string | undefined;
    if (changingEmail) {
      email = z
        .string()
        .trim()
        .email()
        .max(254)
        .parse(data.email)
        .toLowerCase();
      if (email === currentEmail) {
        throw new Error("Validation error. Enter a different email address.");
      }
      if (!data.verificationId) {
        throw new Error("Validation error. Verify your current email first.");
      }
      await this.readAction(
        data.verificationId,
        identity,
        subjectId,
        "email-change-current-verified",
      );
      verificationId = data.verificationId;
      const accounts = new Accounts(this.service);
      const existing = await accounts.byEmail(email);
      if (existing.password) {
        throw new Error(
          "Conflict error. This email address is already in use.",
        );
      }
    }

    const payload: IChallenge = {
      type: "email-change-code",
      subjectId,
      identityId,
      currentEmail,
      email,
      verificationId,
    };
    const delivery = await new VerificationDelivery(this.service).issue({
      lockKey: `change-email:${subjectId}:${identityId}:${stage}`,
      email,
      language: data.language,
      payload,
      filters: [
        { column: "payload->>subjectId", method: "eq", value: subjectId },
        { column: "payload->>identityId", method: "eq", value: identityId },
        {
          column: "payload->>verificationId",
          method: changingEmail ? "isNotNull" : "isNull",
          value: null,
        },
      ],
      resendError: () =>
        new Error(
          "Validation error. Wait one minute before requesting another code.",
        ),
      activeFields: (id, code) => ({ codeHash: this.hash(`${id}:${code}`) }),
    });
    return {
      challengeId: delivery.challengeId,
      email,
      expiresInSeconds: delivery.expiresInSeconds,
    };
  }

  async verify(props: IVerifyProps) {
    const { subjectId, identityId, data } = props;
    const identity = await this.ownIdentity(subjectId, identityId);
    if (
      !z.uuid().safeParse(data.challengeId).success ||
      !/^\d{6}$/.test(data.code)
    ) {
      throw new Error(
        "Validation error. Enter the six-digit verification code.",
      );
    }

    const { action, payload } = await this.readAction(
      data.challengeId,
      identity,
      subjectId,
      "email-change-code",
    );
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY not set");
    }
    await this.consume(action.id, payload);
    if (!this.matchesCode(action, payload, data.code)) {
      throw new Error(
        "Validation error. That code is incorrect. Request a new code.",
      );
    }

    const accounts = new Accounts(this.service);
    const currentEmail = identity.email.toLowerCase();
    const email = payload.verificationId
      ? payload.email.toLowerCase()
      : currentEmail;
    return accounts.withLocks(
      [`email:${currentEmail}`, `email:${email}`],
      subjectId,
      async () => {
        const ownedIdentity = await this.ownIdentity(subjectId, identityId);
        if (ownedIdentity.email.toLowerCase() !== currentEmail) {
          throw new Error(
            "Conflict error. The Identity email changed during verification",
          );
        }
        if (email !== currentEmail) {
          const existing = await accounts.byEmail(email);
          if (
            existing.password ||
            (existing.google &&
              (await accounts.owner(existing.google.id)) !== subjectId)
          ) {
            throw new Error(
              "Conflict error. This email address is already in use.",
            );
          }
        }
        if (payload.verificationId) {
          const proof = await this.readAction(
            payload.verificationId,
            ownedIdentity,
            subjectId,
            "email-change-current-verified",
          );
          await this.consume(proof.action.id, proof.payload);
        }

        const updated =
          await this.service.module.identity.verifyPasswordIdentityEmail({
            id: identityId,
            currentEmail,
            email,
          });
        if (payload.verificationId) {
          return { stage: "complete" as const, identity: updated };
        }
        const proof = await this.service.module.action.create({
          data: {
            payload: {
              type: "email-change-current-verified",
              subjectId,
              identityId,
              currentEmail: updated.email,
              email: updated.email,
            },
            expiresAt: new Date(Date.now() + expiresInSeconds * 1000),
          },
        });
        return { stage: "current-verified" as const, verificationId: proof.id };
      },
    );
  }
}
