import {
  newStage,
  type TaskState,
  type WorkflowFixture,
  type Workflow,
  type WorkflowStage,
  type WorkflowTask,
} from "./workflows";

const stages: WorkflowStage[] = [
  {
    ...newStage("intake"),
    title: "Новые",
    instruction:
      "Уточни формат, сюжет и дату выдачи иллюстрации. Запиши требования к исходному файлу.",
    evidence: "В треде есть формат, сюжет и согласованная дата.",
    missingData: "Задай один вопрос по недостающему требованию.",
    transitions: [
      { id: "start-production", event: "manual", destination: "production" },
    ],
    waitFor: "customer-response",
    waitHours: 48,
    reminders: "24",
    silenceOutcome: "closed",
    operations: ["reply", "handoff"],
    assignee: "maria",
  },
  {
    ...newStage("production"),
    title: "В работе",
    instruction: "Собери первую версию иллюстрации и приложи превью к треду.",
    output: "image",
    materials: ["vision"],
    transitions: [
      { id: "open-review", event: "run-completed", destination: "review" },
    ],
    evidence: "К сообщению приложена именованная версия превью.",
    missingData: "Запроси недостающие материалы у клиента.",
    operations: ["reply", "handoff"],
    assignee: "illustration-agent",
  },
  {
    ...newStage("review"),
    title: "На согласовании",
    instruction:
      "Покажи превью и запиши номер принятой версии. Если нужна правка, уточни, что изменить.",
    evidence: "Сообщение клиента содержит номер принятой версии превью.",
    missingData: "Переспроси, какую версию клиент принимает.",
    materials: ["compression"],
    transitions: [
      {
        id: "wait-for-confirmation",
        event: "preview-accepted",
        destination: "confirmation",
      },
    ],
    waitFor: "preview-accepted",
    waitHours: 72,
    reminders: "24, 48",
    silenceOutcome: "closed",
    operations: ["reply", "request-revision", "handoff"],
    assignee: "studio-assistant",
  },
  {
    ...newStage("confirmation"),
    title: "Ожидает подтверждения",
    instruction:
      "Сообщи клиенту, что заказ готов. После подтверждения передай согласованный файл.",
    evidence: "Модуль заказов подтвердил, что файл можно выдать.",
    missingData: "Уточни статус заказа и сообщи его клиенту.",
    transitions: [
      {
        id: "finish-order",
        event: "external-event",
        destination: "completed",
      },
    ],
    waitFor: "external-event",
    waitHours: 72,
    reminders: "48",
    silenceOutcome: "closed",
    operations: ["reply"],
    assignee: "maria",
  },
];

const illustrationWorkflow: Workflow = {
  id: "illustration",
  shopId: "forma",
  title: "Иллюстрация на заказ",
  applicability: "Клиент заказывает иллюстрацию и согласовывает её по превью.",
  goal: "Клиент получает исходный файл согласованной версии.",

  stages: [
    ...stages,
    {
      ...stages[3],
      id: "archived-confirmation",
      title: "Подтверждение вручную",
      archived: true,
    },
  ],
};

const adviceWorkflow: Workflow = {
  id: "advice",
  shopId: "forma",
  title: "Консультация по товару",
  applicability: "Клиент открыл чат из карточки товара.",
  goal: "Клиент получает ответ и при желании переходит к оформлению заказа.",

  stages: [
    {
      ...stages[0],
      instruction:
        "Уточни вопрос клиента и определись, какой товар обсуждается.",
    },
    {
      ...stages[1],
      title: "Отвечаем",
      transitions: [
        {
          id: "finish-consultation",
          event: "run-completed",
          destination: "completed",
        },
      ],
      instruction: "Проверь сведения о товаре и ответь клиенту.",
      output: "chat",
    },
  ],
};

function task(
  id: string,
  label: string,
  customer: string,
  stageId: string,
  assignee: string,
  state: TaskState,
  dueAt?: string,
  waitingFor?: string,
): WorkflowTask {
  return {
    id,
    shopId: illustrationWorkflow.shopId,
    workflowId: illustrationWorkflow.id,

    stageId,
    label,
    customer,
    assignee,
    state,
    dueAt: dueAt && `2026-11-${dueAt}+03:00`,
    waitingFor,
    revision: 2,
    updatedAt: "2026-11-19T10:42:00+03:00",
    history: [
      {
        id: `${id}-received`,
        stageId: "intake",
        actor: "Мария Волкова",
        at: "2026-11-18T11:14:00+03:00",
        reason: "Принято обращение из магазина.",
      },
      ...(stageId === "intake"
        ? []
        : [
            {
              id: `${id}-move`,
              stageId,
              actor: "Мария Волкова",
              at: "2026-11-19T10:42:00+03:00",
              reason: "Требования уточнены, работа передана исполнителю.",
              evidence: "Требования согласованы в треде.",
            },
          ]),
    ],
    assignments: [
      {
        id: `${id}-assignment`,
        assignee,
        at: "2026-11-18T11:14:00+03:00",
        reason: "Исполнитель назначен по правилам этапа.",
      },
    ],
    costs: [],
  };
}

