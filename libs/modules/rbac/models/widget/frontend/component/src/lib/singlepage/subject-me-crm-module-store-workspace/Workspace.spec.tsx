/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import type { ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type {
  ICrmWorkspaceFunnel,
  IStoreTaskOptions,
  ICrmWorkspaceTask,
} from "@sps/rbac/models/subject/sdk/model";
import { Workspace } from "./Workspace";

jest.mock("server-only", () => ({}));

const replace = (href: string) => window.history.replaceState({}, "", href);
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

jest.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    ecommerceModuleStoreFind: jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleTaskOptions: jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleFunnelFind: jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleTaskFind: jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleTaskFindById: jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate:
      jest.fn(),
  },
}));

const subject = jest.mocked(subjectApi);
const date = "2026-11-20T10:00:00.000Z";
const funnel: ICrmWorkspaceFunnel = {
  id: "funnel-1",
  createdAt: date,
  updatedAt: date,
  storeId: "store-1",
  revision: 5,
  name: "Обложки",
  slug: "covers",
  kind: "consultation",
  definition: {
    initialStageId: "intake",
    stages: [
      { id: "intake", name: "Подготовка", instruction: "", actions: [] },
    ],
  },
  bindings: { formIds: [] },
};
const options: IStoreTaskOptions = {
  participants: [],
  employees: [],
  canManageEmployees: true,
};
type Execute = ReturnType<
  typeof subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate
>["mutateAsync"];
const execute = jest.fn<ReturnType<Execute>, Parameters<Execute>>();

beforeEach(() => {
  subject.ecommerceModuleStoreFind.mockClear();
  execute.mockReset();
  subject.ecommerceModuleStoreFind.mockReturnValue({
    data: [
      {
        id: funnel.storeId,
        slug: "shop",
        title: "Магазин",
        variants: ["owner"],
      },
    ],
    isSuccess: true,
  } as ReturnType<typeof subject.ecommerceModuleStoreFind>);
  subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions.mockReturnValue({
    data: options,
  } as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions
  >);
  subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFind.mockReturnValue({
    data: { items: [funnel] },
  } as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFind
  >);
  const tasks = {
    data: {
      items: [
        {
          id: "current",
          funnelId: funnel.id,
          stageId: "intake",
          status: "active",
          label: "Текущая задача",
          updatedAt: date,
        },
        {
          id: "historical",
          funnelId: funnel.id,
          stageId: "removed",
          status: "closed",
          label: "Ранняя задача",
          updatedAt: date,
        },
      ],
    },
  } as ReturnType<typeof subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind>;
  subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind.mockImplementation(
    ({ id, params, ecommerceModuleStoreId, reactQueryOptions }) =>
      reactQueryOptions?.enabled &&
      id === "owner-1" &&
      ecommerceModuleStoreId === funnel.storeId &&
      params?.funnelId === funnel.id &&
      !("publicationId" in params)
        ? tasks
        : ({ data: { items: [] as ICrmWorkspaceTask[] } } as ReturnType<
            typeof subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind
          >),
  );
  subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.mockReturnValue(
    {} as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindById
    >,
  );
  subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate.mockReturnValue(
    {
      mutateAsync: execute,
    } as unknown as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdTransitionCreate
    >,
  );
  window.history.replaceState({}, "", "/ru/ecommerce/stores/shop/crm");
});

it.each(["kanban", "table"])(
  "keeps the task and funnel IDs separate in %s view",
  (view) => {
    window.history.replaceState({}, "", "?view=" + view);
    render(
      <Workspace
        widgetId="workspace-widget"
        subjectId="owner-1"
        storeSlug="shop"
        language="ru"
      />,
    );

    const link = screen.getByRole("link", { name: "Текущая задача" });
    const task = link.closest('[data-module="crm"][data-model="task"]');
    expect(task).toHaveAttribute("data-id", "current");
    expect(task).toHaveAttribute(
      "data-variant",
      "subject-me-crm-module-store-workspace",
    );
    expect(
      task?.closest('[data-module="crm"][data-model="funnel"]'),
    ).toHaveAttribute("data-id", funnel.id);
  },
);

