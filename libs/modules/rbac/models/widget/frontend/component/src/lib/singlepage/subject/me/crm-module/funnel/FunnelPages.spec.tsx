/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { stageSchema } from "@sps/crm/models/stage/sdk/model";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type {
  ICrmWorkspaceFunnel,
  IStoreCreateFunnelInput,
  IStoreCreateFunnelStageInput,
  IStoreDeleteFunnelStageInput,
  IStoreMoveFunnelStageInput,
  IStoreSaveFunnelSettingsInput,
  IStoreUpdateFunnelStageInput,
} from "@sps/rbac/models/subject/sdk/model";
import type { IModel as IWidget } from "@sps/rbac/models/widget/sdk/model";
import type { ReactNode } from "react";
import { Component as Create } from "./create";
import { Component as Edit } from "./edit";
import { Component as List } from "./list";
import { variant as createVariant } from "./create/interface";
import { variant as editVariant } from "./edit/interface";
import { variant as listVariant } from "./list/interface";

const mockReplace = jest.fn();
const mockPresentationFind = jest.fn();
let mockAuthenticated: boolean;

jest.mock(
  "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/frontend/component",
  () => ({
    Component: ({
      children,
    }: {
      children: ReactNode | ((result: object) => ReactNode);
    }) =>
      typeof children === "function"
        ? children({ data: [{ id: "header-link" }] })
        : children,
  }),
);

jest.mock("server-only", () => ({}));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));
jest.mock("@sps/rbac/models/widget/sdk/client", () => ({
  api: {},
  Provider: jest.fn(),
}));
jest.mock("@sps/rbac/models/widget/sdk/server", () => ({ api: {} }));
jest.mock(
  "@sps/rbac/relations/widgets-to-website-builder-module-widgets/frontend/component",
  () => ({
    Component: (props: {
      variant: string;
      children: ReactNode | ((data: object) => ReactNode);
      apiProps: object;
    }) => {
      if (typeof props.children === "function") {
        mockPresentationFind(props.apiProps);
        return props.children({ data: [{ id: "presentation-link" }] });
      }
      return props.children;
    },
  }),
);
jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: (props: {
    children: (result: object) => ReactNode;
    fallback: ReactNode;
  }) =>
    mockAuthenticated
      ? props.children({ data: { id: "owner" }, authenticated: true })
      : props.fallback,
}));
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    ecommerceModuleStoreFind: jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleTaskOptions: jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleFunnelFind: jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug: jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleTaskFindById: jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleFunnelCreate: jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdate:
      jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate: jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate:
      jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdate:
      jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete:
      jest.fn(),
  },
}));

const subject = jest.mocked(subjectApi);
type TWrite =
  | { kind: "save"; funnel: IStoreCreateFunnelInput }
  | {
      kind: "save-funnel-settings";
      funnel: IStoreSaveFunnelSettingsInput;
    }
  | {
      kind: "save-funnel-stage";
      funnel: IStoreUpdateFunnelStageInput;
    }
  | {
      kind: "move-funnel-stage";
      funnel: IStoreMoveFunnelStageInput;
    }
  | {
      kind: "delete-funnel-stage";
      funnel: IStoreDeleteFunnelStageInput;
    };
const execute = jest.fn<
  Promise<{ kind: TWrite["kind"]; data: ICrmWorkspaceFunnel }>,
  [TWrite]
>();
function showFunnel(data: ICrmWorkspaceFunnel) {
  subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug.mockReturnValue(
    {
      data,
      refetch: async () => ({ data }),
    } as unknown as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug
    >,
  );
}
const date = "2026-11-20T10:00:00.000Z";
const agentId = "10ebbf67-6ecb-4cdf-ac05-b7ef640ab544";
const funnel: ICrmWorkspaceFunnel = {
  id: "funnel-1",
  slug: "persisted-slug",
  createdAt: date,
  updatedAt: date,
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
};
const path = "/ru/ecommerce/stores/shop/crm/funnels";
const widgetProps = {
  dataSource: "props" as const,
  data: { id: "routed-widget" } as IWidget,
  ecommerceModuleStoreSlug: "shop",
  language: "ru",
  isServer: true,
};
const edit = (
  <Edit
    variant={editVariant}
    crmModuleFunnelSlug={funnel.slug}
    {...widgetProps}
  />
);

