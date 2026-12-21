import type { IFunnelStage } from "@sps/crm/models/funnel/sdk/model";
import type {
  ICustomerWorkRun,
  ICustomerWorkSkillSelectionScope,
} from "@sps/rbac/models/subject/sdk/model";
import type { ITaskWorkflow as CrmTask } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import { withSocialMessageSystemMetadata } from "@sps/social/models/message/sdk/model";
import { Service as StartupConversation } from "../../../startup/ecommerce/customer-work/conversation";
import { Service as StartupSkillSelection } from "../../../startup/ecommerce/customer-work/skill-selection";
import { Service } from ".";
import type { IWorkInput } from "./conversation";

const profileId = "assigned-profile";
const buyerProfileId = "buyer-profile";
const firstSkillId = "youtube";
const secondSkillId = "reels";

function fixture() {
  const task = {
    id: "task",
    storeId: "store",
    orderId: "order",
    customerId: "buyer",
    assigneeKind: "ai",
    assigneeId: "employee",
    assignmentRevision: 4,
    stageId: "draft",
    publicationId: "publication",
    status: "active",
  } as CrmTask;
  const stage = {
    id: task.stageId,
    name: "Draft",
    instruction: "Prepare the selected artwork",
    output: "image",
    invoiceAfterResult: true,
    waiting: {
      expectedEvent: "message",
      reminderSeconds: [],
      completionEvidence: [],
    },
    actions: [],
    skillIds: [firstSkillId],
  } satisfies IFunnelStage & { skillIds: string[] };
  const run: ICustomerWorkRun = {
    eventId: "trigger",
    messageId: "trigger",
    taskId: task.id,
    storeId: task.storeId,
    assigneeId: task.assigneeId!,
    assignmentRevision: task.assignmentRevision,
  };
  const event = {
    id: run.eventId,
    taskId: task.id,
    assignmentRevision: task.assignmentRevision,
    createdAt: new Date("2026-01-03T00:00:00Z"),
    pending: true,
    kind: "customer-message",
    detail: { messageId: run.messageId },
  } as IWorkInput;
  const response = {
    task,
    stage,
    isServiceOrder: true,
  };
  const fullDescription =
    "Vertical video cover. ".repeat(25) + "Keep this last instruction.";
  const linkedSkills = jest.fn().mockResolvedValue([
    {
      id: firstSkillId,
      title: "YouTube cover",
      slug: "youtube-cover",
      description: "Horizontal video cover.",
    },
    {
      id: secondSkillId,
      title: "Reels cover",
      slug: "reels-cover",
      description: fullDescription,
    },
  ]);
  const row = (
    id: string,
    profileId: string,
    description: string,
    additional: Record<string, unknown> = {},
  ) => ({
    profileId,
    linkedAt: event.createdAt,
    message: { id, description, ...additional },
  });
  const entries = [
    row(
      "prior",
      buyerProfileId,
      "YouTube была идеей, которую мы обсуждали вчера.",
    ),
    row("memory", buyerProfileId, "Remember this secret", {
      metadata: { customerWorkMemoryQuestion: "" },
    }),
    row("system", profileId, "Billing notification", {
      metadata: withSocialMessageSystemMetadata({ source: "order-checkout" }),
    }),
    row(
      "outsider",
      "another-customer",
      "An unrelated message from another account",
    ),
    row("prior-reply", profileId, "Готов продолжать.", {
      workReplyKey: "execution:older",
    }),
    row(
      run.eventId,
      buyerProfileId,
      "Теперь вертикальная обложка, @reels-cover.",
    ),
    row("future", buyerProfileId, "Следующая ещё не принятая реплика."),
  ];
  const workConversationHistory = jest.fn().mockResolvedValue(entries);
  const getWork = jest.fn().mockResolvedValue(response);
  const waitForCustomer = jest.fn();
  const subject = {
    modules: {
      crm: {
        task: {
          getWork,
          withWork: (_: unknown, apply: (scope: typeof response) => unknown) =>
            apply(response),
          waitForCustomer,
        },
      },
      social: {
        profilesToSkills: { linkedSkills },
        message: { find: async () => [] },
      },
    },
    repository: { workConversationHistory },
  };
  const service = new Service(
    subject as unknown as ConstructorParameters<typeof Service>[0],
  );
  const requireInputEvent = jest.fn().mockResolvedValue(event);
  const publishWorkReply = jest.fn().mockResolvedValue({ id: "reply" });
  const beginOrderCheckout = jest.fn();
  Object.assign(service, {
    requireInputEvent,
    storeWorker: async () => true,
    replyChannel: async () => ({ chatId: "chat", threadId: "thread" }),
    assignedAgentProfile: async () => ({ id: profileId }),
    customerProfiles: async () => new Set([buyerProfileId]),
    storefrontReply: async (
      _: unknown,
      _stage: unknown,
      _event: unknown,
      text: string,
    ) => ({ text }),
    publishWorkReply,
    beginOrderCheckout,
  });
  const scope: ICustomerWorkSkillSelectionScope = {
    assigneeId: run.assigneeId,
    assignmentRevision: task.assignmentRevision,
    stageId: stage.id,
    publicationId: task.publicationId,
  };
  return {
    service,
    run,
    task,
    stage,
    scope,
    event,
    entries,
    linkedSkills,
    workConversationHistory,
    getWork,
    requireInputEvent,
    publishWorkReply,
    beginOrderCheckout,
    waitForCustomer,
  };
}

afterEach(() => jest.restoreAllMocks());

