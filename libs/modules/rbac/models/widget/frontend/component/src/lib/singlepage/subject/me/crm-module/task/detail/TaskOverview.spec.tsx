/**
 * @jest-environment jsdom
 *
 * BDD Suite: task details.
 * Given a task and its active stage,
 * When a manager opens the task,
 * Then the stage and its selected model are visible.
 */
import "@testing-library/jest-dom";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ICrmWorkspaceTaskDetail } from "@sps/rbac/models/subject/sdk/model";
import type { ComponentProps, ReactNode } from "react";
import type { IStoreSession } from "../../../ecommerce-module/store/StoreSection";
import { ClientComponent } from "./ClientComponent";
import { TaskOverview } from "./TaskOverview";

const mockUseDetail = jest.fn();
const mockCommand = jest.fn();

jest.mock("@sps/social/models/profile/frontend/component", () => ({
  Component: () => null,
}));
jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: ({ variant }: { variant: string }) => (
    <section aria-label="Переписка" data-variant={variant} />
  ),
}));
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    ecommerceModuleStoreFindByIdCrmModuleTaskFindById: (input: unknown) =>
      mockUseDetail(input),
    ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoin:
      () => ({ mutate: jest.fn() }),
    ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate: () => ({
      mutateAsync: ({ data }: { data: unknown }) => mockCommand(data),
    }),
    ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate: () => ({
      mutateAsync: jest.fn(),
    }),
    ecommerceModuleStoreFindByIdOrderFindByIdCrmModuleTaskFindByIdFulfillmentCreate:
      () => ({ mutateAsync: jest.fn() }),
  },
}));
jest.mock("../../../ecommerce-module/store/StoreSection", () => ({
  StoreSection: ({
    children,
  }: {
    children: (session: IStoreSession) => ReactNode;
  }) =>
    children({
      access: {
        subjectId: "manager-1",
        subject: {
          id: "manager-1",
          slug: "manager-1",
          variant: "default",
          createdAt: new Date(createdAt),
          updatedAt: new Date(createdAt),
        },
        store: {
          id: "store-1",
          slug: "shop",
          title: "Лавка",
          variants: ["owner"],
        },
      },
    }),
}));

const employee = { id: "employee-1", name: "Алиса", profileId: "profile-1" };
const participants = [
  { id: employee.id, name: employee.name, kind: "ai" as const },
  { id: "manager-1", name: "Мария", kind: "human" as const },
];
const createdAt = "2026-11-20T10:00:00.000Z";
const detail: ICrmWorkspaceTaskDetail = {
  canManageTasks: true,
  assignmentCandidates: participants,
  task: {
    id: "task-1",
    storeId: "store-1",
    funnelId: "funnel-1",
    customerId: "customer-1",
    productId: null,
    offerId: null,
    orderId: null,
    offerIds: [],
    orderIds: [],
    stageId: "intake",
    status: "active",
    expectedEvent: null,
    outcome: null,
    revision: 7,
    assigneeId: null,
    assigneeKind: null,
    assignedAgentId: null,
    assignmentRevision: 0,
    assignmentExpiresAt: null,
    waitingRevision: null,
    waitingSince: null,
    deadlineAt: null,
    nextActionAt: null,
    timer: null,
    openingKey: "open-task-1",
    openingDigest: "task-digest",
    label: "Обложка товара",
    customerName: "Анна",
    createdAt,
    updatedAt: createdAt,
  },
  funnel: {
    id: "funnel-1",
    slug: "covers",
    createdAt,
    updatedAt: createdAt,
    storeId: "store-1",
    revision: 5,
    name: "Обложки",
    kind: "consultation",
    definition: {
      initialStageId: "intake",
      stages: [
        { id: "intake", name: "Подготовка", instruction: "", actions: [] },
      ],
    },
    bindings: { formIds: [] },
  },
  history: { items: [], nextCursor: null },
};

beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = jest.fn();
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

function openTask(data = detail) {
  const onAssign = jest.fn().mockResolvedValue(undefined);
  render(
    <TaskOverview
      detail={data}
      storeSlug="shop"
      thread={<p>Переписка задачи</p>}
      language="ru"
      onAssign={onAssign}
      onFulfill={jest.fn()}
    />,
  );
  return onAssign;
}

