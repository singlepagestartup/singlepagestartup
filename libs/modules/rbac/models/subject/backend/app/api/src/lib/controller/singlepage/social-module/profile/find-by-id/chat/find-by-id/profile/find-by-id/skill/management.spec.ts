import { Handler as Find } from "./find";
import { Handler as Available } from "./available";
import { Handler as Link } from "./link";
import { Handler as Unlink } from "./unlink";
import { Handler as Update } from "./update";

function context(
  props: {
    params?: Record<string, string>;
    query?: Record<string, string>;
  } = {},
) {
  const params = {
    id: "actor-1",
    targetSocialModuleProfileId: "profile-1",
    socialModuleSkillId: "skill-2",
    ...props.params,
  };
  return {
    req: {
      param: (name: string) => params[name],
      query: (name: string) => props.query?.[name],
    },
    json: jest.fn((value) => value),
    get: jest.fn(),
  } as any;
}

function service() {
  return {
    module: {
      role: {
        module: {
          permission: { storedReads: jest.fn().mockResolvedValue([]) },
        },
      },
    },
    isAuthorizedService: {
      canReadRecords: jest.fn(
        async (_id: string, paths: string[]) => new Set(paths),
      ),
    },
    modules: {
      social: {
        profilesToSkills: {
          lockRecord: jest.fn().mockResolvedValue({
            id: "relation-2",
            skillId: "skill-2",
            profileId: "profile-1",
            variant: "owner",
          }),
          find: jest
            .fn()
            .mockResolvedValue([{ id: "relation-1", skillId: "skill-1" }]),
          create: jest.fn().mockResolvedValue({ id: "relation-2" }),
          delete: jest.fn().mockResolvedValue(true),
        },
        skill: {
          lockRecord: jest
            .fn()
            .mockResolvedValue({ id: "skill-2", title: "Beta", slug: "beta" }),
          find: jest.fn().mockResolvedValue([
            { id: "skill-1", title: "Alpha" },
            { id: "skill-2", title: "Beta" },
            { id: "skill-3", title: "Gamma" },
          ]),
          findById: jest
            .fn()
            .mockResolvedValue({ id: "skill-2", title: "Beta" }),
        },
      },
    },
  } as any;
}

