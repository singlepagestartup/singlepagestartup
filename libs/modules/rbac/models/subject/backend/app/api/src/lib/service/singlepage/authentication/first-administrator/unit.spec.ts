/**
 * BDD Suite: Reconcile the configured administrator by password email.
 * Given seeded roles and a potentially incomplete account,
 * When the installation supplies an email and initial password,
 * Then only missing records are created and existing credentials stay intact.
 */
import { Service, FirstAdministratorError } from "./index";
import type { Service as SubjectService } from "../../index";

interface IIdentity {
  id: string;
  provider: string;
}

interface ILink {
  subjectId: string;
  identityId: string;
}

interface IGrant {
  subjectId: string;
  roleId: string;
}

const input = { email: " Setup@Example.test ", password: "valid-password" };
const existing = { id: "password", provider: "email_and_password" };
const google = { id: "google", provider: "oauth_google" };

function fixture(identities: IIdentity[] = [], links: ILink[] = []) {
  const admin = { id: "admin" };
  const user = { id: "user" };
  const owner = { id: "profile-owner" };
  const grants: IGrant[] = [];
  const service = {
    repository: {
      withWalletLocks: async (_keys: string[], run: () => Promise<unknown>) =>
        run(),
      withAuthenticationLocks: jest.fn(
        async (_keys: string[], run: () => Promise<unknown>) => run(),
      ),
      withSubjectLock: jest.fn(
        async (_scope: unknown, run: () => Promise<unknown>) => run(),
      ),
    },
    create: jest.fn(async () => ({ id: "new-subject" })),
    socialModuleProfileOwnershipEnsure: jest.fn(
      async ({ subjectId }: { subjectId: string }) => {
        if (
          !grants.some(
            (g) => g.subjectId === subjectId && g.roleId === owner.id,
          )
        ) {
          grants.push({ subjectId, roleId: owner.id });
        }
        return { role: owner, profile: { id: "profile", variant: "default" } };
      },
    ),
    modules: {
      billing: { currency: { find: async () => [] } },
      ecommerce: {
        storesToProducts: { bank: { servicingStoreIds: async () => [] } },
      },
    },
    module: {
      subjectsToBillingModuleWallets: {
        accessible: async () => [],
        ensureDefaultWallet: async () => "wallet",
      },
      identity: {
        emailIdentities: jest.fn(async () => identities),
        lockVerifiedPasswordBinding: jest.fn(async () => true),
        preparePasswordRegistration: jest.fn(async () => ({
          passwordHash: "hash",
          salt: "salt",
        })),
        createVerifiedPasswordIdentity: jest.fn(async () => ({
          id: "new-identity",
        })),
      },
      role: {
        find: jest.fn(
          async (props: {
            params: { filters: { and: { column: string }[] } };
          }) =>
            props.params.filters.and[0].column === "slug" ? [admin] : [user],
        ),
      },
      subjectsToIdentities: {
        find: jest.fn(
          async ({
            params,
          }: {
            params: { filters: { and: { value: string }[] } };
          }) =>
            links.filter(
              (link) => link.identityId === params.filters.and[0].value,
            ),
        ),
        create: jest.fn(async ({ data }: { data: ILink }) => {
          links.push(data);
          return data;
        }),
      },
      subjectsToRoles: {
        find: jest.fn(
          async ({
            params,
          }: {
            params: {
              filters: { and: { column: keyof IGrant; value: string }[] };
            };
          }) =>
            grants.filter((grant) =>
              params.filters.and.every(
                ({ column, value }) => grant[column] === value,
              ),
            ),
        ),
        create: jest.fn(async ({ data }: { data: IGrant }) => {
          grants.push(data);
          return data;
        }),
      },
      subjectsToSocialModuleProfiles: {
        find: jest.fn(async () => [{ id: "profile-link" }]),
      },
    },
  };
  return {
    operation: new Service(service as unknown as SubjectService),
    service,
    grants,
    links,
    admin,
    user,
  };
}

