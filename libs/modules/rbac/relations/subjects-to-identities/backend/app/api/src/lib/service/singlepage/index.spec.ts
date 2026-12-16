/**
 * BDD Suite: Ownership of sign-in methods.
 * Given: an existing Subject and Identity link.
 * When: a caller edits either endpoint.
 * Then: sign-in credentials stay with the original owner.
 */
import { Service } from ".";

const existing = {
  id: "relation",
  subjectId: "owner",
  identityId: "original-identity",
};

function relationService(providers: Record<string, string>) {
  const consumeFirstByField = jest.fn(async (_field, id, data) => ({
    ...existing,
    ...data,
    id,
  }));
  const service = new Service({ consumeFirstByField } as any);
  jest.spyOn(service, "findById").mockResolvedValue(existing as any);
  jest.spyOn(service, "module", "get").mockReturnValue({
    identity: {
      findById: async ({ id }: { id: string }) => ({
        id,
        provider: providers[id],
      }),
    },
  } as any);
  return { service, consumeFirstByField };
}

describe("Given: a Subject linked to an Identity", () => {
  it("preserves ownership of a password login when generic update names another Subject", async () => {
    const { service, consumeFirstByField } = relationService({
      "original-identity": "email_and_password",
    });

    await expect(
      service.update({ id: existing.id, data: { subjectId: "other" } }),
    ).rejects.toThrow("Sign-in Identity links cannot be reassigned");
    expect(consumeFirstByField).not.toHaveBeenCalled();
  });

  it("rejects replacing a contact link with a Google sign-in Identity", async () => {
    const { service, consumeFirstByField } = relationService({
      "original-identity": "email",
      "other-identity": "oauth_google",
    });

    await expect(
      service.update({
        id: existing.id,
        data: { identityId: "other-identity" },
      }),
    ).rejects.toThrow("Sign-in Identity links cannot be reassigned");
    expect(consumeFirstByField).not.toHaveBeenCalled();
  });

  it("updates a contact association without changing other links", async () => {
    const { service, consumeFirstByField } = relationService({
      "original-identity": "email",
    });

    await expect(
      service.update({ id: existing.id, data: { subjectId: "other" } }),
    ).resolves.toMatchObject({ id: existing.id, subjectId: "other" });
    expect(consumeFirstByField).toHaveBeenCalledWith(
      "id",
      existing.id,
      { subjectId: "other" },
      {
        and: [
          { column: "subjectId", method: "eq", value: existing.subjectId },
          { column: "identityId", method: "eq", value: existing.identityId },
        ],
      },
    );
  });
});