it("uses the instruction for image handling when editing a former cover stage", async () => {
  const current: ICrmWorkspaceFunnel = {
    ...funnel,
    kind: "individual-service",
    definition: {
      ...funnel.definition,
      stages: funnel.definition.stages.map((stage) => ({
        ...stage,
        defaultAssigneeSubjectId: agentId,
      })),
    },
  };
  showFunnel(current);
  execute.mockResolvedValue({ kind: "save-funnel-stage", data: current });
  render(edit);
  expect(
    screen.queryByRole("combobox", { name: "Исполнитель этапа" }),
  ).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Модель проверки этапа" }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: /GPT-4\.1 mini.*gpt-4\.1-mini/ }),
  );

  const instruction = "Опиши назначение полученного документа.";
  fireEvent.change(screen.getByRole("textbox", { name: "Инструкция" }), {
    target: { value: instruction },
  });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить этап" }));
  expect(await screen.findByText("Этап сохранён.")).toBeVisible();
  const [command] = execute.mock.calls[0];
  expect(command.kind).toBe("save-funnel-stage");
  if (command.kind === "save-funnel-stage") {
    expect(command.funnel.stage.instruction).toBe(instruction);
    expect(command.funnel.stage).toMatchObject({
      defaultAssigneeSubjectId: agentId,
      decisionModelId: "gpt-4.1-mini",
    });
  }
});

beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = jest.fn();
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

async function selectStageEmployee(name: string) {
  fireEvent.click(screen.getByRole("combobox", { name: "Исполнитель этапа" }));
  fireEvent.change(
    await screen.findByRole("combobox", { name: "Поиск исполнителя" }),
    {
      target: { value: name },
    },
  );
  fireEvent.click(await screen.findByRole("option", { name }));
}

beforeEach(() => {
  jest.clearAllMocks();
  execute.mockReset();
  mockAuthenticated = true;
  subject.ecommerceModuleStoreFind.mockReturnValue({
    data: [{ id: funnel.storeId, slug: "shop", title: "Магазин" }],
  } as ReturnType<typeof subject.ecommerceModuleStoreFind>);
  subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions.mockReturnValue({
    data: {
      stageModelsByAssignee: {
        [agentId]: {
          text: ["gpt-6.2-astra"],
          image: [
            "gpt-image-2.5-flare-2026-09-08",
            "gpt-image-2.6-sunburst",
            "gpt-image-2.6-flare",
          ],
          decision: ["gpt-4.1-mini"],
        },
      },
      participants: [
        { id: agentId, name: "Алиса", kind: "ai" },
        {
          id: "606b8573-2d55-4766-a197-42dac827ad1c",
          name: "Владелец",
          kind: "human",
        },
      ],
      employees: [],
      canManageEmployees: true,
    },
  } as unknown as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions
  >);
  subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFind.mockReturnValue({
    data: { items: [funnel], total: 1, nextCursor: null },
  } as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFind
  >);
  showFunnel(funnel);
  subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.mockReturnValue(
    {} as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindById
    >,
  );
  subject.ecommerceModuleStoreFindByIdCrmModuleFunnelCreate.mockReturnValue({
    mutateAsync: ({ data: funnel }: { data: IStoreCreateFunnelInput }) =>
      execute({ kind: "save", funnel }),
  } as unknown as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdCrmModuleFunnelCreate
  >);
  subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdate.mockReturnValue(
    {
      mutateAsync: ({
        data: funnel,
      }: {
        data: IStoreSaveFunnelSettingsInput;
      }) => execute({ kind: "save-funnel-settings", funnel }),
    } as unknown as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdSettingsUpdate
    >,
  );
  subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate.mockReturnValue(
    {
      mutateAsync: ({ data: funnel }: { data: IStoreCreateFunnelStageInput }) =>
        execute({ kind: "save-funnel-stage", funnel }),
    } as unknown as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageCreate
    >,
  );
  subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate.mockReturnValue(
    {
      mutateAsync: ({ data: funnel }: { data: IStoreUpdateFunnelStageInput }) =>
        execute({ kind: "save-funnel-stage", funnel }),
    } as unknown as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdUpdate
    >,
  );
  subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdate.mockReturnValue(
    {
      mutateAsync: ({ data: funnel }: { data: IStoreMoveFunnelStageInput }) =>
        execute({ kind: "move-funnel-stage", funnel }),
    } as unknown as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdPositionUpdate
    >,
  );
  subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete.mockReturnValue(
    {
      mutateAsync: ({ data: funnel }: { data: IStoreDeleteFunnelStageInput }) =>
        execute({ kind: "delete-funnel-stage", funnel }),
    } as unknown as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindByIdStageFindByIdDelete
    >,
  );
});

