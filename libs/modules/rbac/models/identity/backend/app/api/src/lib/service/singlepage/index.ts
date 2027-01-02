import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/identity/backend/repository/database";
import { RBAC_JWT_SECRET, RBAC_SECRET_KEY } from "@sps/shared-utils";
import bcrypt from "bcrypt";
import { createHmac, randomBytes } from "node:crypto";
import { IModel } from "@sps/rbac/models/identity/sdk/model";
import {
  isBcryptHash,
  isBcryptSalt,
  isUniqueConstraintError,
} from "@sps/backend-utils";

import type { Repository } from "../../repository";

export type IEmailAndPassword = {
  data: {
    type: "authentication" | "login" | "registration";
    login: string;
    password: string;
  };
};

export type IChangePassword = {
  id: string;
  data: {
    password: string;
    newPassword: string;
  };
};

interface IPreparedPassword {
  passwordHash: string;
  salt: string;
}

interface IGoogleEmail {
  account: string;
  email?: string | null;
  emailVerified: boolean;
}

/**
 * Salt for the bcrypt round a sign-in spends when no usable identity answers
 * for the address (issue #310), so an unknown address takes as long as a wrong
 * password. Cost 10 matches the salts registration generates.
 */
const UNKNOWN_IDENTITY_SALT = bcrypt.genSaltSync(10);
const PASSWORD_RESET_LIFETIME_MS = 60 * 60 * 1000;
const EMAIL_EVIDENCE_PROVIDERS = [
  "email_and_password",
  "oauth_google",
] as const;

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (action === "delete" && record.code) {
      await this.repository.clearCode(record.id);
    }
  }

  declare repository: Repository;

  outboundProviderProjection(alias: string) {
    return this.repository.outboundProviderProjection(alias);
  }

  async outboundProvider(
    id: string,
    view: "metadata" | "settings" | "dispatch" = "metadata",
  ) {
    const includeKeyMask = view === "settings";
    const identity = await this.repository.findOutboundProvider(
      id,
      includeKeyMask,
    );
    if (!identity || (view === "dispatch" && !identity.hasCredential)) {
      return;
    }
    return {
      provider: identity.provider,
      ...(includeKeyMask &&
        identity.maskedKey && { maskedKey: identity.maskedKey }),
    };
  }

  // ProviderConnections checks the dispatch binding before requesting this key.
  async credentialForDispatch(id: string) {
    const identity = await this.repository.findOutboundCredential(id);
    if (!identity?.secret) {
      throw new Error("Provider credential unavailable");
    }
    return identity.secret;
  }

  async replaceOutboundCredential(
    id: string,
    secret: string | null,
    provider?: "openai" | "openrouter",
  ) {
    const identity = await this.repository
      .updateOutboundCredential({ id, secret, provider, updatedAt: new Date() })
      .catch(() => {
        throw new Error("Could not update provider credential");
      });
    if (!identity) {
      throw new Error("Not found. Provider identity");
    }
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  async createOutbound(provider: "openai" | "openrouter", secret: string) {
    const identity = await this.repository
      .insert({ usage: "outbound_api", provider, password: secret })
      .catch(() => {
        throw new Error("Could not save provider credential");
      });
    return { id: identity.id };
  }

  private assertGenericWrite(data: Partial<typeof Table.$inferInsert>) {
    if (
      data.usage === "outbound_api" ||
      data.provider === "openai" ||
      data.provider === "openrouter"
    ) {
      throw new Error(
        "Permission error. Set the provider key on the agent Subject",
      );
    }
    if (
      ["password", "salt", "code", "emailVerifiedAt"].some((field) =>
        Object.hasOwn(data, field),
      )
    ) {
      throw new Error(
        "Permission error. Use the Identity credential or verification operation",
      );
    }
  }

  protected override insert(data: Partial<typeof Table.$inferInsert>) {
    this.assertGenericWrite(data);
    return super.insert(data);
  }

  override async findOrCreate(props: {
    data: Partial<typeof Table.$inferInsert>;
  }) {
    this.assertGenericWrite(props.data);
    return super.findOrCreate(props);
  }

  async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }): Promise<(typeof Table)["$inferSelect"] | null> {
    this.assertGenericWrite(props.data);
    const existing = await this.findById({ id: props.id });
    if (!existing) {
      return null;
    }

    if (
      props.data.provider === "email_and_password" &&
      existing.provider !== "email_and_password"
    ) {
      throw new Error(
        "Permission error. Use password registration for this Identity",
      );
    }

    if (
      props.data.email !== undefined ||
      props.data.account !== undefined ||
      props.data.provider !== undefined
    ) {
      return this.writeCredentialRecord(() =>
        this.repository.inTransaction(async () => {
          const current = await this.repository.lockInboundBinding({
            id: props.id,
            email: props.data.email,
          });
          if (!current || current.provider !== existing.provider) {
            return null;
          }

          const bindingChanged =
            (props.data.email !== undefined && !current.emailMatches) ||
            (props.data.account !== undefined &&
              props.data.account !== current.account) ||
            (props.data.provider !== undefined &&
              props.data.provider !== current.provider);
          if (!bindingChanged) {
            return super.update(props);
          }

          const updated = await super.update({
            ...props,
            data: { ...props.data, code: null },
          });
          if (updated && current.emailVerifiedAt) {
            const cleared = await this.repository.updateEmailEvidence(
              updated.id,
              {
                emailVerifiedAt: null,
              },
            );
            if (!cleared) {
              throw new Error(
                "Identity disappeared while clearing email evidence",
              );
            }
          }
          return updated;
        }),
      );
    }
    return super.update(props);
  }

  emailIdentities({ email }: { email: string }) {
    return this.repository.findEmailEvidence({
      email: email.trim().toLowerCase(),
      providers: EMAIL_EVIDENCE_PROVIDERS,
      // One per provider is valid. An extra row proves ambiguous ownership.
      limit: EMAIL_EVIDENCE_PROVIDERS.length + 1,
    });
  }

  async emailIdentityEvidence({ id }: { id: string }) {
    const [identity] = await this.repository.findEmailEvidence({
      id,
      providers: EMAIL_EVIDENCE_PROVIDERS,
      limit: 1,
    });
    return identity ?? null;
  }

  /** Hold the binding through the caller's transaction without reading password material. */
  async lockVerifiedPasswordBinding(props: { id: string; email: string }) {
    const binding = await this.repository.lockInboundBinding(props);
    return Boolean(
      binding?.provider === "email_and_password" &&
      binding.emailMatches &&
      binding.emailVerifiedAt &&
      binding.hasPassword &&
      binding.hasSalt,
    );
  }

  async preparePasswordRegistration({
    password,
  }: {
    password: string;
  }): Promise<IPreparedPassword> {
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);
    return { passwordHash, salt };
  }

  async createVerifiedPasswordIdentity(
    props: { email: string } & IPreparedPassword,
  ): Promise<IModel> {
    if (!isBcryptHash(props.passwordHash) || !isBcryptSalt(props.salt)) {
      throw new Error("Validation error. Invalid password credential data");
    }
    const verifiedAt = new Date();
    return this.insertWithEmailEvidence(
      {
        provider: "email_and_password",
        createdAt: verifiedAt,
        email: props.email.trim().toLowerCase(),
        password: props.passwordHash,
        salt: props.salt,
      },
      verifiedAt,
    );
  }

  async verifyPasswordIdentityEmail(props: {
    id: string;
    currentEmail: string;
    email: string;
  }): Promise<IModel> {
    const currentEmail = props.currentEmail.trim().toLowerCase();
    const email = props.email.trim().toLowerCase();
    const identity = await this.writeCredentialRecord(() =>
      this.repository.inTransaction(async () => {
        const current = await this.repository.lockInboundBinding({
          id: props.id,
          email: currentEmail,
        });
        if (
          !current ||
          current.provider !== "email_and_password" ||
          !current.emailMatches ||
          !current.hasPassword ||
          !current.hasSalt
        ) {
          return null;
        }

        const verifiedAt = new Date();
        return this.repository.updateEmailEvidence(props.id, {
          email,
          emailVerifiedAt: verifiedAt,
          ...(email !== currentEmail ? { code: null } : {}),
          updatedAt: verifiedAt,
        });
      }),
    );
    if (!identity) {
      throw new Error(
        "Conflict error. The Identity email changed during verification",
      );
    }
    return identity;
  }

  createGoogleIdentity(props: IGoogleEmail): Promise<IModel> {
    const email = props.email?.trim().toLowerCase() || null;
    return this.insertWithEmailEvidence(
      { provider: "oauth_google", account: props.account, email },
      email && props.emailVerified ? new Date() : null,
    );
  }

  async updateGoogleSignInIdentity(
    props: IGoogleEmail & { id: string },
  ): Promise<IModel> {
    const email = props.email?.trim().toLowerCase() || null;
    const identity = await this.writeCredentialRecord(() =>
      this.repository.inTransaction(async () => {
        const current = await this.repository.lockInboundBinding({
          id: props.id,
          email,
        });
        if (
          !current ||
          current.provider !== "oauth_google" ||
          current.account !== props.account
        ) {
          return null;
        }

        const updatedAt = new Date();
        let emailVerifiedAt: Date | null = null;
        if (email && props.emailVerified) {
          emailVerifiedAt = updatedAt;
        } else if (email && current.emailMatches) {
          emailVerifiedAt = current.emailVerifiedAt;
        }
        return this.repository.updateEmailEvidence(props.id, {
          email,
          emailVerifiedAt,
          updatedAt,
        });
      }),
    );
    if (!identity) {
      throw new Error(
        "Conflict error. The Google account changed during sign-in",
      );
    }
    return identity;
  }

  private insertWithEmailEvidence(
    input: typeof Table.$inferInsert,
    emailVerifiedAt: Date | null,
  ) {
    return this.writeCredentialRecord(() => {
      const data = this.repository.insertSchema.parse(input);
      return this.repository.insertIdentityWithEmailEvidence({
        ...data,
        emailVerifiedAt,
      });
    });
  }

  private async writeCredentialRecord<T>(
    operation: () => Promise<T>,
  ): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      // Driver details include bound values, which may contain credentials.
      if (isUniqueConstraintError(error)) {
        throw Object.assign(
          new Error("Conflict error. Entity already exists"),
          {
            code: "23505",
          },
        );
      }
      throw new Error("Credential record operation failed");
    }
  }

  private passwordResetDigest(code: string): string {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is required");
    }
    return createHmac("sha256", RBAC_SECRET_KEY)
      .update("rbac.password-reset:")
      .update(code)
      .digest("hex");
  }

  async issuePasswordResetCode(identity: { id: string; email: string }) {
    const credential = await this.repository.findInboundCredential({
      provider: "email_and_password",
      field: "id",
      value: identity.id,
    });
    if (
      !credential?.password ||
      !credential.salt ||
      !isBcryptHash(credential.password) ||
      !isBcryptSalt(credential.salt)
    ) {
      return null;
    }
    const expiresAt = Date.now() + PASSWORD_RESET_LIFETIME_MS;
    const code = `${expiresAt}.${randomBytes(32).toString("base64url")}`;
    const digest = this.passwordResetDigest(code);
    const updated = await this.repository.consumeFirstByField(
      "id",
      identity.id,
      { code: digest },
      {
        and: [
          { column: "email", method: "eq", value: identity.email },
          { column: "provider", method: "eq", value: "email_and_password" },
          { column: "password", method: "eq", value: credential.password },
          { column: "salt", method: "eq", value: credential.salt },
        ],
      },
    );
    if (!updated) {
      return null;
    }
    return code;
  }

  async resetPassword(props: { code: string; password: string }) {
    const invalidCode =
      "Validation error. Invalid or expired password reset link.";
    let storedCode: string;
    if (/^\d{13}\.[A-Za-z0-9_-]{43}$/.test(props.code)) {
      const expiresAt = Number(props.code.split(".")[0]);
      if (expiresAt <= Date.now()) {
        throw new Error(invalidCode);
      }
      storedCode = this.passwordResetDigest(props.code);
    } else if (/^\$2[ab]\$10\$[A-Za-z0-9.]{1,22}$/.test(props.code)) {
      // Honor an unexpired code issued before the permission migration.
      storedCode = props.code;
    } else {
      throw new Error(invalidCode);
    }

    const identity = await this.repository.findInboundCredential({
      provider: "email_and_password",
      field: "code",
      value: storedCode,
    });
    if (
      !identity?.password ||
      !identity.salt ||
      !isBcryptHash(identity.password) ||
      !isBcryptSalt(identity.salt)
    ) {
      throw new Error(invalidCode);
    }

    const salt = await bcrypt.genSalt(10);
    const password = await bcrypt.hash(props.password, salt);
    const updated = await this.repository.consumeFirstByField(
      "id",
      identity.id,
      { password, salt, code: null },
      {
        and: [
          { column: "code", method: "eq", value: storedCode },
          {
            column: "updatedAt",
            method: "gt",
            value: new Date(Date.now() - PASSWORD_RESET_LIFETIME_MS),
          },
          { column: "provider", method: "eq", value: "email_and_password" },
          { column: "password", method: "eq", value: identity.password },
          { column: "salt", method: "eq", value: identity.salt },
        ],
      },
    );
    if (!updated) {
      throw new Error(invalidCode);
    }
  }

  async emailAndPassowrd(props: IEmailAndPassword): Promise<IModel> {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is required");
    }

    if (!RBAC_JWT_SECRET) {
      throw new Error(
        "Configuration error. RBAC_JWT_SECRET is not defined in the service",
      );
    }

    if (props.data.type === "registration") {
      throw new Error(
        "Validation error. Request a registration code to create a password",
      );
    }

    const identity = await this.repository.findInboundCredential({
      provider: "email_and_password",
      field: "email",
      value: props.data.login.trim().toLowerCase(),
    });

    /**
     * One answer for an unknown address, an identity without a salt and a
     * wrong password (issue #310): the same error from one statement, after
     * one bcrypt round on every path, so neither the message nor the time
     * tells a caller whether the address has an account.
     */
    const saltedPassword = await bcrypt.hash(
      props.data.password,
      identity?.salt || UNKNOWN_IDENTITY_SALT,
    );

    if (!identity?.salt || saltedPassword !== identity.password) {
      throw new Error("Authentication error. Invalid credentials");
    }

    if (identity.code) {
      await this.repository.consumeFirstByField(
        "id",
        identity.id,
        { code: null },
        { and: [{ column: "code", method: "eq", value: identity.code }] },
      );
    }

    const { password, salt, code, ...profile } = identity;
    return profile;
  }

  async changePassword(props: IChangePassword): Promise<IModel> {
    if (!RBAC_SECRET_KEY) {
      throw new Error("Configuration error. RBAC_SECRET_KEY is required");
    }

    if (!RBAC_JWT_SECRET) {
      throw new Error(
        "Configuration error. RBAC_JWT_SECRET is not defined in the service",
      );
    }

    const identity = await this.repository.findInboundCredential({
      provider: "email_and_password",
      field: "id",
      value: props.id,
    });

    if (!identity) {
      throw new Error("Not Found error. Identity not found");
    }

    if (
      !identity.salt ||
      !isBcryptSalt(identity.salt) ||
      !isBcryptHash(identity.password)
    ) {
      throw new Error("Not Found error. No salt found for this identity");
    }

    const saltedPassword = await bcrypt.hash(
      props.data.password,
      identity.salt,
    );

    if (saltedPassword !== identity.password) {
      throw new Error("Validation error. Invalid credentials");
    }

    const salt = await bcrypt.genSalt(10);
    const updatedIdentity = await this.repository.consumeFirstByField(
      "id",
      identity.id,
      {
        password: await bcrypt.hash(props.data.newPassword, salt),
        salt,
        code: null,
      },
      { and: [{ column: "password", method: "eq", value: identity.password }] },
    );

    if (!updatedIdentity) {
      throw new Error(
        "Conflict error. The password changed during this request",
      );
    }
    return updatedIdentity;
  }
}