it("shows current and historical tasks on the same board when opening a legacy link", () => {
  window.history.replaceState(
    {},
    "",
    "?version=old-publication&view=kanban#store-workspace",
  );
  render(
    <Workspace
      widgetId="workspace-widget"
      subjectId="owner-1"
      storeSlug="shop"
      language="ru"
    />,
  );

  expect(window.location.search).toBe("?view=kanban");
  expect(window.location.hash).toBe("#store-workspace");
  expect(screen.queryByText("Версия")).not.toBeInTheDocument();
  expect(
    within(screen.getByRole("region", { name: "Подготовка" })).getByText(
      "Текущая задача",
    ),
  ).toBeInTheDocument();
  expect(
    within(screen.getByRole("region", { name: "Этап недоступен" })).getByText(
      "Ранняя задача",
    ),
  ).toBeInTheDocument();
});

it("keeps board links within the current store without opening the legacy editor", () => {
  render(
    <Workspace
      widgetId="workspace-widget"
      subjectId="owner-1"
      storeSlug="shop"
      language="ru"
    />,
  );

  const storePath = "/ru/ecommerce/stores/shop";
  expect(
    screen.getByRole("link", { name: "Задачи", current: "page" }),
  ).toHaveAttribute("href", `${storePath}/crm`);
  expect(screen.getByRole("link", { name: "Воронки" })).toHaveAttribute(
    "href",
    `${storePath}/crm/funnels`,
  );
  const accounts = screen.getByRole("link", { name: "Счета" });
  const accountsPath =
    "/ru/rbac/subjects/ecommerce-module/stores/store-1/billing-module/wallets";
  expect(accounts).toHaveAttribute("href", accountsPath);
  for (const link of screen.getAllByRole("link")) {
    const destination = new URL(
      link.getAttribute("href")!,
      window.location.href,
    );
    expect(destination.origin).toBe(window.location.origin);
    expect(
      (link === accounts && destination.pathname === accountsPath) ||
        destination.pathname === storePath ||
        destination.pathname.startsWith(`${storePath}/`),
    ).toBe(true);
    expect(destination.searchParams.get("edit")).not.toBe("1");
  }
  expect(screen.queryByRole("link", { name: "Редактор воронки" })).toBeNull();
  expect(
    screen.queryByRole("textbox", { name: "Название воронки" }),
  ).toBeNull();
});

it("opens only tasks of the shop named in the board URL", () => {
  subject.ecommerceModuleStoreFind.mockImplementation(
    ({ id, params }) =>
      ({
        data:
          id === "owner-1" && params?.storeSlug === "shop"
            ? [
                {
                  id: funnel.storeId,
                  slug: "shop",
                  title: "Магазин",
                  variants: ["owner"],
                },
              ]
            : [
                {
                  id: "store-2",
                  slug: "another-shop",
                  title: "Другой магазин",
                },
              ],
        isSuccess: Boolean(id),
      }) as ReturnType<typeof subject.ecommerceModuleStoreFind>,
  );

  render(
    <Workspace
      widgetId="workspace-widget"
      subjectId="owner-1"
      storeSlug="shop"
      language="ru"
    />,
  );

  expect(
    screen.queryByRole("combobox", { name: "Магазин" }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Текущая задача" })).toHaveAttribute(
    "href",
    "/ru/ecommerce/stores/shop/crm/tasks/current",
  );
  expect(screen.getByRole("link", { name: "Новая задача" })).toHaveAttribute(
    "href",
    "/ru/ecommerce/stores/shop/crm/tasks/new",
  );
  expect(screen.queryByRole("link", { name: "Редактор воронки" })).toBeNull();
});

it("redirects old editor links to the store-scoped funnel", () => {
  window.history.replaceState(
    {},
    "",
    "?edit=1&funnel=funnel-1&testTask=test-task#store-workspace",
  );
  render(
    <Workspace
      widgetId="workspace-widget"
      subjectId="owner-1"
      storeSlug="shop"
      language="ru"
    />,
  );

  expect(
    window.location.pathname + window.location.search + window.location.hash,
  ).toBe("/ru/ecommerce/stores/shop/crm/funnels/covers");
  expect(
    screen.queryByRole("textbox", { name: "Название воронки" }),
  ).toBeNull();
});
