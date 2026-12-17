import { defaultSocialModulePersonalAssistantVariant } from "@sps/file-storage/models/file/sdk/model";
import { Handler } from "./update";

function context(formData: FormData) {
  return {
    req: {
      param: (name: string) =>
        name === "targetSocialModuleProfileId"
          ? "agent-profile"
          : "owner-profile",
      formData: async () => formData,
    },
    json: (body: unknown) => body,
  } as any;
}

it("resets the target agent profile to the configured default using the supplied request key", async () => {
  const formData = new FormData();
  formData.set(
    "data",
    JSON.stringify({
      reset: true,
      requestId: "reset-agent",
      expectedVersion: "a".repeat(64),
    }),
  );
  const avatar = jest.fn().mockResolvedValue({
    file: { id: "default-file" },
    relation: { id: "default-link" },
  });
  const handler = new Handler({
    socialModuleProfileAvatarUpdate: avatar,
  } as any);
  await expect(handler.execute(context(formData), jest.fn())).resolves.toEqual({
    data: { file: { id: "default-file" }, relation: { id: "default-link" } },
  });
  expect(avatar).toHaveBeenCalledWith({
    socialModuleProfileId: "agent-profile",
    defaultFileVariant: defaultSocialModulePersonalAssistantVariant,
    expectedVersion: "a".repeat(64),
    requestId: "reset-agent",
    reset: true,
    file: null,
  });
});

it.each(["null", "[]", "broken JSON"])(
  "rejects malformed avatar data %s without updating the target",
  async (payload) => {
    const formData = new FormData();
    formData.set("data", payload);
    const avatar = jest.fn();
    const handler = new Handler({
      socialModuleProfileAvatarUpdate: avatar,
    } as any);
    await expect(
      handler.execute(context(formData), jest.fn()),
    ).rejects.toMatchObject({ status: 400 });
    expect(avatar).not.toHaveBeenCalled();
  },
);
