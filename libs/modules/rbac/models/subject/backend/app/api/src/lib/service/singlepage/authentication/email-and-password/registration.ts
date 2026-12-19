import { z } from "zod";
import type { Service as SubjectService } from "../../index";
import { Service as RegistrationCode } from "../../../startup/authentication/email-and-password/registration-code";
import { Service as Accounts } from "../../../startup/authentication/accounts";

export interface ICodeRequest {
  subjectId?: string;
  data: {
    login: string;
    purpose?: "registration" | "add-password";
    previousChallengeId?: string;
    language?: string;
  };
  roles: { slug: string }[];
}

interface ICompletion extends ICodeRequest {
  emailVerifiedByOperator?: boolean;
  data: ICodeRequest["data"] & {
    password: string;
    challengeId?: string;
    code?: string;
  };
}

export class Service {
  private readonly accounts: Accounts;
  private readonly code: RegistrationCode;

  constructor(readonly service: SubjectService) {
    this.accounts = new Accounts(service);
    this.code = new RegistrationCode(service);
  }

  private async context({ subjectId, data, roles }: ICodeRequest) {
    const email = z.string().trim().email().max(254).safeParse(data.login);
    if (!email.success) {
      throw new Error("Validation error. Enter a valid email address");
    }
    const login = email.data.toLowerCase();
    const purpose = data.purpose ?? "registration";
    let googleAccount: string | undefined;
    if (purpose === "add-password") {
      const google = await this.accounts.requireOwnedGoogleIdentity(
        subjectId,
        login,
      );
      googleAccount = google.account;
    } else if (purpose === "registration") {
      if (subjectId) {
        await this.accounts.visitor(subjectId);
      }
    } else {
      throw new Error("Validation error. Invalid registration purpose");
    }
    return {
      data: { login, purpose },
      roles,
      subjectId,
      googleAccount,
    };
  }

  async request(props: ICodeRequest) {
    const challenge = await this.context(props);
    return this.code.request({
      ...challenge,
      data: {
        ...challenge.data,
        previousChallengeId: props.data.previousChallengeId,
        language: props.data.language,
      },
    });
  }

  async register(props: ICompletion) {
    const { password, challengeId, code } = props.data;
    if (
      typeof password !== "string" ||
      password.length < 8 ||
      Buffer.byteLength(password) > 72
    ) {
      throw new Error(
        "Validation error. Use at least 8 characters and at most 72 bytes for the password",
      );
    }
    const context = await this.context({
      subjectId: props.subjectId,
      roles: props.roles,
      data: { login: props.data.login, purpose: props.data.purpose },
    });
    const emailVerifiedByOperator =
      props.emailVerifiedByOperator === true &&
      context.data.purpose === "registration" &&
      context.subjectId === undefined &&
      challengeId === undefined &&
      code === undefined;
    if (!emailVerifiedByOperator) {
      if (!challengeId || !code) {
        throw new Error(
          "Validation error. Request and enter the email verification code",
        );
      }
      await this.code.verify({
        ...context,
        data: { ...context.data, challengeId, code },
      });
    }
    const { subjectId, googleAccount, roles } = context;
    const email = context.data.login;
    const identity = this.service.module.identity;
    const credentials = await identity.preparePasswordRegistration({
      password,
    });
    const keys = [`email:${email}`];
    if (googleAccount) {
      keys.push(`google:${googleAccount}`);
    }

    return this.accounts.withLocks(keys, subjectId, async () => {
      if (context.data.purpose === "add-password") {
        const google = await this.accounts.requireOwnedGoogleIdentity(
          subjectId,
          email,
        );
        if (!subjectId || !googleAccount || google.account !== googleAccount) {
          throw new Error("Conflict error. Sign in with Google again");
        }
        await identity.updateGoogleSignInIdentity({
          id: google.id,
          account: googleAccount,
          email,
          emailVerified: true,
        });
        const created = await identity.createVerifiedPasswordIdentity({
          email,
          ...credentials,
        });
        await this.accounts.link(subjectId, created.id);
        return subjectId;
      }

      const existing = await this.accounts.byEmail(email);
      if (existing.password) {
        throw new Error("Conflict error. Identity already exists");
      }
      if (existing.google) {
        throw new Error(
          "Conflict error. Sign in with Google and add a password in your account settings",
        );
      }
      const subject = subjectId
        ? await this.accounts.visitor(subjectId)
        : await this.service.create({ data: { name: email } });
      const created = await identity.createVerifiedPasswordIdentity({
        email,
        ...credentials,
        emailVerifiedByOperator,
      });
      await this.accounts.link(subject.id, created.id);
      await this.accounts.grantRegistrationRoles(subject.id, roles);
      return subject.id;
    });
  }
}
