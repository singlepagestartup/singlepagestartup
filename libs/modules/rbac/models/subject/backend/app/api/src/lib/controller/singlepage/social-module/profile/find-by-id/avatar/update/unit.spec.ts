import { Handler } from "./index";
import { Service as AvatarService } from "../../../../../../../service/singlepage/social-module/profile/avatar";

interface ILink {
  id: string;
  profileId: string;
  fileStorageModuleFileId: string;
  variant: string;
}

function createFixture(withInitialAvatar = true) {
  const profile = { id: "own-profile", updatedAt: new Date() };
  const links: ILink[] = [
    {
      id: "old-avatar",
      profileId: profile.id,
      fileStorageModuleFileId: "old-file",
      variant: "avatar",
    },
    {
      id: "portfolio",
      profileId: profile.id,
      fileStorageModuleFileId: "portfolio-file",
      variant: "portfolio",
    },
  ];
  if (!withInitialAvatar) {
    links.shift();
  }
  const files = new Map([
    ["old-file", { id: "old-file", mimeType: "image/png" }],
    ["new-file", { id: "new-file", mimeType: "image/png" }],
    ["portfolio-file", { id: "portfolio-file", mimeType: "image/png" }],
  ]);
  const createUpload = jest.fn().mockResolvedValue(files.get("new-file"));
  const actions = new Map<
    string,
    { id: string; expiresAt: Date; payload: Record<string, unknown> }
  >();
  let tail = Promise.resolve();
  const deps = {
    file: {
      find: jest.fn(),
      findById: ({ id }: { id: string }) => files.get(id),
      createUpload,
    },
    profile: {
      findById: () => ({ ...profile }),
      advanceAvatarRevision: (_id: string, previous: Date) =>
        Object.assign(profile, { updatedAt: new Date(previous.getTime() + 1) }),
      withAvatarLock<T>(_id: string, operation: () => Promise<T>) {
        const result = tail.then(operation);
        tail = result.then(
          () => undefined,
          () => undefined,
        );
        return result;
      },
    },
    relations: {
      find: () => links.map((link) => ({ ...link })),
      create: ({ data }: { data: Omit<ILink, "id"> }) => {
        const link = { id: `link-${links.length}`, ...data };
        links.push(link);
        return link;
      },
      update: ({ id, data }: { id: string; data: Partial<ILink> }) => {
        const link = links.find((link) => link.id === id);
        return link && Object.assign(link, data);
      },
    },
    action: {
      find: ({
        params,
      }: {
        params: { filters: { and: { value: string }[] } };
      }) =>
        Array.from(actions.values()).filter(
          (action) => action.payload.scope === params.filters.and[1].value,
        ),
      findById: ({ id }: { id: string }) => actions.get(id),
      create: ({ data }: { data: { payload: Record<string, unknown> } }) => {
        const id = `action-${actions.size}`;
        const action = {
          id,
          expiresAt: new Date(Date.now() + 60000),
          payload: data.payload,
        };
        actions.set(id, action);
        return action;
      },
      update: ({
        id,
        data,
      }: {
        id: string;
        data: { payload: Record<string, unknown> };
      }) => {
        const action = actions.get(id);
        return action && Object.assign(action, data);
      },
    },
  };
  const avatars = new AvatarService(deps as any);
  const service = {
    socialModuleProfileAvatarUpdate: avatars.execute.bind(avatars),
  };
  const handler = new Handler(service as any);
  const submit = (data: Record<string, unknown>, file?: File) => {
    const formData = new FormData();
    formData.set("data", JSON.stringify(data));
    if (file) {
      formData.set("file", file);
    }
    const context = {
      req: {
        param: (name: string) =>
          name === "socialModuleProfileId" ? profile.id : "agent-profile",
        formData: async () => formData,
      },
      json: (body: unknown) => body,
    };
    return handler.execute(context as any, jest.fn());
  };
  return { avatars, submit, files, links, createUpload };
}

const image = () => new File(["avatar"], "avatar.png", { type: "image/png" });

it("updates the own-profile avatar and keeps its previous image and portfolio link", async () => {
  const { avatars, submit, files, links, createUpload } = createFixture();
  const current = await avatars.find("own-profile");
  const input = { requestId: "upload-1", expectedVersion: current.version };
  const saved = await submit(input, image());
  await expect(submit(input, image())).resolves.toEqual(saved);
  expect(saved).toMatchObject({
    data: {
      file: { id: "new-file" },
      relation: { profileId: "own-profile", variant: "avatar" },
    },
  });
  expect(createUpload).toHaveBeenCalledTimes(1);
  expect(files.has("old-file")).toBe(true);
  expect(links).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: "old-avatar", variant: "avatar-history" }),
      expect.objectContaining({ id: "portfolio", variant: "portfolio" }),
    ]),
  );
  await expect(
    submit(
      input,
      new File(["different image"], "avatar.png", { type: "image/png" }),
    ),
  ).rejects.toMatchObject({ status: 409 });
});

it.each([true, false])(
  "keeps a reset committed while an earlier upload is pending (saved avatar: %s)",
  async (withInitialAvatar) => {
    const { avatars, submit, links, createUpload } =
      createFixture(withInitialAvatar);
    const before = await avatars.find("own-profile");
    let finish!: (file: { id: string }) => void;
    let notifyStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      notifyStarted = resolve;
    });
    createUpload.mockImplementationOnce(() => {
      const result = new Promise<{ id: string }>((resolve) => {
        finish = resolve;
      });
      notifyStarted();
      return result;
    });
    const upload = submit({ requestId: "slow" }, image());
    const rejected = expect(upload).rejects.toMatchObject({ status: 409 });
    await started;
    const reset = await submit({ requestId: "reset", reset: true });
    expect(reset).toMatchObject({ data: { file: null, relation: null } });
    expect((await avatars.find("own-profile")).version).not.toBe(
      before.version,
    );
    finish({ id: "new-file" });
    await rejected;
    await expect(avatars.find("own-profile")).resolves.toMatchObject({
      file: null,
      relation: null,
    });
    if (withInitialAvatar) {
      expect(links.find((link) => link.id === "old-avatar")?.variant).toBe(
        "avatar-history",
      );
    }
    expect(links.find((link) => link.id === "portfolio")?.variant).toBe(
      "portfolio",
    );
  },
);

it("rejects non-images before requesting File Storage", async () => {
  const { submit, createUpload } = createFixture();
  await expect(
    submit({}, new File(["text"], "notes.txt", { type: "text/plain" })),
  ).rejects.toMatchObject({ status: 400 });
  expect(createUpload).not.toHaveBeenCalled();
});
