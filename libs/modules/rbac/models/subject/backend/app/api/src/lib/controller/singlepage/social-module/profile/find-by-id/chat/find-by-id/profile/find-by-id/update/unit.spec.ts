/**
 * BDD Suite: chat-local AI profile configuration update.
 *
 * Given: an authorized chat operator edits an AI profile.
 * When: a partial profile or MCP payload is submitted through the profile sidebar route.
 * Then: requested fields change while every omitted mutable field is preserved.
 */

const socialModuleProfileUpdate = jest.fn();
const socialModuleProfileFindById = jest.fn();

jest.mock("@sps/social/models/profile/sdk/server", () => ({
  api: {
    update: socialModuleProfileUpdate,
  },
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "rbac-secret",
}));

import type { Service } from "../../../../../../../../../../service";
import { Handler } from "./index";

function createHandler() {
  const subject = {
    modules: {
      social: { profile: { findById: socialModuleProfileFindById } },
    },
  };
  return new Handler(subject as unknown as Service);
}

function createContext(data: Record<string, unknown>) {
  return {
    req: {
      param: (name: string) =>
        name === "targetSocialModuleProfileId" ? "profile-1" : undefined,
      json: jest.fn().mockResolvedValue({
        data,
      }),
      parseBody: jest.fn(),
    },
    json: jest.fn((body: unknown) => new Response(JSON.stringify(body))),
  } as any;
}

describe("GIVEN: an authorized chat-local AI profile update", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    socialModuleProfileFindById.mockResolvedValue({
      id: "profile-1",
      adminTitle: "Assistant profile",
      allowedMcpServerIds: ["retired-server"],
      title: { en: "Assistant" },
      subtitle: { en: "Helper" },
      description: { en: "Description" },
    });
    socialModuleProfileUpdate.mockResolvedValue({
      id: "profile-1",
      allowedMcpServerIds: ["singlepagestartup"],
    });
  });

  /**
   * BDD Scenario: save the local MCP server.
   *
   * Given: the profile still references a retired MCP server.
   * When: SinglePageStartup MCP is enabled from the chat sidebar.
   * Then: the stable identifier is persisted through the Social profile SDK.
   */
  test("When: SinglePageStartup MCP is enabled Then: its identifier is forwarded", async () => {
    const context = createContext({
      allowedMcpServerIds: ["singlepagestartup"],
    });

    await createHandler().execute(context, jest.fn());

    expect(socialModuleProfileFindById).toHaveBeenCalledWith({
      id: "profile-1",
    });
    expect(socialModuleProfileUpdate).toHaveBeenCalledWith({
      id: "profile-1",
      data: {
        allowedMcpServerIds: ["retired-server", "singlepagestartup"],
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": "rbac-secret",
        },
      },
    });
  });

  it("returns 404 without writing when the target profile no longer exists", async () => {
    socialModuleProfileFindById.mockResolvedValueOnce(null);
    const context = createContext({ title: { en: "Assistant" } });

    await expect(
      createHandler().execute(context, jest.fn()),
    ).rejects.toMatchObject({
      status: 404,
    });
    expect(socialModuleProfileUpdate).not.toHaveBeenCalled();
  });

  it("rejects a change of profile identity before reading or writing Social data", async () => {
    const context = createContext({ id: "other-profile" });

    await expect(
      createHandler().execute(context, jest.fn()),
    ).rejects.toMatchObject({
      status: 400,
    });
    expect(socialModuleProfileFindById).not.toHaveBeenCalled();
    expect(socialModuleProfileUpdate).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: reject an unknown MCP server.
   *
   * Given: the caller submits an identifier not supported by this deployment.
   * When: the profile update is validated.
   * Then: the update fails before the Social profile SDK is called.
   */
  test("When: an unknown MCP server is submitted Then: the update fails closed", async () => {
    const context = createContext({
      allowedMcpServerIds: ["remote-server"],
    });

    await expect(createHandler().execute(context, jest.fn())).rejects.toThrow(
      "Unsupported MCP server identifier",
    );
    expect(socialModuleProfileUpdate).not.toHaveBeenCalled();
  });

  /**
   * BDD Scenario: preserve MCP while editing localized profile text.
   *
   * Given: an AI profile has an enabled MCP server and localized content.
   * When: only the Russian title is submitted through the profile editor.
   * Then: only the title is updated, retaining its English translation.
   */
  test("When: profile text is edited Then: omitted configuration is preserved", async () => {
    socialModuleProfileFindById.mockResolvedValue({
      id: "profile-1",
      adminTitle: "Assistant profile",
      allowedMcpServerIds: ["singlepagestartup"],
      title: { en: "Assistant", ru: "Ассистент" },
      subtitle: {},
      description: {},
    });
    const context = createContext({
      title: { ru: "Новый ассистент" },
    });

    await createHandler().execute(context, jest.fn());

    expect(socialModuleProfileUpdate).toHaveBeenCalledWith({
      id: "profile-1",
      data: {
        title: { en: "Assistant", ru: "Новый ассистент" },
      },
      options: {
        headers: {
          "X-RBAC-SECRET-KEY": "rbac-secret",
        },
      },
    });
  });
  test("preserves legacy localized JSON and stored rich text when adding an English translation", async () => {
    const richDescription = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ text: "Описание" }] }],
    };
    socialModuleProfileFindById.mockResolvedValue({
      adminTitle: "Internal label",
      allowedMcpServerIds: ["retired-server"],
      title: JSON.stringify({ ru: "Агент", de: "Agent" }),
      description: richDescription,
    });
    await createHandler().execute(
      createContext({ title: { en: "Assistant" } }),
      jest.fn(),
    );
    expect(socialModuleProfileUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { title: { ru: "Агент", de: "Agent", en: "Assistant" } },
      }),
    );
  });
  it("rejects only edited translations over the role limit, preserving historic translations", async () => {
    const old = "a".repeat(12001);
    socialModuleProfileFindById.mockResolvedValue({
      description: { en: old, ru: "previous" },
    });
    await expect(
      createHandler().execute(
        createContext({ description: { ru: old } }),
        jest.fn(),
      ),
    ).rejects.toThrow("12000");
    expect(socialModuleProfileUpdate).not.toHaveBeenCalled();
    const edited = old.slice(1);
    await createHandler().execute(
      createContext({ description: { en: old, ru: edited } }),
      jest.fn(),
    );
    expect(socialModuleProfileUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { description: { en: old, ru: edited } },
      }),
    );
  });
});
