import { randomUUID } from "node:crypto";
import { Service } from "../startup";
import type { IDispatch, IExecution } from "./index";
import type { IWorkStep } from "./operations";
import { verifiedWorkSkill } from "./skill-selection";

const youtube = {
  id: randomUUID(),
  title: "Обложка YouTube",
  slug: "youtube-cover",
  description: "Видео для YouTube",
};
const vk = {
  id: randomUUID(),
  title: "Обложка VK",
  slug: "vk-cover",
  description: "Видео для VK",
};
const stageId = "cover";
const publicationId = randomUUID();
const assigneeId = randomUUID();
const messageId = randomUUID();
const input: IDispatch = {
  assigneeId,
  assignmentRevision: 1,
  capability: "image",
  eventId: messageId,
  messageId,
  storeId: randomUUID(),
  taskId: randomUUID(),
};

function fixture(
  question: string,
  options: {
    earlier?: string;
    previous?: { skill: typeof youtube; executorId: string };
    picked?: typeof youtube;
    refuse?: boolean;
    pending?: boolean;
    candidates?: (typeof youtube)[];
    outcome?: "none" | "no_work" | "keep_previous";
    output?: "image" | "pdf";
  } = {},
) {
  const service = new Service({} as never);
  const decisionId = randomUUID();
  const deliverReply = jest.fn().mockResolvedValue({ messageId: randomUUID() });
  const context = {
    output: options.output ?? "image",
    question,
    candidates: options.candidates ?? [youtube, vk],
    messages: [{ role: "user", content: question }],
    authoredMessages: [options.earlier, question]
      .filter(Boolean)
      .map((text) => ({ text })),
    stageId,
    publicationId,
    assigneeId,
    assignmentRevision: input.assignmentRevision,
  };
  const skillSelectionContext = jest.fn().mockResolvedValue(context);
  jest.spyOn(service, "modules", "get").mockReturnValue({
    rbac: {
      subject: {
        customerWork: {
          deliverReply,
          skillSelectionContext,
          shouldCheckMessageStage: async () => false,
        },
      },
    },
  } as never);
  jest.spyOn(service, "findForTask").mockResolvedValue(
    options.previous
      ? [
          {
            eventId: randomUUID(),
            state: "delivered",
            executorId: options.previous.executorId,
            stageId,
            publicationId,
            assignmentRevision: input.assignmentRevision,
            result: {
              text: JSON.stringify({
                outcome: "selected",
                skillId: options.previous.skill.id,
              }),
            },
          } as IExecution,
        ]
      : [],
  );
  jest
    .spyOn(service as never, "previous")
    .mockResolvedValue(undefined as never);
  const executeStep = jest.fn(async (_input: IDispatch, step: IWorkStep) => {
    const request = step.skillSelection!;
    const picked = options.picked ?? youtube;
    expect(step.operation).toBe("skill-selection");
    expect(step.input.capability).toBe("decision");
    const outcome = verifiedWorkSkill(request, {
      text: JSON.stringify(
        options.outcome
          ? { outcome: options.outcome }
          : { outcome: "selected", skillId: picked.id },
      ),
      decisionAnswer: options.refuse
        ? { type: "refusal", name: "work_skill" }
        : undefined,
    });
    return {
      id: decisionId,
      state: options.pending ? "unknown" : "delivered",
      executorId: assigneeId,
      publicationId,
      stageId,
      assignmentRevision: input.assignmentRevision,
      result: { text: JSON.stringify(outcome) },
    } as IExecution;
  });
  jest
    .spyOn(service as never, "executeStep")
    .mockImplementation(executeStep as never);
  const production = jest.spyOn(service as never, "execute");
  return {
    service,
    executeStep,
    production,
    deliverReply,
    decisionId,
    skillSelectionContext,
  };
}

it.each([
  "Сделай обложку для видео",
  "Сделай обложку для видео. Вот референс на YouTube https://example.com/cover",
  "Сделай обложку в стиле YouTube",
  "Обложка на YouTube как референс",
])(
  "asks a destination and stops before paid production on %s",
  async (question) => {
    const { service, executeStep, production, deliverReply, decisionId } =
      fixture(question);
    await expect(service["runPending"](input)).resolves.toEqual({
      id: decisionId,
      state: "delivered",
    });
    expect(executeStep).toHaveBeenCalledTimes(1);
    expect(production).not.toHaveBeenCalled();
    expect(deliverReply).toHaveBeenCalledWith(
      expect.objectContaining({
        executionId: decisionId,
        skillClarification: true,
        skillSelectionScope: {
          stageId,
          publicationId,
          assigneeId,
          assignmentRevision: 1,
        },
        text: expect.stringMatching(/для какой площадки/i),
      }),
    );
  },
);

it.each([
  "Сделай обложку для VK. Вот пример на YouTube",
  "Сделай обложку для VK как у конкурента",
  "Сделай обложку для нашей группы https://vk.com/example",
])("confirms the destination in %s", async (question) => {
  const { service } = fixture(question, { picked: vk });
  await expect(service.resolveWorkSkill(input)).resolves.toMatchObject({
    kind: "ready",
    skills: { selectedSkillIds: [vk.id] },
  });
});

it("keeps the existing specialization for a revision and allows an explicit switch", async () => {
  const previous = { skill: vk, executorId: assigneeId };
  const revision = fixture("Сделай надпись крупнее", { previous });
  const switchPlatform = fixture("Поменяй обложку для YouTube", { previous });
  await expect(revision.service.resolveWorkSkill(input)).resolves.toMatchObject(
    { kind: "ready", skills: { selectedSkillIds: [vk.id] } },
  );
  await expect(
    switchPlatform.service.resolveWorkSkill(input),
  ).resolves.toMatchObject({
    kind: "ready",
    skills: { selectedSkillIds: [youtube.id] },
  });
});