const reviewTask = task(
  "CRM-124",
  "Обложка для журнала «Контур»",
  "Анна Ковалёва",
  "review",
  "studio-assistant",
  "waiting",
  "20T17:00:00",
  "Выбор версии превью",
);
reviewTask.history[1] = {
  ...reviewTask.history[1],
  reason: "Клиент получил две версии превью.",
  evidence: "Превью v1 и v2 приложены к сообщению.",
};
reviewTask.assignments = [
  {
    id: "124-assign-1",
    assignee: "maria",
    at: "2026-11-18T11:14:00+03:00",
    reason: "Менеджер принял поручение.",
  },
  {
    id: "124-assign-2",
    assignee: "studio-assistant",
    at: "2026-11-19T10:42:00+03:00",
    reason: "Мария передала согласование ассистенту.",
  },
];
reviewTask.description =
  "Подготовить иллюстрацию для обложки, согласовать финальную версию с редактором и отправить файл в печать.";
reviewTask.participants = ["studio-assistant", "maria"];
reviewTask.assignmentCandidateIds = ["studio-assistant", "maria"];
reviewTask.thread = {
  id: "thread-124",
  title: "Согласование обложки",
  latestMessage: "Вторая версия ближе к тому, что нужно. Уточню у редактора.",
};
reviewTask.order = {
  id: "418-02",
  title: "Иллюстрация для печати",
  state: "Черновик",
};
reviewTask.costs = [
  {
    id: "RUN-2184",
    at: "2026-11-19T10:39:00+03:00",
    title: "Подготовка ответа · OpenRouter",
    status: "Завершена",
    amount: "12 USD",
    transfer: "12 USD · Мастерская Север → Ассистент студии",
  },
  {
    id: "RUN-2183",
    at: "2026-11-19T10:37:00+03:00",
    title: "Подготовка ответа · OpenRouter",
    status: "Отказ провайдера",
    amount: "0 USD",
  },
];
reviewTask.terms =
  "Посмотрите превью и оплатите счёт. Исходный файл для печати придёт в тот же чат.";
reviewTask.result = {
  version: "v2",
  status: "На согласовании",
  title: "Превью обложки",
};

const oldTask = {
  ...task(
    "CRM-098",
    "Портрет в подарок",
    "Елена Соколова",
    "archived-confirmation",
    "maria",
    "waiting",
    "23T12:00:00",
    "Подтверждение счёта",
  ),

  order: { id: "ЗК-411", title: "Портрет", state: "Ожидает оплаты" },
};

export const demoWorkflows: WorkflowFixture = {
  shops: [
    { id: "forma", title: "Мастерская Север" },
    { id: "prisma", title: "Студия «Призма»" },
  ],
  people: [
    { id: "maria", name: "Мария Волкова", initials: "МВ", kind: "human" },
    { id: "igor", name: "Игорь Орлов", initials: "ИО", kind: "human" },
    {
      id: "studio-assistant",
      payoutWalletId: "00000000-0000-4000-8000-000000006182",
      name: "Ассистент студии",
      initials: "АС",
      kind: "agent",
    },
    {
      id: "illustration-agent",
      payoutWalletId: "00000000-0000-4000-8000-000000006703",
      name: "Агент иллюстраций",
      initials: "АИ",
      kind: "agent",
    },
  ],
  workflows: [
    illustrationWorkflow,
    adviceWorkflow,
    { ...adviceWorkflow, id: "prisma-advice", shopId: "prisma" },
  ],
  tasks: [
    task(
      "CRM-128",
      "Иллюстрация для ноябрьской рассылки",
      "Полина Андреева",
      "intake",
      "maria",
      "active",
      "20T12:00:00",
    ),
    task(
      "CRM-127",
      "Серия иконок для каталога",
      "Павел Сергеев",
      "intake",
      "igor",
      "active",
      "21T14:00:00",
    ),
    {
      ...task(
        "CRM-126",
        "Набор открыток для Winter Market",
        "Денис Корнеев",
        "production",
        "illustration-agent",
        "active",
        "21T18:00:00",
      ),
      order: { id: "ЗК-514", title: "Набор открыток", state: "Черновик" },
    },
    task(
      "CRM-125",
      "Постер для выставки «Берег»",
      "Софья Миронова",
      "production",
      "igor",
      "waiting",
      "22T12:00:00",
      "Фотографии от клиента",
    ),
    reviewTask,
    task(
      "CRM-121",
      "Обложка книги «Время в пути»",
      "Вера Ким",
      "review",
      "studio-assistant",
      "waiting",
      "21T16:00:00",
      "Правки клиента",
    ),
    oldTask,
    {
      ...task(
        "CRM-119",
        "Подбор формата печати",
        "Роман Петров",
        "production",
        "maria",
        "completed",
      ),
      workflowId: "advice",
    },
  ],
};