it("uses the routed widget's presentation and links to the saved funnel slug", () => {
  subject.ecommerceModuleStoreFind.mockImplementation(
    ({ id: subjectId, params }) =>
      ({
        data:
          subjectId === "owner" &&
          params?.storeSlug === widgetProps.ecommerceModuleStoreSlug
            ? [
                {
                  id: "other-store",
                  slug: "other-shop",
                  title: "Другой магазин",
                },
                {
                  id: funnel.storeId,
                  slug: params.storeSlug,
                  title: "Магазин",
                },
              ]
            : [],
      }) as ReturnType<typeof subject.ecommerceModuleStoreFind>,
  );
  subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFind.mockImplementation(
    ({ id, params, ecommerceModuleStoreId }) =>
      ({
        data:
          id === "owner" && ecommerceModuleStoreId === funnel.storeId
            ? { items: [funnel], total: 1, nextCursor: null }
            : { items: [], total: 0, nextCursor: null },
      }) as ReturnType<
        typeof subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFind
      >,
  );
  render(<List variant={listVariant} {...widgetProps} />);

  expect(mockPresentationFind).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [{ column: "widgetId", method: "eq", value: "routed-widget" }],
      },
    },
  });
  const funnelLink = screen.getByRole("link", { name: funnel.name });
  expect(
    funnelLink.closest('[data-module="crm"][data-model="funnel"]'),
  ).toHaveAttribute("data-id", funnel.id);
  expect(funnelLink.closest("li")).toHaveAttribute("data-variant", listVariant);
  expect(funnelLink).toHaveAttribute("href", `${path}/${funnel.slug}`);
  expect(funnelLink).toHaveAccessibleDescription("Этапов: 1");
  expect(screen.getByRole("link", { name: "Новая воронка" })).toHaveAttribute(
    "href",
    `${path}/new`,
  );
  expect(
    screen.queryByRole("textbox", { name: "Название воронки" }),
  ).toBeNull();
});

it("saves the routed funnel revision without asking the owner to select products", async () => {
  const name = "Новые обложки";
  subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFind.mockReturnValue({
    data: { items: [] as ICrmWorkspaceFunnel[], total: 0, nextCursor: null },
  } as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFind
  >);
  subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug.mockImplementation(
    ({ id, params, ecommerceModuleStoreId }) => {
      const data =
        id === "owner" &&
        ecommerceModuleStoreId === funnel.storeId &&
        params?.funnelSlug === funnel.slug
          ? funnel
          : undefined;
      return {
        data,
        refetch: async () => ({ data }),
      } as unknown as ReturnType<
        typeof subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug
      >;
    },
  );
  execute.mockResolvedValue({
    kind: "save-funnel-settings",
    data: { ...funnel, name, revision: 6 },
  });
  render(edit);

  const nameInput = screen.getByRole("textbox", { name: "Название воронки" });
  expect(nameInput).toHaveValue(funnel.name);
  expect(nameInput.closest('[data-model="funnel"]')).toHaveAttribute(
    "data-id",
    funnel.id,
  );
  expect(screen.queryByText("Товары воронки")).not.toBeInTheDocument();
  fireEvent.change(nameInput, {
    target: { value: name },
  });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить настройки" }));

  expect(
    await screen.findByText("Настройки воронки сохранены."),
  ).toBeInTheDocument();
  expect(execute).toHaveBeenCalledTimes(1);
  expect(execute).toHaveBeenCalledWith({
    kind: "save-funnel-settings",
    funnel: expect.objectContaining({
      storeId: funnel.storeId,
      funnelId: funnel.id,
      name,
      expectedRevision: 5,
    }),
  });
});

it("waits for sign-in before reading shop data and blocks editing when access is denied", () => {
  mockAuthenticated = false;
  const { unmount } = render(edit);

  expect(
    screen.getByText("Войдите в аккаунт, чтобы открыть воронки магазина."),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("textbox", { name: "Название воронки" }),
  ).not.toBeInTheDocument();
  expect(subject.ecommerceModuleStoreFind).not.toHaveBeenCalled();
  expect(
    subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug,
  ).not.toHaveBeenCalled();

  unmount();
  mockAuthenticated = true;
  subject.ecommerceModuleStoreFind.mockReturnValue({
    isError: true,
    error: { status: 403 },
  } as unknown as ReturnType<typeof subject.ecommerceModuleStoreFind>);
  render(edit);

  expect(screen.getByRole("alert")).toHaveTextContent(
    "Нет доступа к воронкам этого магазина.",
  );
  expect(
    screen.queryByRole("textbox", { name: "Название воронки" }),
  ).not.toBeInTheDocument();
  expect(
    subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug,
  ).not.toHaveBeenCalled();
});

