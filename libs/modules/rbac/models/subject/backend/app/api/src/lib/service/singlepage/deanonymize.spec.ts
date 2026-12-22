/**
 * BDD Suite: subject deanonymization by checkout email.
 *
 * Given: checkout turns an anonymous subject into a contactable subject.
 * When: the email is already used by another subject or by the current one.
 * Then: contact identities remain subject-scoped and are reused only locally.
 */

const mockIdentityCreate = jest.fn();
const mockSubjectsToIdentitiesCreate = jest.fn();

jest.mock("@sps/shared-utils", () => ({
  RBAC_SECRET_KEY: "test-rbac-secret",
}));

jest.mock("@sps/rbac/models/identity/sdk/server", () => ({
  api: {
    create: (...args: unknown[]) => mockIdentityCreate(...args),
  },
}));

jest.mock("@sps/rbac/relations/subjects-to-identities/sdk/server", () => ({
  api: {
    create: (...args: unknown[]) => mockSubjectsToIdentitiesCreate(...args),
  },
}));

import { Service } from "./deanonymize";

describe("Given: a checkout email belongs to a subject", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIdentityCreate.mockResolvedValue({
      id: "identity-created",
      email: "same@example.com",
      provider: "email",
    });
    mockSubjectsToIdentitiesCreate.mockResolvedValue({
      id: "subject-identity-created",
    });
  });

  /**
   * BDD Scenario: another subject already uses the same checkout email.
   *
   * Given: the current subject has no identity links.
   * When: deanonymization receives an email used elsewhere.
   * Then: a new plain-email identity is created and linked only to the
   * current subject.
   */
  it("When: subject has no identities Then: creates a subject-scoped contact identity", async () => {
    const contacts = [
      {
        id: "identity-other-subject",
        email: "same@example.com",
        provider: "email",
      },
    ];
    const owners = [{ subjectId: "another", identityId: contacts[0].id }];
    const service = new Service({
      findById: jest.fn().mockResolvedValue({ id: "subject-current" }),
      identity: { find: async () => contacts } as never,
      subjectsToIdentities: {
        find: async () =>
          owners.filter((owner) => owner.subjectId === "subject-current"),
      } as never,
    });
    const authorize = (options: { headers: Record<string, string> }) => {
      if (options.headers["X-RBAC-SECRET-KEY"] !== "test-rbac-secret")
        throw new Error("Identity write denied");
    };
    mockIdentityCreate.mockImplementation(async ({ data, options }) => {
      authorize(options);
      const contact = { ...data, id: "identity-created" };
      contacts.push(contact);
      return contact;
    });
    mockSubjectsToIdentitiesCreate.mockImplementationOnce(
      async ({ data, options }) => {
        authorize(options);
        owners.push(data);
        return { ...data, id: "new-link" };
      },
    );
    const buyer = await service.execute({
      id: "subject-current",
      email: "same@example.com",
    });
    expect(buyer.id).toBe("subject-current");
    expect(contacts).toEqual([
      {
        id: "identity-other-subject",
        email: "same@example.com",
        provider: "email",
      },
      { id: "identity-created", email: "same@example.com", provider: "email" },
    ]);
    expect(owners).toEqual([
      { subjectId: "another", identityId: "identity-other-subject" },
      { subjectId: buyer.id, identityId: "identity-created" },
    ]);
  });

  /**
   * BDD Scenario: current subject already owns the checkout email.
   *
   * Given: the subject has a linked identity with the requested email.
   * When: deanonymization runs again.
   * Then: no duplicate identity or relation is created.
   */
  it("When: subject already owns the email Then: reuses the linked identity", async () => {
    const subject = { id: "subject-current" };
    const identity = {
      find: jest.fn().mockResolvedValue([
        {
          id: "identity-existing",
          email: "same@example.com",
          provider: "email",
        },
      ]),
    } as any;
    const subjectsToIdentities = {
      find: jest.fn().mockResolvedValue([
        {
          id: "subject-identity-existing",
          subjectId: "subject-current",
          identityId: "identity-existing",
        },
      ]),
    } as any;
    const service = new Service({
      findById: jest.fn().mockResolvedValue(subject),
      identity,
      subjectsToIdentities,
    });

    const result = await service.execute({
      id: "subject-current",
      email: "same@example.com",
    });

    expect(result).toEqual(subject);
    expect(mockIdentityCreate).not.toHaveBeenCalled();
    expect(mockSubjectsToIdentitiesCreate).not.toHaveBeenCalled();
  });
});

it("keeps the buyer's linked login identity when the receipt email differs", async () => {
  mockIdentityCreate.mockClear();
  mockSubjectsToIdentitiesCreate.mockClear();
  const buyer = { id: "buyer" };
  const login = {
    id: "login",
    provider: "email_and_password",
    email: "login@example.test",
  };
  const service = new Service({
    findById: jest.fn().mockResolvedValue(buyer),
    subjectsToIdentities: {
      find: jest
        .fn()
        .mockResolvedValue([{ subjectId: buyer.id, identityId: login.id }]),
    } as any,
    identity: {
      find: jest.fn().mockResolvedValue([login]),
    } as any,
  });
  const result = await service.execute({
    id: buyer.id,
    email: "receipt@example.test",
  });

  expect(result).toEqual(buyer);
  expect(mockIdentityCreate).not.toHaveBeenCalled();
  expect(mockSubjectsToIdentitiesCreate).not.toHaveBeenCalled();
});