it.each([
  [undefined, "Модель по умолчанию", "GPT-6.2 Astra"],
  ["gpt-4.1-mini", "Модель этапа", "GPT-4.1 mini"],
] as const)(
  "shows the model for an agent's current stage in the manager view",
  (modelId, label, name) => {
    openTask({
      ...detail,
      task: { ...detail.task, assigneeId: employee.id, assigneeKind: "ai" },
      funnel: {
        ...detail.funnel,
        definition: {
          ...detail.funnel.definition,
          stages: detail.funnel.definition.stages.map((stage) => ({
            ...stage,
            provider: modelId ? { modelId } : undefined,
          })),
        },
      },
    });
    expect(screen.getByText(label)).toBeVisible();
    expect(screen.getByText(name)).toBeVisible();
  },
);

it("assigns an AI employee to an unassigned task and preserves the operation key on retry", async () => {
  const onAssign = openTask().mockRejectedValueOnce(
    new Error("Не удалось назначить исполнителя"),
  );
  expect(screen.getByText("Анна")).toBeInTheDocument();
  const funnel = screen
    .getByText("Подготовка")
    .closest('[data-module="crm"][data-model="funnel"]');
  expect(funnel).toHaveAttribute("data-id", "funnel-1");
  expect(
    funnel?.closest('[data-module="crm"][data-model="task"]'),
  ).toHaveAttribute("data-id", "task-1");
  expect(screen.getByText("Без исполнителя")).toBeInTheDocument();
  const submit = screen.getByRole("button", { name: "Назначить" });
  expect(submit).toBeDisabled();

  const group = within(
    screen.getByRole("radiogroup", { name: "Исполнитель задачи" }),
  );
  const radio = group.getByRole("radio", { name: employee.name });
  expect(
    radio.closest('[data-module="rbac"][data-model="subject"]'),
  ).toHaveAttribute("data-id", employee.id);
  await userEvent.tab();
  await userEvent.click(radio);
  expect(radio).toBeChecked();
  expect(onAssign).not.toHaveBeenCalled();
  expect(submit).toBeEnabled();
  fireEvent.click(submit);

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Не удалось назначить исполнителя",
  );
  expect(onAssign).toHaveBeenCalledTimes(1);
  const [assignment] = onAssign.mock.calls[0];
  expect(assignment).toEqual({
    storeId: "store-1",
    taskId: "task-1",
    expectedRevision: 7,
    assigneeId: employee.id,
    operationKey: expect.any(String),
  });
  expect(submit).toBeEnabled();
  fireEvent.click(submit);

  await waitFor(() => expect(submit).toBeDisabled());
  expect(onAssign).toHaveBeenCalledTimes(2);
  expect(onAssign).toHaveBeenNthCalledWith(2, assignment);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("keeps the conversation visible when task management actions are unavailable", () => {
  openTask({ ...detail, canManageTasks: false });
  expect(screen.getByText("Переписка задачи")).toBeVisible();
  expect(
    screen.queryByRole("radiogroup", { name: "Исполнитель задачи" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Назначить" }),
  ).not.toBeInTheDocument();
});

it("disables the selection and submit controls while an assignment is pending", async () => {
  let finish!: () => void;
  const onAssign = openTask().mockReturnValueOnce(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  const target = screen.getByRole("radio", { name: employee.name });
  fireEvent.click(target);
  fireEvent.click(screen.getByRole("button", { name: "Назначить" }));
  expect(target).toBeDisabled();
  expect(screen.getByRole("button", { name: "Назначаем…" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Назначаем…" }));
  expect(onAssign).toHaveBeenCalledTimes(1);
  finish();
  await waitFor(() => expect(target).not.toBeDisabled());
});

it("shows a pending manager request in the CRM assignment section", () => {
  openTask({ ...detail, awaitingManager: true });
  const assignment = within(
    screen.getByRole("region", { name: "Исполнитель задачи" }),
  );
  expect(assignment.getByText("Ожидает менеджера")).toBeVisible();
});

const funnel: ICrmWorkspaceTaskDetail["funnel"] = {
  ...detail.funnel,
  definition: {
    ...detail.funnel.definition,
    stages: [
      ...detail.funnel.definition.stages,
      { id: "revision", name: "Правки", instruction: "", actions: [] },
      { id: "delivery", name: "Выдача", instruction: "", actions: [] },
      {
        id: "archived",
        name: "Старый этап",
        instruction: "",
        actions: [],
        archived: true,
      },
    ],
  },
};

it("shows recorded stage visits, keeps skipped branches unvisited and names a stage on hover, focus or tap", () => {
  openTask({ ...detail, funnel, visitedStageIds: ["intake", "delivery"] });
  const stages = within(screen.getByRole("list", { name: "Этапы воронки" }));
  const intake = stages.getByRole("button", {
    name: "Подготовка · Текущий этап",
  });
  const revision = stages.getByRole("button", {
    name: "Правки · Задача не была на этапе",
  });
  const delivery = stages.getByRole("button", {
    name: "Выдача · Задача была на этапе",
  });
  expect(intake).toHaveAttribute("aria-current", "step");
  expect(delivery).not.toHaveAttribute("aria-current");
  expect(stages.getAllByRole("button")).toHaveLength(3);
  expect(screen.getByText("Этап 1 из 3 ·")).toBeInTheDocument();

  fireEvent.mouseEnter(revision);
  expect(screen.getByText("Правки")).toBeVisible();
  expect(screen.getByText("Этап 2 из 3 ·")).toBeVisible();
  fireEvent.mouseLeave(revision);
  expect(screen.getByText("Подготовка")).toBeVisible();

  fireEvent.focus(delivery);
  expect(screen.getByText("Выдача")).toBeVisible();
  fireEvent.blur(delivery);
  expect(screen.getByText("Подготовка")).toBeVisible();

  fireEvent.click(delivery);
  expect(screen.getByText("Этап 3 из 3 ·")).toBeVisible();
  expect(screen.getByText("Выдача")).toBeVisible();
});

it("renders the persisted current, completed and required stages independently of the history page", () => {
  openTask({
    ...detail,
    funnel,
    stageStates: {
      intake: "completed",
      revision: "current",
      delivery: "required",
    },
    task: { ...detail.task, stageId: "revision" },
  });
  const stages = within(screen.getByRole("list", { name: "Этапы воронки" }));
  expect(
    stages.getByRole("button", { name: "Подготовка · Этап пройден" }),
  ).toBeVisible();
  expect(
    stages.getByRole("button", { name: "Правки · Текущий этап" }),
  ).toHaveAttribute("aria-current", "step");
  expect(
    stages.getByRole("button", { name: "Выдача · Ожидает выполнения" }),
  ).toBeVisible();
});

it("uses recorded transitions when the detail response has only the history page", () => {
  openTask({
    ...detail,
    funnel,
    history: {
      nextCursor: "5",
      items: [
        {
          id: "return-event",
          taskId: detail.task.id,
          stageId: detail.task.stageId,
          variant: "history",
          queuedAt: null,
          pending: false,
          status: detail.task.status,
          comment: null,
          kind: "transitioned",
          createdAt,
          revision: detail.task.revision,
          assignmentRevision: 0,
          actorKind: "system",
          causeId: null,
          operationKey: "return-to-intake",
          operationDigest: "digest",
          detail: { previousStageId: "delivery", stageId: "intake" },
        },
      ],
    },
  });
  const stages = within(screen.getByRole("list", { name: "Этапы воронки" }));
  expect(
    stages.getByRole("button", { name: "Выдача · Задача была на этапе" }),
  ).toBeVisible();
  expect(
    stages.getByRole("button", { name: "Правки · Задача не была на этапе" }),
  ).toBeVisible();
});

it.each([
  ["completed", "Завершена на этом этапе"],
  ["closed-without-result", "Закрыта на этом этапе"],
] as const)("stops a %s task at its actual last stage", (outcome, label) => {
  openTask({
    ...detail,
    funnel,
    visitedStageIds: ["intake", "revision"],
    task: { ...detail.task, stageId: "revision", status: "closed", outcome },
  });
  const stages = within(screen.getByRole("list", { name: "Этапы воронки" }));
  expect(
    stages.getByRole("button", { name: `Правки · ${label}` }),
  ).toHaveAttribute("aria-current", "step");
  expect(
    stages.getByRole("button", { name: "Выдача · Задача не была на этапе" }),
  ).not.toHaveAttribute("aria-current");
  expect(screen.getByText(label)).toBeVisible();
});

it("shows the current assignee and canceled order without the event or expense lists", () => {
  openTask({
    ...detail,
    task: {
      ...detail.task,
      assigneeId: employee.id,
      assigneeName: employee.name,
      assigneeKind: "ai",
    },
    order: { id: "order-1", status: "canceled", paymentStatus: "paid" },
    costs: [
      {
        id: "transfer-1",
        title: "Перевод клиенту",
        amount: "25",
        status: "Posted",
      },
    ],
  });
  expect(
    screen.getByRole("link", { name: `Профиль · ${employee.name}` }),
  ).toHaveAttribute(
    "href",
    `/ru/ecommerce/stores/shop/employees/${employee.id}`,
  );
  expect(screen.getByRole("radio", { name: employee.name })).toBeChecked();
  expect(screen.getByRole("button", { name: "Назначить" })).toBeVisible();
  expect(screen.getByText("Отменён")).toBeVisible();
  expect(screen.queryByText("Оплачен")).not.toBeInTheDocument();
  expect(screen.queryByText("История и назначения")).not.toBeInTheDocument();
  expect(screen.queryByText("Перевод клиенту")).not.toBeInTheDocument();
});

it.each([
  ["delivered", "Доставлен"],
  ["completed", "Завершён"],
])("shows the shared %s status after delivery", (status, label) => {
  openTask({
    ...detail,
    order: {
      id: "order-1",
      status,
      paymentStatus: "paid",
      originalDelivered: true,
      fulfillment: { state: "delivered", canFulfill: false },
    },
  });
  const order = within(document.getElementById("crm-order-order-1")!);
  expect(order.getByText(label)).toBeVisible();
  expect(order.queryByText("Оригинал выдан")).not.toBeInTheDocument();
});

it("uses the shared status label when a delivered order has no payment or original-delivery evidence", () => {
  openTask({
    ...detail,
    order: { id: "order-1", status: "delivered", paymentStatus: null },
  });
  const order = within(document.getElementById("crm-order-order-1")!);
  expect(order.getByText("Доставлен")).toBeVisible();
  expect(order.queryByText("Оплачен")).not.toBeInTheDocument();
  expect(order.queryByText("Оригинал выдан")).not.toBeInTheDocument();
});

it("assigns only on submit and selects the current participant after the task is updated", async () => {
  const active = {
    ...detail,
    task: {
      ...detail.task,
      assigneeId: employee.id,
      assigneeName: employee.name,
      assigneeKind: "ai" as const,
    },
    thread: {
      id: "thread-1",
      chatId: "chat-1",
      actorProfileId: "actor-profile",
      canSend: false,
      title: "Обсуждение",
    },
  };
  mockCommand.mockClear().mockResolvedValue(undefined);
  mockUseDetail.mockReturnValue({ data: active });
  const store = { id: "store-1", slug: "shop" } as ComponentProps<
    typeof ClientComponent
  >["ecommerceModuleStore"];
  const view = () => (
    <ClientComponent
      widgetId="store-widget"
      crmModuleTaskId={detail.task.id}
      ecommerceModuleStore={store}
      language="ru"
    />
  );
  const { rerender } = render(view());
  const assignee = () =>
    within(screen.getByRole("region", { name: "Исполнитель задачи" }));
  expect(screen.getByRole("region", { name: "Переписка" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Анна" })).toHaveAttribute(
    "href",
    "/ru/ecommerce/stores/shop/customers/customer-1",
  );
  expect(
    screen.getByRole("heading", { name: detail.task.label, level: 1 }),
  ).toBeVisible();
  expect(
    screen.queryByRole("link", { name: "order-1" }),
  ).not.toBeInTheDocument();
  expect(assignee().queryByRole("combobox")).toBeNull();
  expect(screen.queryByRole("button", { name: "Взять в работу" })).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Вернуть исполнителю этапа" }),
  ).toBeNull();
  expect(assignee().getByRole("radio", { name: "Алиса" })).toBeChecked();
  expect(assignee().getAllByRole("radio")).toHaveLength(2);
  expect(
    assignee().getByRole("radio", { name: "Алиса" }),
  ).toHaveAccessibleDescription("ИИ-сотрудник · Текущий");
  expect(assignee().getByRole("button", { name: "Назначить" })).toBeDisabled();

  const user = userEvent.setup();
  await user.click(assignee().getByRole("radio", { name: "Алиса" }));
  await user.keyboard("{ArrowDown>}");
  await waitFor(() =>
    expect(assignee().getByRole("radio", { name: "Мария" })).toBeChecked(),
  );
  await user.keyboard("{/ArrowDown}");
  expect(
    assignee().getByRole("radio", { name: "Алиса" }),
  ).toHaveAccessibleDescription("ИИ-сотрудник · Текущий");
  expect(assignee().getByRole("button", { name: "Назначить" })).toBeEnabled();
  expect(mockCommand).not.toHaveBeenCalled();
  await user.click(assignee().getByRole("button", { name: "Назначить" }));
  expect(mockCommand).toHaveBeenCalledTimes(1);
  expect(mockCommand).toHaveBeenCalledWith({
    assigneeId: "manager-1",
    storeId: "store-1",
    taskId: detail.task.id,
    expectedRevision: 7,
    operationKey: expect.any(String),
  });

  mockUseDetail.mockReturnValue({
    data: {
      ...active,
      order: { id: "order-1", status: "new", paymentStatus: null },
      task: {
        ...active.task,
        assigneeId: "manager-1",
        assigneeName: "Мария",
        assigneeKind: "human",
        revision: 8,
        assignmentRevision: 1,
      },
      thread: { ...active.thread, canSend: true },
    },
  });
  rerender(view());
  expect(
    screen
      .getByRole("link", { name: "order-1" })
      .closest('[data-module="ecommerce"][data-model="order"]'),
  ).toHaveAttribute("data-id", "order-1");
  expect(screen.getByRole("link", { name: "order-1" })).toHaveAttribute(
    "href",
    "/ru/ecommerce/stores/shop/orders/order-1",
  );
  expect(screen.getByText("Новый")).toBeVisible();
  expect(screen.getByRole("region", { name: "Переписка" })).toBeVisible();
  expect(assignee().getByRole("radio", { name: "Мария" })).toBeChecked();
  expect(assignee().getAllByRole("radio")).toHaveLength(2);
  expect(
    assignee().getByRole("radio", { name: "Мария" }),
  ).toHaveAccessibleDescription("Сотрудник магазина · Текущий");
  expect(
    assignee().getByRole("radio", { name: "Алиса" }),
  ).toHaveAccessibleDescription("ИИ-сотрудник");
  expect(assignee().getByRole("button", { name: "Назначить" })).toBeDisabled();
  await user.click(assignee().getByRole("radio", { name: "Алиса" }));
  expect(mockCommand).toHaveBeenCalledTimes(1);
  await user.click(assignee().getByRole("button", { name: "Назначить" }));
  expect(mockCommand).toHaveBeenLastCalledWith({
    assigneeId: employee.id,
    storeId: "store-1",
    taskId: detail.task.id,
    expectedRevision: 8,
    operationKey: expect.any(String),
  });
});

it("does not offer a former assignee or unrelated staff as candidates", () => {
  const onAssign = openTask({
    ...detail,
    assignmentCandidates: [],
    task: {
      ...detail.task,
      assigneeId: "former-employee",
      assigneeName: "Бывший сотрудник",
      assigneeKind: "human",
    },
    thread: {
      id: "thread-1",
      chatId: "chat-1",
      actorProfileId: "actor-profile",
      canSend: false,
      title: "Обсуждение",
    },
  });
  const section = within(
    screen.getByRole("region", { name: "Исполнитель задачи" }),
  );
  expect(section.getByRole("link", { name: "Бывший сотрудник" })).toBeVisible();
  expect(
    section.getByText(
      "В этой переписке нет доступных исполнителей со стороны магазина.",
    ),
  ).toBeVisible();
  expect(section.queryByRole("radiogroup")).toBeNull();
  expect(section.queryByRole("button", { name: "Назначить" })).toBeNull();
  expect(onAssign).not.toHaveBeenCalled();
});

it("keeps the same participant rows and profile links when a task closes", () => {
  const onAssign = openTask({
    ...detail,
    task: {
      ...detail.task,
      assigneeId: employee.id,
      assigneeName: employee.name,
      assigneeKind: "ai",
      status: "closed",
    },
  });
  const section = within(
    screen.getByRole("region", { name: "Исполнитель задачи" }),
  );
  for (const person of participants) {
    const radio = section.getByRole("radio", { name: person.name });
    expect(radio).toBeDisabled();
    expect(radio).toHaveAttribute(
      "aria-checked",
      String(person.id === employee.id),
    );
    expect(
      section.getByRole("link", { name: `Профиль · ${person.name}` }),
    ).toBeVisible();
    fireEvent.click(radio);
  }
  expect(section.queryByRole("button", { name: "Назначить" })).toBeNull();
  expect(onAssign).not.toHaveBeenCalled();
});

it("lets the store manager take over a service chat and return it to its original agent", async () => {
  const agentTask = {
    ...detail.task,
    assigneeId: employee.id,
    assigneeKind: "ai" as const,
    assignedAgentId: employee.id,
  };
  const service = {
    ...detail,
    thread: {
      id: "thread-1",
      chatId: "chat-1",
      actorProfileId: "actor-profile",
      canSend: false,
      title: "Чат",
    },
    funnel: { ...detail.funnel, kind: "individual-service" as const },
  };
  mockCommand.mockReset().mockResolvedValue(undefined);
  const store = { id: "store-1", slug: "shop" } as ComponentProps<
    typeof ClientComponent
  >["ecommerceModuleStore"];
  const view = () => (
    <ClientComponent
      widgetId="store-widget"
      crmModuleTaskId={agentTask.id}
      ecommerceModuleStore={store}
      language="ru"
    />
  );
  mockUseDetail.mockReturnValue({ data: { ...service, task: agentTask } });
  const first = render(view());
  expect(screen.getByRole("radio", { name: employee.name })).toBeChecked();
  expect(screen.getByRole("button", { name: "Сохранить" })).toBeDisabled();
  expect(
    screen.queryByRole("button", { name: "Сменить этап" }),
  ).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("radio", { name: "Мария" }));
  expect(mockCommand).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Сохранить" }));
  await waitFor(() =>
    expect(mockCommand).toHaveBeenCalledWith(
      expect.objectContaining({ assigneeId: "manager-1" }),
    ),
  );
  mockUseDetail.mockReturnValue({
    data: {
      ...service,
      task: {
        ...agentTask,
        assigneeId: "manager-1",
        assigneeKind: "human",
        revision: 8,
        assignmentRevision: 2,
      },
    },
  });
  first.rerender(view());
  expect(screen.getByRole("button", { name: "Сменить этап" })).toBeVisible();
  expect(screen.getByRole("radio", { name: "Мария" })).toBeChecked();
  expect(screen.getByRole("button", { name: "Сохранить" })).toBeDisabled();
  await userEvent.click(screen.getByRole("radio", { name: employee.name }));
  await userEvent.click(screen.getByRole("button", { name: "Сохранить" }));
  await waitFor(() =>
    expect(mockCommand).toHaveBeenLastCalledWith(
      expect.objectContaining({
        assigneeId: employee.id,
        expectedRevision: 8,
      }),
    ),
  );
  mockUseDetail.mockReturnValue({
    data: {
      ...service,
      task: { ...agentTask, revision: 9, assignmentRevision: 3 },
    },
  });
  first.rerender(view());
  expect(screen.getByRole("radio", { name: employee.name })).toBeChecked();
  expect(screen.getByRole("button", { name: "Сохранить" })).toBeDisabled();
  expect(
    screen.queryByRole("button", { name: "Сменить этап" }),
  ).not.toBeInTheDocument();
});