it("retries with the same creation key and opens the saved funnel route", async () => {
  const name = "Новая воронка";
  const slug = "another-persisted-slug";
  execute
    .mockRejectedValueOnce(new Error("Воронку не удалось сохранить."))
    .mockResolvedValueOnce({
      kind: "save",
      data: { ...funnel, id: "funnel-2", name, slug },
    });
  render(<Create variant={createVariant} {...widgetProps} />);
  expect(
    screen
      .getByRole("textbox", { name: "Название воронки" })
      .closest('[data-model="funnel"]'),
  ).toBeNull();

  fireEvent.change(screen.getByRole("textbox", { name: "Название воронки" }), {
    target: { value: name },
  });
  fireEvent.click(
    screen.getByRole("combobox", { name: "ИИ-сотрудник воронки" }),
  );
  expect(screen.queryByRole("option", { name: "Владелец" })).toBeNull();
  fireEvent.click(await screen.findByRole("option", { name: "Алиса" }));
  const create = screen.getByRole("button", { name: "Создать воронку" });
  fireEvent.click(create);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Воронку не удалось сохранить.",
  );
  fireEvent.click(create);

  expect(await screen.findByText("Воронка сохранена.")).toBeInTheDocument();
  const [first] = execute.mock.calls[0];
  expect(first).toEqual({
    kind: "save",
    funnel: expect.objectContaining({ name, operationKey: expect.any(String) }),
  });
  expect(execute).toHaveBeenNthCalledWith(2, first);
  expect(mockReplace).toHaveBeenCalledWith(`${path}/${slug}`);
});

it("edits the funnel without opening or starting a test task", async () => {
  const instruction = "Уточните требования клиента.";
  execute.mockResolvedValue({
    kind: "save-funnel-stage",
    data: {
      ...funnel,
      revision: 6,
      definition: {
        ...funnel.definition,
        stages: [{ ...funnel.definition.stages[0], instruction }],
      },
    },
  });
  render(edit);
  fireEvent.change(screen.getByRole("textbox", { name: "Инструкция" }), {
    target: { value: instruction },
  });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить этап" }));

  expect(await screen.findByText("Этап сохранён.")).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Инструкция" })).toHaveValue(
    instruction,
  );
  expect(execute.mock.calls.map(([command]) => command.kind)).toEqual([
    "save-funnel-stage",
  ]);
  expect(screen.queryByRole("button", { name: "Запустить тест" })).toBeNull();
});

it("links to employee creation when no one can be assigned to the stage", () => {
  const current =
    subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions.getMockImplementation()?.(
      { id: "owner", ecommerceModuleStoreId: funnel.storeId },
    );
  subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions.mockReturnValue({
    ...current,
    data: { ...current?.data, participants: [] },
  } as unknown as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions
  >);
  render(<Create variant={createVariant} {...widgetProps} />);
  fireEvent.change(screen.getByRole("textbox", { name: "Название воронки" }), {
    target: { value: "Обложки" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Создать воронку" }));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Выберите ИИ-сотрудника для воронки.",
  );
  expect(
    screen.getByRole("link", { name: "Добавить сотрудника" }),
  ).toHaveAttribute("href", "/ru/ecommerce/stores/shop/employees/new");
  expect(execute).not.toHaveBeenCalled();
});

it("defaults to Astra High and saves an explicit Medium selection", async () => {
  execute.mockResolvedValue({ kind: "save-funnel-stage", data: funnel });
  render(edit);

  const model = screen.getByRole("button", { name: "Используемая модель" });
  expect(model).toHaveTextContent("Авто · GPT-6.2 Astra · Высокий");
  expect(screen.queryByRole("button", { name: "Архивировать" })).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Режим рассуждения" }),
  ).toBeNull();
  fireEvent.click(model);
  const search = await screen.findByRole("searchbox", { name: "Поиск модели" });
  fireEvent.change(search, { target: { value: "unknown-model" } });
  expect(screen.getByRole("status")).toHaveTextContent("Модели не найдены");
  fireEvent.change(search, { target: { value: "gpt-5.4-mini-2026-03-17" } });
  expect(
    screen.getByRole("button", { name: /GPT-5\.4 mini.*gpt-5\.4-mini-2026/ }),
  ).toBeInTheDocument();
  fireEvent.change(search, { target: { value: "astra" } });
  fireEvent.click(screen.getByRole("button", { name: /^GPT-6\.2 Astra/ }));

  const reasoning = screen.getByRole("button", { name: "Режим рассуждения" });
  expect(reasoning).toHaveTextContent("Высокий");
  expect(model).not.toHaveAccessibleDescription(/применяется выбор клиента/);
  fireEvent.keyDown(reasoning, { key: "Enter" });
  const medium = await screen.findByRole("menuitemradio", {
    name: "Средний",
  });
  expect(screen.getAllByRole("menuitemradio")).toHaveLength(2);
  expect(
    screen.getByRole("menuitemradio", { name: "Высокий" }),
  ).toHaveAttribute("aria-checked", "true");
  fireEvent.click(medium);
  expect(reasoning).toHaveTextContent("Средний");
  fireEvent.click(screen.getByRole("button", { name: "Сохранить этап" }));

  expect(await screen.findByText("Этап сохранён.")).toBeInTheDocument();
  expect(execute.mock.calls[0][0]).toMatchObject({
    kind: "save-funnel-stage",
    funnel: {
      stage: {
        provider: { modelId: "gpt-6.2-astra", reasoning: "medium" },
      },
    },
  });
});

it("keeps the saved legacy model and effort when editing an existing funnel", async () => {
  const provider = {
    modelId: "gpt-5.4-mini-2026-03-17",
    reasoning: "low",
  } as const;
  const saved = {
    ...funnel,
    definition: {
      ...funnel.definition,
      stages: [{ ...funnel.definition.stages[0], provider }],
    },
  };
  showFunnel(saved);
  execute.mockResolvedValue({ kind: "save-funnel-stage", data: saved });
  render(edit);

  expect(
    screen.getByRole("button", { name: "Используемая модель" }),
  ).toHaveTextContent(provider.modelId);
  expect(screen.getByText("Режим рассуждения · Низкий")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Режим рассуждения" }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Сохранить этап" }));

  expect(await screen.findByText("Этап сохранён.")).toBeInTheDocument();
  expect(execute.mock.calls[0][0]).toMatchObject({
    kind: "save-funnel-stage",
    funnel: { stage: { provider } },
  });
});

