import { MessageDelivery } from "./index";
import { MessageNotification } from "../message-notification";
import { TelegramMessageDelivery } from "../../../telegram/message-delivery";

function fixture() {
  const job = {
    key: "message",
    id: "payload",
    payload: "message",
    channelId: "channel",
    receipt: "receipt",
  };
  const queue = {
    reserve: jest.fn().mockResolvedValue([]),
    start: jest.fn().mockResolvedValue(true),
    states: jest.fn().mockResolvedValue([{ createdAt: new Date() }]),
    renew: jest.fn(),
    acknowledge: jest.fn(),
    nextDeliveryDelay: jest.fn(),
    resumeUnstarted: jest.fn(),
  };
  const state = {
    message: { id: job.key },
    chatId: "chat",
    threadId: "thread",
    authors: ["sender-profile"],
    profiles: new Map([
      ["sender", ["sender-profile"]],
      ["recipient", ["recipient-profile"]],
      ["observer", ["observer-profile"]],
      ["agent", ["agent-profile"]],
    ]),
    visibleProfiles: new Map([
      ["agent-profile", "artificial-intelligence"],
      ["sender-profile", "default"],
      ["recipient-profile", "default"],
      ["observer-profile", "default"],
    ]),
    task: {
      id: "task",
      customerId: "sender",
      assigneeKind: "human",
      assigneeId: "recipient",
      status: "active",
      assignmentRevision: 2,
    },
    publishedAt: new Date().toISOString(),
    system: false,
    support: false,
  };
  const currentTask = { ...state.task };
  const subject = {
    modules: {
      broadcast: {
        channel: {
          find: jest.fn().mockResolvedValue([{ id: "channel" }]),
          queue,
        },
      },
    },
    repository: { withSubjectLock: jest.fn(async (_scope, fn) => fn()) },
    chatActivityRead: {
      canNotifyUnread: jest.fn(async ({ subjectId }, { task }) => {
        if (!task) return true;
        if (task.role === "customer")
          return currentTask.customerId === subjectId;
        return (
          currentTask.assigneeId === subjectId &&
          currentTask.assignmentRevision === task.assignmentRevision
        );
      }),
    },
    findById: jest.fn(async ({ id }) => ({
      id,
      variant: id === "agent" ? "agent" : "default",
    })),
    customerWork: { assertChatAccess: jest.fn() },
    executeAssignedMessage: jest.fn(),
    handleChatInput: jest.fn(),
  };
  const delivery = new MessageDelivery(subject as never);
  const scope = jest.spyOn(delivery, "scope").mockResolvedValue(state as never);
  subject.handleChatInput.mockImplementation((id, input) =>
    delivery.handle(id, input.id),
  );
  const human = jest
    .spyOn(MessageNotification.prototype, "deliver")
    .mockResolvedValue();
  const telegram = jest
    .spyOn(TelegramMessageDelivery.prototype, "deliver")
    .mockResolvedValue();
  return {
    delivery,
    scope,
    queue,
    subject,
    job,
    state,
    currentTask,
    human,
    telegram,
  };
}

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it("calls each distinct thread Subject with the message ID, excludes the author and observer from notifications and delegates AI authorization", async () => {
  const { delivery, subject, queue, job, human, telegram } = fixture();
  await delivery["deliverJob"](queue as never, job);
  expect(subject.handleChatInput.mock.calls).toEqual(
    ["sender", "recipient", "observer", "agent"].map((id) => [
      id,
      { kind: "message", id: job.key },
    ]),
  );
  expect(human).toHaveBeenCalledTimes(1);
  expect(human).toHaveBeenCalledWith({
    subjectId: "recipient",
    profileId: "recipient-profile",
    chatId: "chat",
    threadId: "thread",
    messageId: "message",
  });
  expect(subject.executeAssignedMessage).toHaveBeenCalledWith(
    "agent",
    "message",
    "thread",
  );
  expect(telegram).toHaveBeenCalledTimes(1);
  expect(queue.acknowledge).toHaveBeenCalledWith(job);
});

it("delivers to the other recipients while one is unavailable and renews the signal for retry", async () => {
  const { delivery, subject, queue, job, human, telegram } = fixture();
  human.mockRejectedValueOnce(new Error("injected offline channel"));
  await delivery["deliverJob"](queue as never, job);
  expect(subject.executeAssignedMessage).toHaveBeenCalled();
  expect(telegram).toHaveBeenCalled();
  expect(queue.acknowledge).not.toHaveBeenCalled();
  expect(queue.renew).toHaveBeenCalledWith(job, 5);
  await delivery["deliverJob"](queue as never, job);
  expect(queue.acknowledge).toHaveBeenCalledTimes(1);
});

