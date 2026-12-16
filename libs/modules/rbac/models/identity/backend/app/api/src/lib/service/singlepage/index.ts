import { createModules } from "@sps/rbac/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/models/identity/backend/repository/database";
import { RBAC_JWT_SECRET, RBAC_SECRET_KEY } from "@sps/shared-utils";
import bcrypt from "bcrypt";
import { createHmac, randomBytes } from "node:crypto";
import { IModel } from "@sps/rbac/models/identity/sdk/model";
import { isBcryptHash, isBcryptSalt } from "@sps/backend-utils";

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

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;

  outboundProvider(id: string, requireCredential = false) {
    return this.repository.outboundProvider(id, requireCredential);
  }

  credentialForDispatch(id: string) {
    return this.repository.credentialForDispatch(id);
  }

  replaceOutboundCredential(id: string, secret: string | null) {
    return this.repository.replaceOutboundCredential(id, secret);
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  createOutbound(provider: "openai" | "openrouter", secret: string) {
    return this.repository.createOutbound(provider, secret);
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
      return this.repository.updateIdentityBinding({
        ...props,
        expectedProvider: existing.provider,
      });
    }
    return super.update(props);
  }

  emailIdentities({ email }: { email: string }) {
    return this.repository.emailIdentities({
      email: email.trim().toLowerCase(),
    });
  }

  emailIdentityEvidence(props: { id: string }) {
    return this.repository.emailIdentityEvidence(props);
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
    return this.repository.createEmailIdentity({
      data: {
        provider: "email_and_password",
        email: props.email.trim().toLowerCase(),
        password: props.passwordHash,
        salt: props.salt,
      },
      emailVerifiedAt: new Date(),
    });
  }

  async verifyPasswordIdentityEmail(props: {
    id: string;
    currentEmail: string;
    email: string;
  }): Promise<IModel> {
    const identity = await this.repository.setVerifiedPasswordEmail({
      id: props.id,
      currentEmail: props.currentEmail.trim().toLowerCase(),
      email: props.email.trim().toLowerCase(),
      verifiedAt: new Date(),
    });
    if (!identity) {
      throw new Error(
        "Conflict error. The Identity email changed during verification",
      );
    }
    return identity;
  }

  createGoogleIdentity(props: IGoogleEmail): Promise<IModel> {
    const email = props.email?.trim().toLowerCase() || null;
    return this.repository.createEmailIdentity({
      data: { provider: "oauth_google", account: props.account, email },
      emailVerifiedAt: email && props.emailVerified ? new Date() : null,
    });
  }

  async updateGoogleSignInIdentity(
    props: IGoogleEmail & { id: string },
  ): Promise<IModel> {
    const email = props.email?.trim().toLowerCase() || null;
    const identity = await this.repository.setGoogleSignInEmail({
      id: props.id,
      account: props.account,
      email,
      verifiedAt: email && props.emailVerified ? new Date() : null,
    });
    if (!identity) {
      throw new Error(
        "Conflict error. The Google account changed during sign-in",
      );
    }
    return identity;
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
    const credential = await this.repository.passwordIdentity(
      "id",
      identity.id,
    );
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

    const identity = await this.repository.passwordResetIdentity(storedCode);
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

    const identity = await this.repository.passwordIdentity(
      "email",
      props.data.login.trim().toLowerCase(),
    );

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

    const { password, salt, code, emailVerifiedAt, ...profile } = identity;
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

    const identity = await this.repository.passwordIdentity("id", props.id);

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
