/** A personal profile update requires current ownership when saved. */
import { Handler } from "./index";

function fixture() {
  const profile = {
    id: "owned-profile",
    variant: "default",
    slug: "before",
    title: { en: "Initial" },
  };
  const owners = [
    {
      subjectId: "owner",
      socialModuleProfileId: profile.id,
      variant: "default",
    },
  ];
  const service = {
    repository: {
      withSubjectLock: (_scope: unknown, run: () => Promise<unknown>) => run(),
    },
    module: { subjectsToSocialModuleProfiles: { find: async () => owners } },
    modules: {
      social: {
        profile: {
          findById: async () => profile,
          update: async ({ data }: { data: object }) =>
            Object.assign(profile, data),
        },
      },
    },
  };
  const handler = new Handler(
    service as unknown as ConstructorParameters<typeof Handler>[0],
  );
  const save = (data: unknown) =>
    handler.execute({
      req: {
        param: (key: string) => (key === "id" ? "owner" : profile.id),
        json: async () => ({ data }),
      },
      json: (body: unknown) => body,
    } as never);
  return { profile, owners, save };
}

it("saves public fields while linked and denies the same request after unlinking", async () => {
  const { profile, owners, save } = fixture();
  await save({ title: { en: "Admin" }, slug: "admin" });
  expect(profile).toMatchObject({
    title: { en: "Admin" },
    slug: "admin",
    variant: "default",
  });
  owners.length = 0;
  await expect(save({ title: { en: "Changed" } })).rejects.toMatchObject({
    status: 404,
  });
  expect(profile.title).toEqual({ en: "Admin" });
});
it.each([
  { title: null },
  { title: { en: 42 } },
  { title: ["invalid"] },
  { slug: "admin/other" },
  { id: "another-profile" },
  { variant: "artificial-intelligence" },
])("rejects a malformed or identity-changing edit %j", async (fields) => {
  const { profile, save } = fixture();
  const before = structuredClone(profile);
  await expect(save(fields)).rejects.toThrow("Validation error");
  expect(profile).toEqual(before);
});