describe("Profile skill management", () => {
  /**
   * BDD Scenario
   * Given a hidden instruction before two assigned skills
   * When the profile owner pages through one visible skill at a time
   * Then both visible skills are reachable without an empty first page.
   */
  it("counts only visible skills when paging an employee's instructions", async () => {
    const api = service();
    const links = ["hidden", "alpha", "beta"].map((skillId) => ({
      profileId: "profile-1",
      skillId,
      variant: "owner",
    }));
    api.modules.social.profilesToSkills.find.mockImplementation(
      async ({ params }) =>
        params.filters.and.some(({ column }) => column === "profileId")
          ? links.slice(
              params.offset ?? 0,
              params.limit ? (params.offset ?? 0) + params.limit : undefined,
            )
          : links,
    );
    api.modules.social.skill.find.mockResolvedValue(
      links.map(({ skillId }) => ({
        id: skillId,
        slug: skillId,
        variant: skillId === "hidden" ? "hidden" : "private",
      })),
    );
    for (const [offset, expected] of [
      ["0", ["alpha"]],
      ["1", ["beta"]],
      ["2", []],
    ] as const) {
      const result = await new Find(api).execute(
        context({ query: { limit: "1", offset } }),
        undefined,
      );
      expect((result as any).data.map(({ id }) => id)).toEqual(expected);
    }
  });

  /**
   * BDD Scenario
   * Given: one linked skill and two global alternatives.
   * When: available skills are searched.
   * Then: linked rows are excluded and search is applied deterministically.
   */
  it("When: available page is searched Then: linked skills are excluded", async () => {
    const api = service();
    const c = context({ query: { search: "bet", limit: "2", offset: "0" } });

    await new Available(api).execute(c);

    expect(c.json).toHaveBeenCalledWith({
      data: [{ id: "skill-2", title: "Beta" }],
    });
  });

  it("does not offer or attach a skill outside the caller's reading audience", async () => {
    const api = service();
    api.module.role.module.permission.storedReads.mockResolvedValue(
      ["skill-2", "skill-3"].map((id) => ({
        method: "GET",
        path: "/api/social/skills/" + id,
      })),
    );
    api.isAuthorizedService.canReadRecords.mockResolvedValue(new Set());
    const page = context();
    await new Available(api).execute(page);
    expect(page.json).toHaveBeenCalledWith({ data: [] });
    await expect(new Link(api).execute(context())).rejects.toMatchObject({
      status: expect.any(Number),
    });
    expect(api.modules.social.profilesToSkills.create).not.toHaveBeenCalled();
  });

  it("keeps private document professions out of the shared catalogue and rejects cross-profile links", async () => {
    const api = service();
    const skill = {
      id: "private-skill",
      title: "Private brief",
      slug: "ai-chat-account-manager-ce2b37c1-3494-4f18-8de6-f51fbf7de384",
    };
    api.modules.social.skill.find.mockResolvedValue([skill]);
    const available = context();
    await new Available(api).execute(available);
    expect(available.json).toHaveBeenCalledWith({ data: [] });
    api.modules.social.skill.findById.mockResolvedValue(skill);
    await expect(new Link(api).execute(context())).rejects.toThrow(
      "belongs to another profile",
    );
    expect(api.modules.social.profilesToSkills.create).not.toHaveBeenCalled();
  });

  it.each([
    [
      {
        id: "attached",
        skillId: "skill-2",
        profileId: "profile-1",
        variant: "default",
      },
    ],
    [
      {
        id: "mine",
        skillId: "skill-2",
        profileId: "profile-1",
        variant: "owner",
      },
      {
        id: "theirs",
        skillId: "skill-2",
        profileId: "profile-2",
        variant: "default",
      },
    ],
  ])(
    "prevents a local edit from rewriting shared instructions %j",
    async (...links) => {
      const api = service();
      const social = api.modules.social;
      social.profilesToSkills.find.mockResolvedValue(links);
      social.profilesToSkills.lockRecord.mockResolvedValue(links[0]);
      const current = {
        id: "skill-2",
        title: "Beta",
        slug: "beta",
        description: "Shared instructions",
      };
      social.skill.findById.mockResolvedValue(current);
      social.skill.lockRecord.mockResolvedValue(current);
      social.skill.update = jest.fn(async ({ data }) =>
        Object.assign(current, data),
      );
      const c = context();
      c.req.header = () => "application/json";
      c.req.json = async () => ({
        data: { ...current, description: "Local changes" },
      });
      await expect(new Update(api).execute(c, undefined)).rejects.toMatchObject(
        { status: expect.any(Number) },
      );
      expect(current.description).toEqual("Shared instructions");
    },
  );
  it("allows editing private instructions without renaming the profession command", async () => {
    const api = service();
    const skill = {
      id: "skill-2",
      slug: "ai-chat-account-manager-ce2b37c1-3494-4f18-8de6-f51fbf7de384",
      title: "Brief",
      description: "Initial instructions",
    };
    api.modules.social.skill.findById.mockResolvedValue(skill);
    api.modules.social.profilesToSkills.find.mockResolvedValue([
      {
        id: "relation-2",
        skillId: "skill-2",
        profileId: "profile-1",
        variant: "owner",
      },
    ]);
    api.modules.social.skill.lockRecord.mockResolvedValue(skill);
    api.modules.social.skill.update = jest.fn(async ({ data }) => ({
      ...skill,
      ...data,
    }));
    const c = context();
    c.req.header = () => "application/json";
    c.req.json = async () => ({
      data: { ...skill, description: "Owner's instructions" },
    });
    await new Update(api).execute(c, undefined);
    expect(c.json).toHaveBeenCalledWith({
      data: expect.objectContaining({
        description: "Owner's instructions",
        slug: skill.slug,
      }),
    });
    c.req.json = async () => ({ data: { ...skill, slug: "shared-command" } });
    await expect(new Update(api).execute(c, undefined)).rejects.toThrow(
      "cannot be renamed",
    );
    expect(api.modules.social.skill.update).toHaveBeenCalledTimes(1);
  });

  /**
   * BDD Scenario
   * Given: an existing profile-skill relation.
   * When: link-existing is requested again.
   * Then: the idempotent endpoint does not create a duplicate.
   */
  it("When: an existing skill is linked again Then: no duplicate relation is created", async () => {
    const api = service();
    api.modules.social.profilesToSkills.find.mockResolvedValue([
      { id: "relation-2", skillId: "skill-2" },
    ]);

    await new Link(api).execute(context());

    expect(api.modules.social.profilesToSkills.create).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario
   * Given: a linked global skill.
   * When: unlink is requested.
   * Then: only the relation is deleted and the skill repository is untouched.
   */
  it("When: unlink is requested Then: only relation deletion runs", async () => {
    const api = service();

    await new Unlink(api).execute(context());

    expect(api.modules.social.profilesToSkills.delete).toHaveBeenCalledWith({
      id: "relation-1",
    });
    expect((api.modules.social.skill as any).delete).toBeUndefined();
  });
});