describe("Given a configured administrator", () => {
  it("creates the password Identity, Subject, profile and grants even when another admin exists", async () => {
    const { operation, service, grants, links } = fixture();
    grants.push({ subjectId: "unrelated", roleId: "admin" });
    await expect(operation.execute(input)).resolves.toBe("created");
    expect(service.repository.withAuthenticationLocks).toHaveBeenCalledWith(
      ["email:setup@example.test"],
      expect.any(Function),
    );
    expect(service.module.identity.emailIdentities).toHaveBeenCalledWith({
      email: "setup@example.test",
    });
    expect(
      service.module.identity.createVerifiedPasswordIdentity,
    ).toHaveBeenCalledWith({
      email: "setup@example.test",
      passwordHash: "hash",
      salt: "salt",
    });
    expect(links).toEqual([
      { subjectId: "new-subject", identityId: "new-identity" },
    ]);
    expect(grants).toEqual([
      { subjectId: "unrelated", roleId: "admin" },
      { subjectId: "new-subject", roleId: "user" },
      { subjectId: "new-subject", roleId: "admin" },
      { subjectId: "new-subject", roleId: "profile-owner" },
    ]);
  });
  it("repairs only the missing role and leaves an existing password intact on every run", async () => {
    const { operation, service, grants, links } = fixture(
      [existing],
      [{ identityId: existing.id, subjectId: "owner" }],
    );
    grants.push(
      { subjectId: "owner", roleId: "user" },
      { subjectId: "owner", roleId: "profile-owner" },
    );
    await expect(operation.execute(input)).resolves.toBe("reconciled");
    await operation.execute({ ...input, password: "a-different-password" });
    expect(service.module.subjectsToRoles.create).toHaveBeenCalledTimes(1);
    expect(grants.at(-1)).toEqual({ subjectId: "owner", roleId: "admin" });
    expect(
      service.module.identity.preparePasswordRegistration,
    ).not.toHaveBeenCalled();
    expect(
      service.module.identity.createVerifiedPasswordIdentity,
    ).not.toHaveBeenCalled();
    expect(service.create).not.toHaveBeenCalled();
    expect(links).toHaveLength(1);
  });
  it("attaches a detached verified Identity to a new Subject without guessing its old owner", async () => {
    const { operation, service, grants, links } = fixture([existing]);
    grants.push({ subjectId: "orphan", roleId: "admin" });
    await operation.execute(input);
    expect(links).toEqual([
      { identityId: existing.id, subjectId: "new-subject" },
    ]);
    expect(
      grants.filter((g) => g.roleId === "admin").map((g) => g.subjectId),
    ).toEqual(["orphan", "new-subject"]);
    expect(
      service.module.identity.preparePasswordRegistration,
    ).not.toHaveBeenCalled();
  });
  it("does not grant admin twice when it is also a registration role", async () => {
    const { operation, service, admin, user, grants } = fixture();
    service.module.role.find
      .mockResolvedValueOnce([admin])
      .mockResolvedValueOnce([admin, user]);
    await operation.execute(input);
    expect(grants.filter((g) => g.roleId === admin.id)).toHaveLength(1);
  });
  it("refuses an unverified, incomplete or changed credential without granting access", async () => {
    const { operation, service, grants } = fixture([existing]);
    service.module.identity.lockVerifiedPasswordBinding.mockResolvedValue(
      false,
    );
    await expect(operation.execute(input)).rejects.toThrow("verified email");
    expect(service.create).not.toHaveBeenCalled();
    expect(grants).toEqual([]);
  });
  it("accepts a second sign-in method only when it has the same owner", async () => {
    const { operation, links, grants } = fixture(
      [existing, google],
      [
        { identityId: existing.id, subjectId: "same" },
        { identityId: google.id, subjectId: "other" },
      ],
    );
    await expect(operation.execute(input)).rejects.toThrow("Google");
    expect(grants).toEqual([]);
    links[1].subjectId = "same";
    await operation.execute(input);
    expect(grants).toContainEqual({ subjectId: "same", roleId: "admin" });
  });
  it("never adds a password just because a Google login matches", async () => {
    const { operation, service } = fixture([google]);
    await expect(operation.execute(input)).rejects.toThrow("Google");
    expect(
      service.module.identity.createVerifiedPasswordIdentity,
    ).not.toHaveBeenCalled();
  });
  it("refuses duplicate identities and conflicting links", async () => {
    const duplicate = fixture([existing, { ...existing, id: "second" }]);
    await expect(duplicate.operation.execute(input)).rejects.toThrow(
      "Conflict",
    );
    const ambiguous = fixture(
      [existing],
      [
        { identityId: existing.id, subjectId: "one" },
        { identityId: existing.id, subjectId: "two" },
      ],
    );
    await expect(ambiguous.operation.execute(input)).rejects.toThrow(
      "Multiple accounts",
    );
    expect(ambiguous.grants).toEqual([]);
  });
  it("requires a unique admin role and the configured registration roles", async () => {
    const { operation, service, admin } = fixture();
    for (const rows of [[], [admin, admin]]) {
      service.module.role.find.mockResolvedValueOnce(rows);
      await expect(operation.execute(input)).rejects.toThrow(
        "Exactly one admin",
      );
    }
    service.module.role.find
      .mockResolvedValueOnce([admin])
      .mockResolvedValueOnce([]);
    await expect(operation.execute(input)).rejects.toThrow("No roles found");
  });
  it.each([
    { email: "not-an-email", password: input.password },
    { email: "admin@example.com", password: input.password },
    { email: input.email, password: "short" },
    { email: input.email, password: "Ж".repeat(37) },
  ])(
    "rejects invalid credentials before opening a database operation",
    async (invalid) => {
      const { operation, service } = fixture();
      await expect(operation.execute(invalid)).rejects.toBeInstanceOf(
        FirstAdministratorError,
      );
      expect(service.repository.withAuthenticationLocks).not.toHaveBeenCalled();
    },
  );
});