it("ignores a new human assignee for an old assignment, an unauthorized thread and an agent's own or system output", async () => {
  const { delivery, subject, state, human } = fixture();
  subject.chatActivityRead.canNotifyUnread.mockResolvedValueOnce(false);
  await delivery.handle("recipient", "message");
  subject.customerWork.assertChatAccess.mockRejectedValueOnce(
    new Error("Forbidden error. Private thread"),
  );
  await delivery.handle("recipient", "message");
  state.system = true;
  await delivery.handle("agent", "message");
  state.system = false;
  Object.assign(state.message, { workReplyKey: "execution:out" });
  await delivery.handle("agent", "message");
  expect(human).not.toHaveBeenCalled();
  expect(subject.executeAssignedMessage).not.toHaveBeenCalled();
});

it("recovers after restart at the outstanding lease and stops when the queue is empty", async () => {
  jest.useFakeTimers();
  const { delivery, queue } = fixture();
  queue.nextDeliveryDelay
    .mockResolvedValueOnce(12500)
    .mockResolvedValueOnce(undefined);
  delivery.start();
  await jest.advanceTimersByTimeAsync(1);
  expect(queue.reserve).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(12400);
  expect(queue.reserve).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(100);
  expect(queue.reserve).toHaveBeenCalledTimes(2);
  await jest.advanceTimersByTimeAsync(60000);
  expect(queue.reserve).toHaveBeenCalledTimes(2);
});

it("revokes a manager during the thread check and keeps customer access for a different author's message", async () => {
  const { delivery, subject, state, currentTask, human } = fixture();
  subject.customerWork.assertChatAccess.mockImplementationOnce(async () => {
    currentTask.assigneeId = "observer";
    currentTask.assignmentRevision++;
    return "staff";
  });
  await delivery.handle("recipient", "message");
  expect(subject.chatActivityRead.canNotifyUnread).toHaveBeenCalledWith(
    expect.objectContaining({ subjectId: "recipient" }),
    expect.objectContaining({
      task: {
        id: "task",
        role: "active",
        assignmentRevision: 2,
      },
    }),
  );
  expect(human).not.toHaveBeenCalled();
  await delivery.handle("observer", "message");
  await delivery.handle("sender", "message");
  expect(human).not.toHaveBeenCalled();
  state.authors = ["agent-profile"];
  await delivery.handle("sender", "message");
  expect(human).toHaveBeenCalledTimes(1);
  expect(human).toHaveBeenCalledWith(
    expect.objectContaining({ subjectId: "sender" }),
  );
});

it("revalidates only the persisted human recipient on delayed delivery", async () => {
  const { delivery, subject, human } = fixture();
  const recipient = {
    subjectId: "recipient",
    profileId: "recipient-profile",
    messageId: "message",
    chatId: "chat",
    threadId: "thread",
  };
  await expect(delivery.canNotifyHuman(recipient)).resolves.toBe(true);
  await expect(
    delivery.canNotifyHuman({ ...recipient, threadId: "foreign" }),
  ).resolves.toBe(false);
  await expect(
    delivery.canNotifyHuman({ ...recipient, profileId: "observer-profile" }),
  ).resolves.toBe(false);
  subject.chatActivityRead.canNotifyUnread.mockResolvedValueOnce(false);
  await expect(delivery.canNotifyHuman(recipient)).resolves.toBe(false);
  expect(human).not.toHaveBeenCalled();
  expect(subject.executeAssignedMessage).not.toHaveBeenCalled();
});

it("routes native Telegram controls to the named automatic Subject without generating in an ordinary chat", async () => {
  const { delivery, state, subject, human } = fixture();
  const native = jest.fn().mockResolvedValue(undefined);
  delivery.configureTelegramMessage(native);
  Object.assign(state, { task: undefined, telegram: false, audio: "ready" });
  await delivery.handle("agent", "message");
  Object.assign(state, { telegram: true });
  await delivery.handle("agent", "message");
  expect(native.mock.calls).toEqual([["agent", "message"]]);
  state.visibleProfiles.set("sender-profile", "artificial-intelligence");
  await delivery.handle("agent", "message");
  state.visibleProfiles.set("sender-profile", "default");
  state.system = true;
  await delivery.handle("agent", "message");
  expect(native).toHaveBeenCalledTimes(1);
  expect(human).not.toHaveBeenCalled();
  expect(subject.executeAssignedMessage).not.toHaveBeenCalled();
});