it("offers the employee's image models and saves the exact API ID", async () => {
  const imageFunnel: ICrmWorkspaceFunnel = {
    ...funnel,
    kind: "individual-service",
    definition: {
      ...funnel.definition,
      stages: [
        {
          ...funnel.definition.stages[0],
          defaultAssigneeSubjectId: agentId,
          output: "image",
        },
      ],
    },
  };
  showFunnel(imageFunnel);
  execute.mockResolvedValue({ kind: "save-funnel-stage", data: imageFunnel });
  render(edit);

  expect(screen.getByLabelText("Формат результата")).toHaveTextContent(
    "Изображение",
  );
  const model = screen.getByRole("button", { name: "Используемая модель" });
  expect(model).toHaveTextContent(/^Авто$/);
  fireEvent.click(model);
  expect(screen.queryByRole("button", { name: /^GPT-6\.2 Astra/ })).toBeNull();
  expect(
    screen.getByRole("button", {
      name: /GPT-Image-2\.5 Flare.*gpt-image-2\.5-flare-2026-09-08/,
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: /GPT-Image-2\.6 Flare/ }),
  ).toBeInTheDocument();
  fireEvent.click(
    await screen.findByRole("button", {
      name: /GPT-Image-2\.6 Sunburst.*OpenAI API.*gpt-image-2\.6-sunburst/,
    }),
  );
  expect(model).toHaveTextContent(
    /GPT-Image-2\.6 Sunburst.*gpt-image-2\.6-sunburst/,
  );
  expect(
    screen.queryByRole("button", { name: "Режим рассуждения" }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Сохранить этап" }));
  expect(await screen.findByText("Этап сохранён.")).toBeInTheDocument();
  expect(execute.mock.calls[0][0]).toMatchObject({
    kind: "save-funnel-stage",
    funnel: {
      stage: { provider: { modelId: "gpt-image-2.6-sunburst" } },
    },
  });
});

it("uses the route language for the model picker and hint", async () => {
  render(
    <Edit
      variant={editVariant}
      crmModuleFunnelSlug={funnel.slug}
      {...widgetProps}
      language="en"
    />,
  );
  const model = screen.getByRole("button", { name: "Model in use" });
  expect(model).toHaveTextContent("Auto · GPT-6.2 Astra · High");
  expect(model).toHaveAccessibleDescription(
    /Auto uses the customer's selection when available/,
  );
  fireEvent.click(model);
  expect(
    await screen.findByRole("searchbox", { name: "Search models" }),
  ).toBeInTheDocument();
});

function showStages(names: string[], archivedId?: string) {
  const stages = names.map((name, index) => ({
    id: String(index),
    name,
    instruction: "",
    actions: [],
    archived: String(index) === archivedId,
  }));
  const current = {
    ...funnel,
    definition: { initialStageId: stages[0].id, stages },
  };
  showFunnel(current);
  render(edit);
  return {
    current,
    stages,
    sidebar: within(screen.getByRole("complementary", { name: "Этапы" })),
  };
}

it("saves the stage condition and settings independently while preserving the neighbouring draft", async () => {
  const { current, stages, sidebar } = showStages(["Палитра", "Шрифт"]);
  const condition = "Клиент подтвердил палитру.";
  const name = "Весенняя коллекция";
  const updatedStageName = "Типографика";
  const next = {
    ...current,
    revision: 6,
    definition: {
      ...current.definition,
      stages: [
        { ...stages[0], evidenceInstruction: condition },
        { ...stages[1], name: updatedStageName },
      ],
    },
  };
  execute.mockResolvedValueOnce({ kind: "save-funnel-stage", data: next });
  execute.mockResolvedValueOnce({
    kind: "save-funnel-settings",
    data: { ...next, name, revision: 7 },
  });
  expect(screen.queryByText("Переходы между этапами")).not.toBeInTheDocument();
  const title = screen.getByRole("textbox", { name: "Название воронки" });
  fireEvent.change(title, { target: { value: name } });
  fireEvent.click(sidebar.getByRole("button", { name: "Шрифт" }));
  const instruction = "Согласовать гарнитуру";
  fireEvent.change(screen.getByRole("textbox", { name: "Инструкция" }), {
    target: { value: instruction },
  });
  fireEvent.click(sidebar.getByRole("button", { name: "Палитра" }));
  fireEvent.change(
    screen.getByRole("textbox", {
      name: "Когда переходить к следующему этапу",
    }),
    { target: { value: condition } },
  );
  fireEvent.click(screen.getByRole("button", { name: "Сохранить этап" }));
  expect(await screen.findByText("Этап сохранён.")).toBeVisible();
  expect(execute).toHaveBeenCalledWith({
    kind: "save-funnel-stage",
    funnel: {
      storeId: current.storeId,
      funnelId: current.id,
      expectedRevision: 5,
      stage: expect.objectContaining({
        id: "0",
        evidenceInstruction: condition,
      }),
    },
  });
  expect(title).toHaveValue(name);
  fireEvent.click(sidebar.getByRole("button", { name: updatedStageName }));
  expect(screen.getByRole("textbox", { name: "Инструкция" })).toHaveValue(
    instruction,
  );
  fireEvent.click(screen.getByRole("button", { name: "Сохранить настройки" }));
  expect(await screen.findByText("Настройки воронки сохранены.")).toBeVisible();
  expect(execute).toHaveBeenCalledWith(
    expect.objectContaining({
      kind: "save-funnel-settings",
      funnel: expect.objectContaining({
        storeId: current.storeId,
        funnelId: current.id,
        expectedRevision: 6,
        name,
      }),
    }),
  );
  expect(title).toHaveValue(name);
  expect(screen.getByRole("textbox", { name: "Инструкция" })).toHaveValue(
    instruction,
  );
  expect(sidebar.getByRole("button", { name: updatedStageName })).toBeVisible();
  fireEvent.click(sidebar.getByRole("button", { name: "Палитра" }));
  expect(
    screen.getByRole("textbox", {
      name: "Когда переходить к следующему этапу",
    }),
  ).toHaveValue(condition);
});

it("saves a reminder edit alongside changes received from another editor", async () => {
  const waiting = {
    expectedEvent: "message" as const,
    deadlineSeconds: 48 * 3600,
    reminderSeconds: [12 * 3600],
    completionEvidence: [],
  };
  const initialStage = { ...funnel.definition.stages[0], waiting };
  const initial = {
    ...funnel,
    definition: { ...funnel.definition, stages: [initialStage] },
  };
  const updatedStage = {
    ...initialStage,
    instruction: "Новая инструкция",
    waiting: { ...waiting, deadlineSeconds: 72 * 3600 },
  };
  const updated = {
    ...initial,
    revision: 6,
    definition: {
      ...initial.definition,
      stages: [updatedStage],
    },
  };
  subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug.mockReturnValue(
    {
      data: initial,
      refetch: async () => ({ data: updated }),
    } as unknown as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug
    >,
  );
  execute.mockResolvedValue({
    kind: "save-funnel-stage",
    data: {
      ...updated,
      revision: 7,
      definition: {
        ...updated.definition,
        stages: [
          {
            ...updatedStage,
            waiting: { ...updatedStage.waiting, reminderSeconds: [16 * 3600] },
          },
        ],
      },
    },
  });
  render(edit);
  fireEvent.change(
    screen.getByRole("textbox", { name: "Напоминания через, ч" }),
    { target: { value: "16" } },
  );
  fireEvent.click(screen.getByRole("button", { name: "Сохранить этап" }));
  expect(await screen.findByText("Этап сохранён.")).toBeVisible();
  expect(execute).toHaveBeenCalledWith({
    kind: "save-funnel-stage",
    funnel: expect.objectContaining({
      expectedRevision: 6,
      stage: expect.objectContaining({
        instruction: "Новая инструкция",
        waiting: {
          ...waiting,
          deadlineSeconds: 72 * 3600,
          reminderSeconds: [16 * 3600],
        },
      }),
    }),
  });
  expect(screen.getByRole("textbox", { name: "Инструкция" })).toHaveValue(
    "Новая инструкция",
  );
  expect(
    screen.getByRole("spinbutton", { name: "Срок ожидания, ч" }),
  ).toHaveValue(72);
  expect(
    screen.getByRole("textbox", { name: "Напоминания через, ч" }),
  ).toHaveValue("16");
});

it("persists keyboard and pointer moves immediately using the latest revision", async () => {
  const { current, stages, sidebar } = showStages([
    "Приём",
    "Макет",
    "Проверка",
  ]);
  execute.mockResolvedValueOnce({
    kind: "move-funnel-stage",
    data: {
      ...current,
      revision: 6,
      definition: {
        initialStageId: "1",
        stages: [stages[1], stages[0], stages[2]],
      },
    },
  });
  execute.mockResolvedValueOnce({
    kind: "move-funnel-stage",
    data: {
      ...current,
      revision: 7,
      definition: {
        initialStageId: "0",
        stages: [stages[0], stages[2], stages[1]],
      },
    },
  });
  const order = () =>
    sidebar.getAllByRole("listitem").map((row) => row.textContent);
  const handle = sidebar.getByRole("button", {
    name: "Изменить позицию этапа «Макет»",
  });
  handle.focus();
  fireEvent.keyDown(handle, { key: "ArrowUp" });
  expect(await screen.findByText("Порядок этапов сохранён.")).toBeVisible();
  expect(order()).toEqual(["Макет", "Приём", "Проверка"]);
  expect(execute).toHaveBeenNthCalledWith(1, {
    kind: "move-funnel-stage",
    funnel: {
      storeId: current.storeId,
      funnelId: current.id,
      expectedRevision: 5,
      stageId: "1",
      targetStageId: "0",
    },
  });
  fireEvent.keyDown(handle, { key: "ArrowUp" });
  expect(execute).toHaveBeenCalledTimes(1);
  const target = sidebar.getByRole("button", { name: "Проверка" });
  const original = Object.getOwnPropertyDescriptor(
    document,
    "elementFromPoint",
  );
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: () => target,
  });
  Object.defineProperty(handle, "setPointerCapture", {
    configurable: true,
    value: jest.fn(),
  });
  function pointer(type: string) {
    return Object.assign(new MouseEvent(type, { bubbles: true, button: 0 }), {
      pointerId: 2,
      isPrimary: true,
      pointerType: "touch",
    });
  }
  try {
    fireEvent(handle, pointer("pointerdown"));
    fireEvent(handle, pointer("pointerup"));
    await waitFor(() =>
      expect(order()).toEqual(["Приём", "Проверка", "Макет"]),
    );
    expect(execute).toHaveBeenNthCalledWith(2, {
      kind: "move-funnel-stage",
      funnel: {
        storeId: current.storeId,
        funnelId: current.id,
        expectedRevision: 6,
        stageId: "1",
        targetStageId: "2",
      },
    });
  } finally {
    if (original) Object.defineProperty(document, "elementFromPoint", original);
    else Reflect.deleteProperty(document, "elementFromPoint");
  }
});

