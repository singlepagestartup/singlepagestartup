jest.mock("@sps/knowledge/backend/app/api/src/lib/service", () => ({
  Service: jest.fn().mockImplementation(() => ({
    listSources: jest.fn().mockResolvedValue([{ id: "source-2" }]),
  })),
}));

import { Handler } from "./index";
import { findProfileKnowledgeSourceIds } from "../helpers";

describe("Knowledge Source find", () => {
  /**
   * BDD Scenario
   * Given: a requested middle page.
   * When: the handler finds linked sources.
   * Then: it passes limit and offset to the relation boundary.
   */
  it("When: pagination is present Then: relation lookup is bounded", async () => {
    const relationsFind = jest
      .fn()
      .mockResolvedValue([{ knowledgeModuleSourceId: "source-2" }]);
    const service = {
      modules: {
        social: {
          profilesToKnowledgeModuleSources: { findWithScopes: relationsFind },
        },
      },
      module: {
        subjectsToSocialModuleProfiles: {
          find: jest.fn().mockResolvedValue([{ variant: "assistant" }]),
        },
      },
    } as any;
    const c = {
      req: {
        param: () => "profile-1",
        query: (name: string) => ({ limit: "3", offset: "6" })[name],
      },
      json: jest.fn((value) => value),
      get: jest.fn(),
    } as any;

    await new Handler(service).execute(c, undefined);

    expect(relationsFind).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({ limit: 3, offset: 6 }),
      }),
    );
    expect(c.json).toHaveBeenCalledWith({ data: [{ id: "source-2" }] });
  });
});

it("keeps the employee sidebar within its store and ignores offer and project sources", async () => {
  const service = {
    modules: {
      social: {
        profilesToKnowledgeModuleSources: {
          findWithScopes: jest.fn().mockResolvedValue([
            { knowledgeModuleSourceId: "employee", storeId: "store" },
            { knowledgeModuleSourceId: "legacy" },
            { knowledgeModuleSourceId: "other", storeId: "other-store" },
            {
              knowledgeModuleSourceId: "specific-offer",
              storeId: "store",
              offerId: "offer",
            },
            {
              knowledgeModuleSourceId: "specific-project",
              storeId: "store",
              projectId: "project",
            },
          ]),
        },
      },
    },
  } as never;
  await expect(
    findProfileKnowledgeSourceIds({
      service,
      targetSocialModuleProfileId: "employee-profile",
      storeId: "store",
    }),
  ).resolves.toEqual(["employee", "legacy"]);
});
