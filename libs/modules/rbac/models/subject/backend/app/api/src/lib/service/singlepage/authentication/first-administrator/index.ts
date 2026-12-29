import type { Service as SubjectService } from "../../index";
import { Service as Accounts } from "../../../startup/authentication/accounts";
import {
  assertRegistrationPassword,
  registrationEmail,
  RegistrationCredentialError,
} from "../email-and-password/utils";

export class FirstAdministratorError extends Error {}

export interface IExecuteProps {
  email: string;
  password: string;
}

export type IResult = "created" | "reconciled";

interface IVerifyProps {
  subjectId: string;
  identityId: string;
  roleIds: string[];
  profileId: string;
}

export class Service {
  private readonly accounts: Accounts;

  constructor(readonly service: SubjectService) {
    this.accounts = new Accounts(service);
  }

  async execute({ email, password }: IExecuteProps): Promise<IResult> {
    const login = this.validateCredentials({ email, password });
    return this.accounts.withLocks<IResult>(
      [`email:${login}`],
      undefined,
      async () => {
        const adminRoleId = await this.adminRoleId();
        const { identity } = this.service.module;
        const { password: existing, google } =
          await this.accounts.byEmail(login);
        const owner = existing && (await this.accounts.owner(existing.id));

        // Never infer that two different sign-in methods belong to one person.
        if (
          google &&
          (!owner || (await this.accounts.owner(google.id)) !== owner)
        ) {
          throw new FirstAdministratorError(
            "Conflict error. Resolve the Google sign-in method before assigning administrator access",
          );
        }
        if (
          existing &&
          !(await identity.lockVerifiedPasswordBinding({
            id: existing.id,
            email: login,
          }))
        ) {
          throw new FirstAdministratorError(
            "Conflict error. The existing password Identity must have a verified email and a complete credential",
          );
        }
        const credential =
          existing ??
          (await identity.createVerifiedPasswordIdentity({
            email: login,
            ...(await identity.preparePasswordRegistration({ password })),
          }));
        // A detached Identity carries no trustworthy reference to its former Subject.
        const subjectId =
          owner ?? (await this.service.create({ data: { name: login } })).id;
        await this.service.repository.withSubjectLock(
          { subjectId },
          async () => {
            if (!owner) {
              await this.accounts.register(subjectId, credential.id);
            }
            await this.ensureAccess(subjectId, credential.id, adminRoleId);
          },
        );
        return existing ? "reconciled" : "created";
      },
    );
  }

  private async ensureAccess(
    subjectId: string,
    identityId: string,
    adminRoleId: string,
  ) {
    const registrationRoles = await this.grantRegistrationRoles(subjectId);
    const roleIds = registrationRoles.map((role) => role.id);
    const { subjectsToRoles } = this.service.module;
    if (!roleIds.includes(adminRoleId)) {
      const grants = await subjectsToRoles.find({
        params: {
          filters: {
            and: [
              { column: "subjectId", method: "eq", value: subjectId },
              { column: "roleId", method: "eq", value: adminRoleId },
            ],
          },
          limit: 1,
        },
      });
      if (!grants.length) {
        await subjectsToRoles.create({
          data: { subjectId, roleId: adminRoleId },
        });
      }
    }
    const { profile, role } =
      await this.service.socialModuleProfileOwnershipEnsure({ subjectId });
    if (!profile)
      throw new Error(
        "Conflict error. Multiple personal profiles for this Subject",
      );
    await this.verify({
      subjectId,
      identityId,
      roleIds: [...new Set([...roleIds, adminRoleId, role.id])],
      profileId: profile.id,
    });
  }

  private validateCredentials({ email, password }: IExecuteProps) {
    let login: string;
    try {
      login = registrationEmail(email);
      assertRegistrationPassword(password);
    } catch (error) {
      if (error instanceof RegistrationCredentialError) {
        throw new FirstAdministratorError(error.message);
      }
      throw error;
    }
    if (login === "admin@example.com") {
      throw new FirstAdministratorError(
        "Validation error. Set a non-placeholder administrator email",
      );
    }
    return login;
  }

  private async adminRoleId() {
    const { role } = this.service.module;
    const admins = await role.find({
      params: {
        filters: { and: [{ column: "slug", method: "eq", value: "admin" }] },
        limit: 2,
      },
    });
    if (admins.length !== 1) {
      throw new FirstAdministratorError(
        "Configuration error. Exactly one admin role is required",
      );
    }
    return admins[0].id;
  }

  private async grantRegistrationRoles(subjectId: string) {
    try {
      return await this.accounts.grantRegistrationRoles(subjectId, []);
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === "Not Found error. No roles found"
      ) {
        throw new FirstAdministratorError(error.message);
      }
      throw error;
    }
  }

  private async verify({
    subjectId,
    identityId,
    roleIds,
    profileId,
  }: IVerifyProps) {
    const { subjectsToRoles, subjectsToSocialModuleProfiles } =
      this.service.module;
    const owner = await this.accounts.owner(identityId);
    if (owner !== subjectId) {
      throw new FirstAdministratorError(
        "Conflict error. The configured administrator's Identity link could not be verified",
      );
    }
    const grants = await subjectsToRoles.find({
      params: {
        filters: {
          and: [{ column: "subjectId", method: "eq", value: subjectId }],
        },
      },
    });
    for (const roleId of roleIds) {
      if (grants.filter((grant) => grant.roleId === roleId).length !== 1) {
        throw new FirstAdministratorError(
          "Conflict error. The configured administrator's role assignment could not be verified",
        );
      }
    }
    const links = await subjectsToSocialModuleProfiles.find({
      params: {
        filters: {
          and: [
            { column: "subjectId", method: "eq", value: subjectId },
            { column: "socialModuleProfileId", method: "eq", value: profileId },
            { column: "variant", method: "eq", value: "default" },
          ],
        },
        limit: 2,
      },
    });
    if (links.length !== 1) {
      throw new FirstAdministratorError(
        "Conflict error. The configured administrator's profile link could not be verified",
      );
    }
  }
}