it("confirms deletion of a saved stage and moves its open tasks to the chosen active stage", async () => {
  const { current, stages, sidebar } = showStages(
    ["Приём", "Сбор", "Проверка", "Старый этап"],
    "3",
  );
  execute.mockResolvedValue({
    kind: "delete-funnel-stage",
    data: {
      ...current,
      revision: 6,
      definition: { initialStageId: "1", stages: stages.slice(1) },
    },
  });
  const remove = screen.getByRole("button", { name: "Удалить этап" });
  fireEvent.click(remove);
  fireEvent.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "Отмена",
    }),
  );
  expect(execute).not.toHaveBeenCalled();
  expect(sidebar.getByRole("button", { name: "Приём" })).toBeVisible();
  fireEvent.click(remove);
  const dialog = within(screen.getByRole("alertdialog"));
  const destination = dialog.getByRole("combobox", {
    name: "Перевести открытые задачи на этап",
  });
  fireEvent.keyDown(destination, { key: "Enter" });
  expect(screen.queryByRole("option", { name: "Приём" })).toBeNull();
  expect(screen.queryByRole("option", { name: /Старый этап/ })).toBeNull();
  fireEvent.keyDown(await screen.findByRole("option", { name: "Проверка" }), {
    key: "Enter",
  });
  fireEvent.click(dialog.getByRole("button", { name: "Подтвердить удаление" }));
  expect(await screen.findByText("Этап удалён.")).toBeVisible();
  expect(execute).toHaveBeenCalledWith({
    kind: "delete-funnel-stage",
    funnel: {
      storeId: current.storeId,
      funnelId: current.id,
      expectedRevision: 5,
      stageId: "0",
      targetStageId: "2",
    },
  });
  expect(sidebar.queryByRole("button", { name: "Приём" })).toBeNull();
  expect(sidebar.getByRole("button", { name: "Проверка" })).toBeVisible();
});

