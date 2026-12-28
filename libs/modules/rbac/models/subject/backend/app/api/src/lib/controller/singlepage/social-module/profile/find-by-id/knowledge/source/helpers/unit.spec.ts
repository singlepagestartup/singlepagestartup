import { resolveKnowledgeSourceScope } from "./index";

function setup({ admin = false, requester = false, target = true } = {}) {
  const service = {
    socialModuleChatLifecycleIsSubjectAdmin: jest.fn().mockResolvedValue(admin),
    chatAgentManagement: {
      execute: jest.fn().mockResolvedValue([{ id: "assistant" }]),
    },
    crmWorkspace: { employees: { scopeForChat: jest.fn() } },
    modules: {
      social: {
        chat: {
          findById: jest
            .fn()
            .mockResolvedValue({ id: "chat", variant: "default" }),
        },
        profilesToChats: {
          find: jest
            .fn()
            .mockImplementation(({ params }) =>
              Promise.resolve(
                (
                  params.filters.and[0].value === "requester"
                    ? requester
                    : target
                )
                  ? [{ id: "membership" }]
                  : [],
              ),
            ),
        },
      },
    },
  };
  const input = {
    service: service as any,
    subjectId: "actual-subject",
    socialModuleProfileId: "requester",
    targetSocialModuleProfileId: "assistant",
    socialModuleChatId: "chat",
  };
  return { service, input };
}

it("denies an unjoined administrator the assistant's knowledge", async () => {
  const { input } = setup({ admin: true });
  await expect(resolveKnowledgeSourceScope(input)).rejects.toThrow(
    "not connected to chat",
  );
});

it("denies an ordinary nonmember", async () => {
  const { input } = setup();
  await expect(resolveKnowledgeSourceScope(input)).rejects.toThrow(
    "Permission error. Requesting social-module profile is not connected to chat",
  );
});

it("still requires the target profile to belong to the selected chat for an administrator", async () => {
  const { input } = setup({ admin: true, target: false, requester: true });
  await expect(resolveKnowledgeSourceScope(input)).rejects.toThrow(
    "Target social-module profile is not connected to chat",
  );
});

it("denies joined profiles without an assignment to this assistant", async () => {
  const { service, input } = setup({ requester: true });
  service.chatAgentManagement.execute.mockResolvedValue([]);
  await expect(resolveKnowledgeSourceScope(input)).rejects.toThrow();
});
it("allows joined profiles with an explicit assistant assignment", async () => {
  const { service, input } = setup({ requester: true });
  await expect(resolveKnowledgeSourceScope(input)).resolves.toEqual({
    profileId: "assistant",
  });
  expect(
    service.socialModuleChatLifecycleIsSubjectAdmin,
  ).not.toHaveBeenCalled();
});

it("rejects a target scope without a Chat ID before querying memberships", async () => {
  const { service, input } = setup({ admin: true });
  await expect(
    resolveKnowledgeSourceScope({
      ...input,
      socialModuleChatId: undefined,
    }),
  ).rejects.toThrow("socialModuleChatId is required");
  expect(service.modules.social.profilesToChats.find).not.toHaveBeenCalled();
});

it("uses the verified store and both profiles for a managed employee", async () => {
  const { service, input } = setup();
  service.modules.social.chat.findById.mockResolvedValue({
    id: "chat",
    variant: "store-employee",
  });
  service.crmWorkspace.employees.scopeForChat.mockResolvedValue({
    profileId: "assistant",
    actorProfileId: "requester",
    storeId: "store",
  });
  await expect(resolveKnowledgeSourceScope(input)).resolves.toEqual({
    profileId: "assistant",
    storeId: "store",
  });
  service.crmWorkspace.employees.scopeForChat.mockResolvedValue({
    profileId: "assistant",
    actorProfileId: "another",
    storeId: "store",
  });
  await expect(resolveKnowledgeSourceScope(input)).rejects.toThrow(
    "Employee knowledge profile is unavailable",
  );
});
