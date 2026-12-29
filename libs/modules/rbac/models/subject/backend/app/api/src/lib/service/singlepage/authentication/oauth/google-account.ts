import type { Service as SubjectService } from "../../index";
import { Service as Accounts } from "../../../startup/authentication/accounts";
import { isRbacSubjectTokenRevoked } from "@sps/rbac/models/subject/sdk/model";
import { hasLiveActionExpiry } from "./utils";

export interface IGoogleProfile {
  providerAccountId: string;
  email?: string;
  emailVerified: boolean;
  name?: string;
}

export interface ILinkProof {
  identityId: string;
  verificationId: string;
  issuedAt: number;
  expiresAt: number;
}

export interface IGoogleRequest {
  flow: "signin" | "link";
  sourceSubjectId?: string | null;
  linkProof?: ILinkProof;
}

export class Service {
  private readonly accounts: Accounts;
  constructor(readonly service: SubjectService) {
    this.accounts = new Accounts(service);
  }

  async checkLink(subjectId: string, proof: ILinkProof) {
    const subject = await this.service.findById({ id: subjectId });
    if (
      !subject ||
      proof.expiresAt <= Date.now() / 1000 ||
      isRbacSubjectTokenRevoked({ subject, issuedAt: proof.issuedAt })
    ) {
      return undefined;
    }
    const password = await this.service.module.identity.emailIdentityEvidence({
      id: proof.identityId,
    });
    if (
      password?.provider !== "email_and_password" ||
      !password.email ||
      !password.emailVerifiedAt ||
      (await this.accounts.owner(password.id)) !== subjectId
    ) {
      return undefined;
    }
    const verified = await this.service.module.action.findById({
      id: proof.verificationId,
    });
    const payload = verified?.payload;
    if (
      !verified ||
      verified.consumedAt ||
      !hasLiveActionExpiry(verified.expiresAt) ||
      payload?.type !== "email-change-current-verified" ||
      payload.identityId !== password.id ||
      payload.subjectId !== subjectId ||
      payload.currentEmail !== password.email
    ) {
      return undefined;
    }
    return password.email.toLowerCase();
  }

  /** Spend the owner's mailbox proof only for the exact Google account returned by this callback. */
  private async link(
    profile: IGoogleProfile,
    subjectId: string,
    proof: ILinkProof,
  ) {
    if (
      !profile.email ||
      (await this.checkLink(subjectId, proof)) !== profile.email
    ) {
      return { error: "oauth_link_requires_verification" } as const;
    }
    const { password, google } = await this.accounts.byEmail(profile.email);
    if (password?.id !== proof.identityId || google) {
      return { error: "oauth_identity_already_linked" } as const;
    }
    const now = new Date();
    const claimed = await this.service.module.action.consume({
      id: proof.verificationId,
      data: {
        consumedAt: now,
        payload: {
          type: "google-link-verified",
          account: profile.providerAccountId,
        },
      },
      filters: {
        and: [
          { column: "consumedAt", method: "isNull", value: undefined },
          { column: "expiresAt", method: "gt", value: now.toISOString() },
          {
            column: "payload->>type",
            method: "eq",
            value: "email-change-current-verified",
          },
          { column: "payload->>subjectId", method: "eq", value: subjectId },
          {
            column: "payload->>identityId",
            method: "eq",
            value: proof.identityId,
          },
          {
            column: "payload->>currentEmail",
            method: "eq",
            value: profile.email,
          },
        ],
      },
    });
    if (!claimed) {
      return { error: "oauth_link_requires_verification" } as const;
    }
    const identity = await this.service.module.identity.createGoogleIdentity({
      account: profile.providerAccountId,
      email: profile.email,
      emailVerified: true,
    });
    await this.accounts.link(subjectId, identity.id);
    return { subjectId };
  }

  async resolve(
    profile: IGoogleProfile,
    request: IGoogleRequest,
  ): Promise<{ subjectId: string } | { error: string }> {
    const { flow, linkProof } = request;
    const source = request.sourceSubjectId || undefined;
    const { providerAccountId: account, email, emailVerified } = profile;
    const keys = [`google:${account}`];
    if (email) {
      keys.push(`email:${email}`);
    }
    return this.accounts.withLocks(keys, source, async () => {
      const identities = await this.service.module.identity.find({
        params: {
          filters: {
            and: [
              { column: "provider", method: "eq", value: "oauth_google" },
              { column: "account", method: "eq", value: account },
              { column: "usage", method: "eq", value: "inbound" },
            ],
          },
          limit: 2,
        },
      });
      const existing = identities[0];
      if (existing) {
        const owner = await this.accounts.owner(existing.id);
        if (!owner || identities.length !== 1 || flow === "link") {
          return { error: "oauth_identity_already_linked" } as const;
        }

        // A provider can change an address. Only its stable subject identifies a returning user.
        await this.service.module.identity.updateGoogleSignInIdentity({
          id: existing.id,
          account,
          email,
          emailVerified,
        });
        return { subjectId: owner };
      }
      if (flow === "link") {
        if (!source || !linkProof) {
          return { error: "oauth_link_requires_subject" } as const;
        }
        return this.link(profile, source, linkProof);
      }
      if (email) {
        const matches = await this.accounts.byEmail(email);
        if (matches.password || matches.google) {
          return { error: "oauth_existing_account" } as const;
        }
      }
      const visitor = source ? await this.accounts.visitor(source) : undefined;
      const subject =
        visitor ??
        (await this.service.create({
          data: { name: (email || profile.name || account).toLowerCase() },
        }));
      const identity = await this.service.module.identity.createGoogleIdentity({
        account,
        email,
        emailVerified,
      });
      await this.accounts.register(subject.id, identity.id);
      if (!visitor) {
        await this.accounts.grantRegistrationRoles(subject.id);
      }
      return { subjectId: subject.id };
    });
  }
}