it("retries a rejected deletion in its dialog without hiding the stage or changing the destination", async () => {
  const { current, stages, sidebar } = showStages([
    "Приём",
    "Сбор",
    "Проверка",
  ]);
  execute.mockRejectedValueOnce(new Error("Изменения не сохранены."));
  execute.mockResolvedValueOnce({
    kind: "delete-funnel-stage",
    data: {
      ...current,
      revision: 6,
      definition: { initialStageId: "1", stages: stages.slice(1) },
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "Удалить этап" }));
  const dialog = within(screen.getByRole("alertdialog"));
  const destination = dialog.getByRole("combobox", {
    name: "Перевести открытые задачи на этап",
  });
  fireEvent.keyDown(destination, { key: "Enter" });
  fireEvent.keyDown(await screen.findByRole("option", { name: "Проверка" }), {
    key: "Enter",
  });
  const confirm = dialog.getByRole("button", { name: "Подтвердить удаление" });
  fireEvent.click(confirm);
  expect(await dialog.findByRole("alert")).toHaveTextContent(
    "Изменения не сохранены.",
  );
  expect(destination).toHaveTextContent("Проверка");
  expect(sidebar.getAllByRole("listitem", { hidden: true })).toHaveLength(3);
  fireEvent.click(confirm);
  expect(await screen.findByText("Этап удалён.")).toBeVisible();
  expect(execute.mock.calls[1][0]).toEqual(execute.mock.calls[0][0]);
  expect(sidebar.getAllByRole("listitem")).toHaveLength(2);
});