it("uses an earlier explicit destination without taking over a different employee's specialization", async () => {
  const fromConversation = fixture("Сделай надпись крупнее", {
    earlier: "Для YouTube",
  });
  const assignedToSomeoneElse = fixture("Сделай надпись крупнее", {
    previous: { skill: youtube, executorId: randomUUID() },
  });
  await expect(
    fromConversation.service.resolveWorkSkill(input),
  ).resolves.toMatchObject({
    kind: "ready",
    skills: { selectedSkillIds: [youtube.id] },
  });
  await expect(
    assignedToSomeoneElse.service.resolveWorkSkill(input),
  ).resolves.toMatchObject({ kind: "reply" });
});

it("fails closed on refusal and waits for reconciliation when a request is unresolved", async () => {
  const refusal = fixture("Сделай обложку для YouTube", { refuse: true });
  const unknown = fixture("Сделай обложку для YouTube", { pending: true });
  await expect(refusal.service.resolveWorkSkill(input)).resolves.toMatchObject({
    kind: "reply",
  });
  await expect(unknown.service.resolveWorkSkill(input)).resolves.toMatchObject({
    kind: "blocked",
    state: "unknown",
  });
  expect(unknown.deliverReply).not.toHaveBeenCalled();
});

it("rejects a skill outside the presented profile and skips a changed assignment", async () => {
  const outsideProfile = fixture("Сделай обложку для YouTube", {
    picked: { ...youtube, id: randomUUID() },
  });
  await expect(
    outsideProfile.service.resolveWorkSkill(input),
  ).resolves.toMatchObject({
    kind: "reply",
    text: expect.stringMatching(/не удалось определить/i),
  });
  const reassigned = fixture("Сделай обложку для YouTube");
  await expect(
    reassigned.service.resolveWorkSkill({
      ...input,
      assignmentRevision: input.assignmentRevision + 1,
    }),
  ).rejects.toThrow("The stage changed before skill selection");
  expect(reassigned.executeStep).not.toHaveBeenCalled();
});

it("allows a new independent specialization for a PDF without asking for a platform", async () => {
  const taxes = {
    id: randomUUID(),
    title: "Отчёт по НДС",
    slug: "tax-report",
    description: "Декларация по НДС",
  };
  const balance = {
    id: randomUUID(),
    title: "Баланс",
    slug: "balance-sheet",
    description: "Бухгалтерский баланс",
  };
  const { service } = fixture(
    "Теперь подготовь декларацию по НДС за III квартал в PDF",
    {
      output: "pdf",
      candidates: [taxes, balance],
      previous: { skill: balance, executorId: assigneeId },
      picked: taxes,
    },
  );
  await expect(service.resolveWorkSkill(input)).resolves.toMatchObject({
    kind: "ready",
    skills: { selectedSkillIds: [taxes.id] },
  });
});

it.each([
  "Подготовь отчёт по НДС за III квартал в PDF",
  "Подготовь отчет по НДС за III квартал в формате PDF",
])(
  "retains the declared report before the file format in %s",
  async (question) => {
    const taxes = {
      id: randomUUID(),
      title: "Отчёт по НДС",
      slug: "vat-report",
      description: "Налог на добавленную стоимость",
    };
    const otherReport = {
      id: randomUUID(),
      title: "Отчёт по НДФЛ",
      slug: "income-tax-report",
      description: "Налог на доходы физических лиц",
    };
    const { service, deliverReply } = fixture(question, {
      output: "pdf",
      candidates: [taxes, otherReport],
      picked: taxes,
    });
    await expect(service.resolveWorkSkill(input)).resolves.toMatchObject({
      kind: "ready",
      skills: { selectedSkillIds: [taxes.id] },
    });
    expect(deliverReply).not.toHaveBeenCalled();
  },
);

it("keeps a clear work request without a specialized skill separate from no work", async () => {
  const generic = fixture("Собери подтверждённые заметки", { outcome: "none" });
  const noWork = fixture("Спасибо", { outcome: "no_work" });
  await expect(generic.service.resolveWorkSkill(input)).resolves.toMatchObject({
    kind: "ready",
    skills: { selectedSkillIds: [] },
  });
  const ack = jest.fn().mockResolvedValue(true);
  const reserve = jest.fn();
  Object.assign(noWork.service.modules.rbac.subject.customerWork, {
    stageEntryContinuation: async () => undefined,
    prepareReply: async () => undefined,
    ack,
  });
  Object.assign(noWork.service.modules.rbac.subject, {
    workLedger: { reserve },
  });
  jest.spyOn(noWork.service, "messageLinks", "get").mockReturnValue({
    repository: { forSource: async () => [] },
  } as never);
  noWork.production.mockRestore();

  await expect(noWork.service.dispatch(input)).resolves.toEqual({
    id: noWork.decisionId,
    state: "delivered",
  });
  expect(noWork.deliverReply).toHaveBeenCalledWith(
    expect.objectContaining({
      executionId: noWork.decisionId,
      text: expect.stringMatching(/когда получу задание/i),
    }),
  );
  expect(ack).toHaveBeenCalledWith({ eventId: input.eventId, messageId, failed: false });
  expect(reserve).not.toHaveBeenCalled();
});
