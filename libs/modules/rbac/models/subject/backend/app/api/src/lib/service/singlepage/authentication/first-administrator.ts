import type { Service as SubjectService } from "../index";
import { Service as Accounts } from "../../startup/authentication/accounts";
import {
  assertRegistrationPassword,
  registrationEmail,
  RegistrationCredentialError,
} from "./email-and-password/utils";

// UUIDv5 of https://singlepagestartup.com/rbac/first-administrator.
export const firstAdministratorOperationId =
  "9bebcdf9-c5b9-500a-ba15-99390084bd78";
export const firstAdministratorOperationType = "first-administrator";

export class FirstAdministratorError extends Error {}

export interface IExecuteProps {
  email: string;
  password: string;
}

export type IResult = "created" | "already-initialized";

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
      [`operation:${firstAdministratorOperationId}`, `email:${login}`],
      undefined,
      async () => {
        const { action, identity, subjectsToRoles } = this.service.module;
        if (
          await action.findOperation({
            id: firstAdministratorOperationId,
            type: firstAdministratorOperationType,
          })
        ) {
          return "already-initialized";
        }

        const adminRoleId = await this.prepare();
        const credentials = await identity.preparePasswordRegistration({
          password,
        });
        const subject = await this.service.create({ data: { name: login } });
        const createdIdentity = await identity.createVerifiedPasswordIdentity({
          email: login,
          ...credentials,
        });
        await this.accounts.link(subject.id, createdIdentity.id);
        const registrationRoles = await this.grantRegistrationRoles(subject.id);
        const roleIds = registrationRoles.map((role) => role.id);
        if (!roleIds.includes(adminRoleId)) {
          await subjectsToRoles.create({
            data: { subjectId: subject.id, roleId: adminRoleId },
          });
        }
        const { profile, role } =
          await this.service.socialModuleProfileOwnershipEnsure({
            subjectId: subject.id,
          });
        if (profile.variant !== "default") {
          throw new FirstAdministratorError(
            "Conflict error. The first administrator's personal profile could not be verified",
          );
        }
        await this.verify({
          subjectId: subject.id,
          identityId: createdIdentity.id,
          roleIds: [...new Set([...roleIds, adminRoleId, role.id])],
          profileId: profile.id,
        });
        await action.createOperation({
          id: firstAdministratorOperationId,
          payload: { type: firstAdministratorOperationType },
        });
        return "created";
      },
    );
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

  private async prepare() {
    const { role, subjectsToRoles } = this.service.module;
    if (await this.service.repository.hasExistingSubjectsOrIdentities()) {
      throw new FirstAdministratorError(
        "Conflict error. First administrator requires an empty Subject and Identity installation",
      );
    }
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
    const adminRole = admins[0];
    const assignments = await subjectsToRoles.find({
      params: {
        filters: {
          and: [{ column: "roleId", method: "eq", value: adminRole.id }],
        },
        limit: 1,
      },
    });
    if (assignments.length) {
      throw new FirstAdministratorError(
        "Conflict error. The admin role is already assigned",
      );
    }
    return adminRole.id;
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
        "Conflict error. The first administrator's Identity link could not be verified",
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
          "Conflict error. The first administrator's role assignment could not be verified",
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
        "Conflict error. The first administrator's profile link could not be verified",
      );
    }
  }
}