it("builds one bounded skill decision from the assigned profile and the accepted turn", async () => {
  const { service, run, scope, linkedSkills, workConversationHistory, event } =
    fixture();
  const conversation = jest.spyOn(StartupConversation.prototype, "entries");
  const selection = jest.spyOn(StartupSkillSelection.prototype, "context");
  const context = await service.skillSelectionContext(run);
  expect(context).toMatchObject({
    ...scope,
    output: "image",
    trigger: "customer-message",
    question: "Теперь вертикальная обложка, @reels-cover.",
    authoredMessages: [
      { text: "YouTube была идеей, которую мы обсуждали вчера." },
      { text: "Теперь вертикальная обложка, @reels-cover." },
    ],
  });
  expect(context?.candidates.map(({ id }) => id)).toEqual([
    firstSkillId,
    secondSkillId,
  ]);
  expect(context?.candidates[1].description.length).toBeLessThanOrEqual(240);
  expect(context?.candidates[1].description).not.toContain("last instruction");
  expect(JSON.stringify(context?.messages)).not.toMatch(
    /secret|Billing notification|unrelated message|не принятая реплика/,
  );
  expect(conversation).toHaveBeenCalledWith(
    { chatId: "chat", threadId: "thread" },
    event,
  );
  expect(workConversationHistory).toHaveBeenCalledWith({
    chatId: "chat",
    threadId: "thread",
    messageId: run.messageId,
    through: event.createdAt,
  });
  expect(selection).toHaveBeenCalledWith(
    expect.objectContaining({ agentProfileId: profileId }),
  );
  expect(linkedSkills).toHaveBeenCalledWith(profileId, undefined);
});

it("skips skill selection without viable candidates or a pending authorized input", async () => {
  const {
    service,
    run,
    task,
    stage,
    requireInputEvent,
    event,
    linkedSkills,
    getWork,
  } = fixture();
  linkedSkills.mockResolvedValueOnce([]);
  await expect(service.skillSelectionContext(run)).resolves.toBeUndefined();
  linkedSkills.mockClear();
  requireInputEvent.mockResolvedValueOnce({ ...event, pending: false });
  await expect(service.skillSelectionContext(run)).resolves.toBeUndefined();
  requireInputEvent.mockResolvedValueOnce({
    ...event,
    kind: "customer-work-resumed",
  });
  await expect(service.skillSelectionContext(run)).resolves.toBeUndefined();
  getWork.mockResolvedValueOnce({
    task: { ...task, assigneeId: "another-employee" },
    stage,
  });
  await expect(service.skillSelectionContext(run)).resolves.toBeUndefined();
  await expect(
    service.skillSelectionContext({ ...run, purpose: "stage-check" }),
  ).resolves.toBeUndefined();
  expect(linkedSkills).not.toHaveBeenCalled();
});

it("keeps the original question for a verified direct stage entry", async () => {
  const { service, scope, run } = fixture();
  const context = await service.skillSelectionContext({
    ...run,
    stageEntry: {
      stageStateId: "entered-draft",
      stageRevision: 12,
      messageId: run.messageId!,
    },
  });
  expect(context).toMatchObject({
    ...scope,
    trigger: "stage-entry",
    question: "Теперь вертикальная обложка, @reels-cover.",
  });
});

it("reevaluates the latest authored request after a verified handback to AI", async () => {
  const {
    service,
    run,
    scope,
    event,
    entries,
    requireInputEvent,
    workConversationHistory,
  } = fixture();
  const handback = {
    ...event,
    id: "handback",
    kind: "customer-work-resumed",
    actorKind: "system",
    operationKey: `resume-work:${run.assignmentRevision}`,
    detail: {
      stageId: scope.stageId,
      publicationId: scope.publicationId ?? undefined,
    },
  } satisfies IWorkInput;
  requireInputEvent.mockResolvedValue(handback);
  workConversationHistory.mockResolvedValue(entries.slice(0, -1));

  const context = await service.skillSelectionContext({
    ...run,
    eventId: handback.id,
    messageId: undefined,
  });
  expect(context).toMatchObject({
    ...scope,
    trigger: "handback",
    question: "Теперь вертикальная обложка, @reels-cover.",
  });
});

it.each([{ publicationId: "previous-publication" }, { assignmentRevision: 3 }])(
  "rejects stale scope %j before preparing paid work or delivering a question",
  async (patch) => {
    const { service, run, scope, publishWorkReply } = fixture();
    const stale = { ...scope, ...patch };
    await expect(
      service.contextForRun(run, {
        selectedSkillIds: [secondSkillId],
        skillSelectionScope: stale,
      }),
    ).rejects.toThrow("task changed");
    await expect(
      service.deliverReply({
        ...run,
        text: "Какой формат нужен?",
        skillClarification: true,
        skillSelectionScope: stale,
      }),
    ).rejects.toThrow("task changed");
    expect(publishWorkReply).not.toHaveBeenCalled();
  },
);

it("asks for a skill clarification without opening checkout for an older preview", async () => {
  const {
    service,
    run,
    scope,
    publishWorkReply,
    beginOrderCheckout,
    waitForCustomer,
  } = fixture();
  await expect(
    service.deliverReply({
      ...run,
      text: "Какой формат нужен?",
      skillClarification: true,
      skillSelectionScope: scope,
    }),
  ).resolves.toMatchObject({ messageId: "reply" });
  expect(waitForCustomer).toHaveBeenCalledTimes(1);
  expect(publishWorkReply).toHaveBeenCalledTimes(1);
  expect(beginOrderCheckout).not.toHaveBeenCalled();
});