it("appends a new stage through its own save and treats the returned stage as persisted", async () => {
  const employeeId = "630c718b-f4e6-4dfa-b733-3d06287fc262";
  const options = subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions({
    id: "owner",
    ecommerceModuleStoreId: funnel.storeId,
  });
  subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions.mockReturnValue({
    ...options,
    data: {
      ...options.data!,
      participants: [{ id: employeeId, name: "Владелец", kind: "human" }],
    },
  } as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions
  >);
  const { current, stages, sidebar } = showStages(["Приём"]);
  execute.mockImplementationOnce(async (command) => {
    if (command.kind !== "save-funnel-stage")
      throw new Error("Expected a stage save");
    return {
      kind: command.kind,
      data: {
        ...current,
        revision: 6,
        definition: {
          ...current.definition,
          stages: [...stages, stageSchema.parse(command.funnel.stage)],
        },
      },
    };
  });
  fireEvent.click(sidebar.getByRole("button", { name: "Добавить этап" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Название этапа" }), {
    target: { value: "Проверка" },
  });
  await selectStageEmployee("Владелец");
  fireEvent.click(screen.getByRole("button", { name: "Сохранить этап" }));
  expect(await screen.findByText("Этап сохранён.")).toBeVisible();
  expect(execute).toHaveBeenCalledWith({
    kind: "save-funnel-stage",
    funnel: {
      storeId: current.storeId,
      funnelId: current.id,
      expectedRevision: 5,
      stage: expect.objectContaining({
        id: expect.any(String),
        name: "Проверка",
        defaultAssigneeSubjectId: employeeId,
      }),
    },
  });
  expect(
    sidebar.getAllByRole("listitem").map((row) => row.textContent),
  ).toEqual(["Приём", "Проверка"]);
  fireEvent.click(screen.getByRole("button", { name: "Удалить этап" }));
  expect(screen.getByRole("alertdialog")).toHaveAccessibleName(
    "Удалить этап «Проверка»?",
  );
  expect(execute).toHaveBeenCalledTimes(1);
});

it("confirms before discarding a draft and protects the only remaining active stage", () => {
  const { sidebar } = showStages(["Приём"]);
  expect(screen.getByRole("button", { name: "Удалить этап" })).toBeDisabled();
  fireEvent.click(sidebar.getByRole("button", { name: "Добавить этап" }));
  expect(sidebar.getByRole("button", { name: "Новый этап" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Удалить этап" }));
  const dialog = within(screen.getByRole("alertdialog"));
  expect(dialog.queryByRole("combobox")).toBeNull();
  fireEvent.click(dialog.getByRole("button", { name: "Отмена" }));
  expect(sidebar.getByRole("button", { name: "Новый этап" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Удалить этап" }));
  fireEvent.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "Подтвердить удаление",
    }),
  );
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(sidebar.queryByRole("button", { name: "Новый этап" })).toBeNull();
  expect(screen.getByRole("button", { name: "Удалить этап" })).toBeDisabled();
  expect(execute).not.toHaveBeenCalled();
});

it("preserves work operations when editing an individual service stage", async () => {
  const current: ICrmWorkspaceFunnel = {
    ...funnel,
    kind: "individual-service",
    definition: {
      ...funnel.definition,
      stages: [
        {
          ...funnel.definition.stages[0],
          defaultAssigneeSubjectId: agentId,
          operations: ["knowledge-search"],
        },
      ],
    },
  };
  showFunnel(current);
  execute.mockResolvedValue({ kind: "save-funnel-stage", data: current });
  render(edit);
  fireEvent.click(screen.getByRole("button", { name: "Сохранить этап" }));
  expect(await screen.findByText("Этап сохранён.")).toBeVisible();
  const [command] = execute.mock.calls[0];
  expect(
    command.kind === "save-funnel-stage" && command.funnel.stage,
  ).toMatchObject({
    operations: ["knowledge-search"],
  });
});
