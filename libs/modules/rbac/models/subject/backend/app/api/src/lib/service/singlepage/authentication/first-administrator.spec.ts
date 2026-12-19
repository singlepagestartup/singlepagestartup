/**
 * BDD Suite: First administrator eligibility.
 * Given seeded roles and the current installation state,
 * When the installer supplies credentials,
 * Then only a new installation can receive its first administrator.
 */
import {
  Service,
  FirstAdministratorError,
  firstAdministratorOperationId,
  firstAdministratorOperationType,
} from "./first-administrator";
import type { Service as SubjectService } from "../index";

function fixture() {
  const administrator = {
    id: "admin-role",
    slug: "admin",
    availableOnRegistration: false,
  };
  const registrationRole = {
    id: "registration-role",
    slug: "project-registration",
    availableOnRegistration: true,
  };
  const ownerRole = { id: "owner-role" };
  const profile = { id: "personal-profile", variant: "default" };
  const identityLink = { subjectId: "new-subject", identityId: "new-identity" };
  const grants: { subjectId: string; roleId: string }[] = [];
  const service = {
    repository: {
      withAuthenticationLocks: jest.fn(
        async (_keys: string[], run: () => Promise<unknown>) => run(),
      ),
      hasExistingSubjectsOrIdentities: jest.fn(async () => false),
    },
    create: jest.fn(async (_props: unknown) => ({ id: "new-subject" })),
    socialModuleProfileOwnershipEnsure: jest.fn(
      async ({ subjectId }: { subjectId: string }) => {
        grants.push({ subjectId, roleId: ownerRole.id });
        return { role: ownerRole, profile, permissions: [] };
      },
    ),
    module: {
      action: {
        findOperation: jest.fn(
          async (_input: unknown): Promise<unknown> => undefined,
        ),
        createOperation: jest.fn(async (_input: unknown) => ({})),
      },
      identity: {
        preparePasswordRegistration: jest.fn(async (_input: unknown) => ({
          passwordHash: "hash",
          salt: "salt",
        })),
        createVerifiedPasswordIdentity: jest.fn(async (_input: unknown) => ({
          id: "new-identity",
        })),
      },
      role: {
        find: jest.fn(
          async (props: {
            params: { filters: { and: { column: string; value: string }[] } };
          }) => {
            return props.params.filters.and[0].column === "slug"
              ? [administrator]
              : [registrationRole];
          },
        ),
      },
      subjectsToIdentities: {
        find: jest.fn(async () => [identityLink]),
        create: jest.fn(async (_props: unknown) => identityLink),
      },
      subjectsToRoles: {
        find: jest.fn(
          async (props: {
            params: {
              filters: {
                and: { column: "subjectId" | "roleId"; value: string }[];
              };
            };
          }) => {
            const { column, value } = props.params.filters.and[0];
            return grants.filter((grant) => grant[column] === value);
          },
        ),
        create: jest.fn(
          async ({ data }: { data: { subjectId: string; roleId: string } }) => {
            grants.push(data);
            return data;
          },
        ),
      },
      subjectsToSocialModuleProfiles: {
        find: jest.fn(async () => [
          {
            subjectId: "new-subject",
            socialModuleProfileId: profile.id,
            variant: "default",
          },
        ]),
      },
    },
  };

  return {
    operation: new Service(service as unknown as SubjectService),
    service,
    administrator,
    registrationRole,
    grants,
  };
}

const input = { email: " Setup@Example.test ", password: "valid-password" };

