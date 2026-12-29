import { RegistrationWallet } from "../../startup/billing/accounts/registration";
import type { Service as SubjectService } from "../index";

/** All writes to a sign-in method run on the owning Subject's assembly. */
export class Service {
  constructor(readonly service: SubjectService) {}

  async owner(identityId: string) {
    const links = await this.service.module.subjectsToIdentities.find({
      params: {
        filters: {
          and: [{ column: "identityId", method: "eq", value: identityId }],
        },
        limit: 2,
      },
    });
    if (links.length > 1) {
      throw new Error(
        "Conflict error. Multiple accounts for this sign-in method",
      );
    }
    return links[0]?.subjectId;
  }

  async visitor(subjectId: string) {
    const subject = await this.service.findById({ id: subjectId });
    if (!subject || subject.variant !== "default") {
      throw new Error(
        "Authentication error. The visitor session is unavailable",
      );
    }
    const links = await this.service.module.subjectsToIdentities.find({
      params: {
        filters: {
          and: [{ column: "subjectId", method: "eq", value: subjectId }],
        },
        limit: 1,
      },
    });
    if (links.length) {
      throw new Error("Conflict error. This session already has an account");
    }
    return subject;
  }

  async byEmail(email: string) {
    const candidates = await this.service.module.identity.emailIdentities({
      email,
    });
    const passwords = candidates.filter(
      (row) => row.provider === "email_and_password",
    );
    const google = candidates.filter((row) => row.provider === "oauth_google");
    if (passwords.length > 1 || google.length > 1) {
      throw new Error(
        "Conflict error. Sign in with an existing method to resolve this address",
      );
    }
    return { password: passwords[0], google: google[0] };
  }

  async requireOwnedGoogleIdentity(
    subjectId: string | undefined,
    email: string,
  ) {
    if (!subjectId) {
      throw new Error(
        "Authentication error. Sign in with Google before adding a password",
      );
    }
    const { google, password } = await this.byEmail(email);
    if (!google?.account || (await this.owner(google.id)) !== subjectId) {
      throw new Error(
        "Authorization error. Confirm the email of your Google account",
      );
    }
    if (password) {
      throw new Error("Conflict error. Identity already exists");
    }
    return { id: google.id, account: google.account };
  }

  async register(subjectId: string, identityId: string) {
    await this.link(subjectId, identityId);
    await new RegistrationWallet(this.service).execute(subjectId);
  }

  async link(subjectId: string, identityId: string) {
    await this.service.module.subjectsToIdentities.create({
      data: { subjectId, identityId },
    });
  }

  async grantRegistrationRoles(
    subjectId: string,
    requested?: { slug: string }[],
  ) {
    const { role, subjectsToRoles } = this.service.module;
    const available = await role.find({
      params: {
        filters: {
          and: [
            { column: "availableOnRegistration", method: "eq", value: "true" },
            ...(requested?.length
              ? [
                  {
                    column: "slug",
                    method: "inArray" as const,
                    value: requested.map((item) => item.slug),
                  },
                ]
              : []),
          ],
        },
      },
    });
    // Password registration has always required at least one configured role.
    if (requested && !available.length) {
      throw new Error("Not Found error. No roles found");
    }
    const existing = await subjectsToRoles.find({
      params: {
        filters: {
          and: [{ column: "subjectId", method: "eq", value: subjectId }],
        },
      },
    });
    const assigned = new Set(existing.map((row) => row.roleId));
    for (const item of available) {
      if (!assigned.has(item.id)) {
        await subjectsToRoles.create({ data: { subjectId, roleId: item.id } });
      }
    }
    return available;
  }

  withLocks<T>(
    keys: string[],
    subjectId: string | undefined,
    run: () => Promise<T>,
  ) {
    const repository = this.service.repository;
    return repository.withAuthenticationLocks(keys, () => {
      if (subjectId) {
        return repository.withSubjectLock({ subjectId }, run);
      }
      return run();
    });
  }
}