describe("Given a database that has been seeded", () => {
  it("creates a sign-in account, assigns registration and admin roles, and marks completion", async () => {
    const { operation, service, grants } = fixture();
    const result = await operation.execute(input);

    expect(result).toBe("created");
    expect(service.repository.withAuthenticationLocks).toHaveBeenCalledWith(
      [
        `operation:${firstAdministratorOperationId}`,
        "email:setup@example.test",
      ],
      expect.any(Function),
    );
    expect(
      service.module.identity.preparePasswordRegistration,
    ).toHaveBeenCalledWith({ password: input.password });
    expect(
      service.module.identity.createVerifiedPasswordIdentity,
    ).toHaveBeenCalledWith({
      email: "setup@example.test",
      passwordHash: "hash",
      salt: "salt",
    });
    expect(service.module.subjectsToIdentities.create).toHaveBeenCalledWith({
      data: { subjectId: "new-subject", identityId: "new-identity" },
    });
    expect(service.socialModuleProfileOwnershipEnsure).toHaveBeenCalledWith({
      subjectId: "new-subject",
    });
    expect(grants).toEqual([
      { subjectId: "new-subject", roleId: "registration-role" },
      { subjectId: "new-subject", roleId: "admin-role" },
      { subjectId: "new-subject", roleId: "owner-role" },
    ]);
    expect(service.module.action.createOperation).toHaveBeenCalledWith({
      id: firstAdministratorOperationId,
      payload: { type: firstAdministratorOperationType },
    });
  });

  it("leaves an initialized installation alone with different credentials", async () => {
    const { operation, service } = fixture();
    service.module.action.findOperation.mockResolvedValue({
      id: firstAdministratorOperationId,
    });

    await expect(
      operation.execute({
        email: "different@example.test",
        password: "different-password",
      }),
    ).resolves.toBe("already-initialized");
    expect(
      service.repository.hasExistingSubjectsOrIdentities,
    ).not.toHaveBeenCalled();
    expect(
      service.module.identity.preparePasswordRegistration,
    ).not.toHaveBeenCalled();
    expect(service.create).not.toHaveBeenCalled();
    expect(service.module.subjectsToRoles.create).not.toHaveBeenCalled();
    expect(service.socialModuleProfileOwnershipEnsure).not.toHaveBeenCalled();
    expect(service.module.action.createOperation).not.toHaveBeenCalled();
  });

  it("keeps exactly one admin grant if the project grants admin on registration", async () => {
    const { operation, service, administrator, registrationRole, grants } =
      fixture();
    const availableAdmin = { ...administrator, availableOnRegistration: true };
    service.module.role.find
      .mockResolvedValueOnce([availableAdmin])
      .mockResolvedValueOnce([availableAdmin, registrationRole]);

    await expect(operation.execute(input)).resolves.toBe("created");
    expect(
      grants.filter((grant) => grant.roleId === administrator.id),
    ).toHaveLength(1);
  });

  it("refuses an installation with account records but no completion marker", async () => {
    const { operation, service } = fixture();
    service.repository.hasExistingSubjectsOrIdentities.mockResolvedValue(true);

    await expect(operation.execute(input)).rejects.toThrow(
      "empty Subject and Identity",
    );
    expect(service.create).not.toHaveBeenCalled();
    expect(service.module.subjectsToRoles.create).not.toHaveBeenCalled();
    expect(service.module.action.createOperation).not.toHaveBeenCalled();
  });

  it("refuses to create an account when the required seeded roles are absent", async () => {
    const { operation, service, administrator } = fixture();
    service.module.role.find
      .mockResolvedValueOnce([administrator])
      .mockResolvedValueOnce([]);

    await expect(operation.execute(input)).rejects.toThrow("No roles found");
    expect(service.module.action.createOperation).not.toHaveBeenCalled();
  });

  it("refuses a missing or ambiguous admin role", async () => {
    const { operation, service } = fixture();
    service.module.role.find.mockResolvedValueOnce([]);

    await expect(operation.execute(input)).rejects.toThrow(
      "Exactly one admin role",
    );
    expect(service.create).not.toHaveBeenCalled();
    expect(service.module.action.createOperation).not.toHaveBeenCalled();
  });

  it("refuses an existing admin assignment before provisioning an account", async () => {
    const { operation, service, administrator, grants } = fixture();
    grants.push({ subjectId: "existing-subject", roleId: administrator.id });

    await expect(operation.execute(input)).rejects.toBeInstanceOf(
      FirstAdministratorError,
    );
    expect(service.create).not.toHaveBeenCalled();
    expect(service.module.action.createOperation).not.toHaveBeenCalled();
  });

  it("does not write the marker when account provisioning fails", async () => {
    const { operation, service } = fixture();
    service.socialModuleProfileOwnershipEnsure.mockRejectedValueOnce(
      new Error("Profile unavailable"),
    );

    await expect(operation.execute(input)).rejects.toThrow(
      "Profile unavailable",
    );
    expect(service.module.action.createOperation).not.toHaveBeenCalled();
  });
});

describe("Given invalid bootstrap credentials", () => {
  it.each([
    { email: "not-an-email", password: input.password },
    { email: "admin@example.com", password: input.password },
    { email: input.email, password: "short" },
    { email: input.email, password: "Ж".repeat(37) },
  ])("rejects before opening a database operation", async (invalid) => {
    const { operation, service } = fixture();

    await expect(operation.execute(invalid)).rejects.toBeInstanceOf(
      FirstAdministratorError,
    );
    expect(service.repository.withAuthenticationLocks).not.toHaveBeenCalled();
    expect(service.create).not.toHaveBeenCalled();
  });
});
