/** @jest-environment jsdom */
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Component as Execution } from "@sps/rbac/models/execution/frontend/component";
import { api } from "@sps/rbac/models/execution/sdk/client";
import type { IModel } from "@sps/rbac/models/execution/sdk/model";
import { SubjectExecutions } from "@sps/rbac/relations/subjects-to-executions/frontend/component";
import { api as subjectsToExecutionsApi } from "@sps/rbac/relations/subjects-to-executions/sdk/client";
import { api as executionsToCrmModuleTasksToStagesApi } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/sdk/client";
import { api as executionsToBillingModuleTransactionsApi } from "@sps/rbac/relations/executions-to-billing-module-transactions/sdk/client";

const mockReplace = jest.fn();
const mockDelete = jest.fn();
const mockUpdate = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

jest.mock("@sps/rbac/models/execution/sdk/client", () => {
  const actual = jest.requireActual("@sps/rbac/models/execution/sdk/client");
  return {
    ...actual,
    useUpdateAdminRecord: () => ({ mutate: mockUpdate, status: "idle" }),
    useDeleteAdminRecord: () => ({ mutateAsync: mockDelete }),
    api: {
      ...actual.api,
      find: jest.fn(),
      findById: jest.fn(),
      delete: () => ({ mutateAsync: mockDelete }),
    },
  };
});
jest.mock("@sps/rbac/relations/subjects-to-executions/sdk/client", () => ({
  ...jest.requireActual(
    "@sps/rbac/relations/subjects-to-executions/sdk/client",
  ),
  api: { find: jest.fn() },
}));
jest.mock(
  "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/sdk/client",
  () => ({
    ...jest.requireActual(
      "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/sdk/client",
    ),
    api: { find: jest.fn() },
  }),
);
jest.mock(
  "@sps/rbac/relations/executions-to-billing-module-transactions/sdk/client",
  () => ({
    ...jest.requireActual(
      "@sps/rbac/relations/executions-to-billing-module-transactions/sdk/client",
    ),
    api: { find: jest.fn() },
  }),
);

const execution: IModel = {
  id: "277056de-476c-410f-a716-104788914b62",
  state: "delivered",
  stepKey: "stage-check",
  capability: "decision",
  model: "gpt-test",
  provider: "openai",
  providerMode: "server",
  providerRequestId: null,
  providerConnectionId: null,
  providerIdentityId: null,
  credentialVersion: null,
  createdAt: new Date("2026-12-03T00:00:00.000Z"),
  updatedAt: new Date("2026-12-03T00:00:00.000Z"),
  decisionInput: [{ role: "user", content: "Send the brief" }],
  result: null,
  terms: {
    maxInputTokens: 100,
    maxOutputTokens: 100,
    inputUsdPerMillion: "0.4",
    outputUsdPerMillion: "1.6",
    workMultiplier: "1",
    version: "1",
  },
  maximum: "1",
  currencyId: "currency",
  externalAccount: "internal",
  assignmentRevision: 1,
  sourceVersions: [],
  requestDigest: null,
  publicationId: null,
  budget: null,
};

beforeEach(() => {
  jest.resetAllMocks();
  jest
    .mocked(api.findById)
    .mockReturnValue({ data: execution } as ReturnType<typeof api.findById>);
});

it("opens executions from a paginated administrative list", async () => {
  const data = Array.from({ length: 101 }, (_, index) => ({
    ...execution,
    id: index ? `execution-${index}` : execution.id,
  }));
  jest
    .mocked(api.find)
    .mockReturnValue({ status: "success", data } as ReturnType<
      typeof api.find
    >);

  render(
    <Execution
      language="ru"
      variant="admin-v2-records"
      isServer={false}
      executionHref={(id) => `/custom/record/${id}/execution`}
    />,
  );

  const row = screen.getByText(execution.id).closest("article")!;
  fireEvent.click(within(row).getByRole("button", { name: "Preview" }));
  const preview = screen.getByRole("dialog");
  expect(
    (within(preview).getByLabelText("Decision input") as HTMLTextAreaElement)
      .value,
  ).toContain("Send the brief");
  fireEvent.keyDown(preview, { key: "Escape" });
  fireEvent.click(within(row).getByRole("button", { name: "Edit" }));
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(
    (
      screen.getByLabelText("Decision Input", {
        exact: true,
      }) as HTMLTextAreaElement
    ).value,
  ).toContain("Send the brief");
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  const request = jest.mocked(api.find).mock.calls[0][0];
  const limit = Number(request?.params?.limit);
  expect(screen.getAllByRole("article")).toHaveLength(limit - 1);
  expect(screen.getByPlaceholderText("Search entities...")).toBeTruthy();
  fireEvent.click(within(row).getByRole("button", { name: "Delete" }));
  const confirmation = screen.getByRole("alertdialog");
  expect(mockDelete).not.toHaveBeenCalled();
  fireEvent.click(within(confirmation).getByRole("button", { name: "Delete" }));
  expect(mockDelete).toHaveBeenCalledWith({ id: execution.id });
  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  expect(api.find).toHaveBeenLastCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({ offset: limit - 1, limit }),
    }),
  );
});

it("opens each relationship tab with records scoped to the execution", async () => {
  const user = userEvent.setup();
  jest.mocked(api.find).mockReturnValue({
    status: "success",
    data: [execution],
  } as ReturnType<typeof api.find>);
  jest.mocked(subjectsToExecutionsApi.find).mockReturnValue({
    status: "success",
    data: [{ id: "participant", subjectId: "buyer", variant: "requester" }],
  } as ReturnType<typeof subjectsToExecutionsApi.find>);
  jest.mocked(executionsToCrmModuleTasksToStagesApi.find).mockReturnValue({
    status: "success",
    data: [
      {
        id: "stage",
        crmModuleTaskStageId: "stable-stage",
        variant: "origin-stage",
      },
      {
        id: "event",
        crmModuleTaskStageId: "triggering-event",
        variant: "event",
      },
    ],
  } as ReturnType<typeof executionsToCrmModuleTasksToStagesApi.find>);
  jest.mocked(executionsToBillingModuleTransactionsApi.find).mockReturnValue({
    status: "success",
    data: [
      {
        id: "paid",
        billingModuleTransactionId: "payout-id",
        variant: "payout",
      },
    ],
  } as ReturnType<typeof executionsToBillingModuleTransactionsApi.find>);

  render(
    <Execution
      language="ru"
      variant="admin-v2-records"
      isServer={false}
      executionId={execution.id}
      billingModuleTransactionHref={(id) => `/custom/record/${id}/transaction`}
      subjectAdminForm={({ data }) => <p>Participant {data?.subjectId}</p>}
    />,
  );

  expect(api.find).toHaveBeenCalledWith({
    params: {
      filters: { and: [{ column: "id", method: "eq", value: execution.id }] },
      limit: 1,
    },
  });
  expect(subjectsToExecutionsApi.find).not.toHaveBeenCalled();
  await user.click(screen.getByRole("tab", { name: /^Relations/ }));
  expect(screen.getByText("requester")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Execution" }));
  expect(screen.getByRole("dialog", { name: "Execution" })).toBeTruthy();
  await user.keyboard("{Escape}");
  await user.click(screen.getByRole("button", { name: "Subject" }));
  expect(screen.getByText("Participant buyer")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  await user.keyboard("{Escape}");
  expect(executionsToCrmModuleTasksToStagesApi.find).not.toHaveBeenCalled();
  expect(executionsToBillingModuleTransactionsApi.find).not.toHaveBeenCalled();

  await user.click(screen.getByRole("tab", { name: "Task stages" }));
  expect(screen.getByText("stable-stage")).toBeTruthy();
  expect(screen.getByText("triggering-event")).toBeTruthy();

  await user.click(screen.getByRole("tab", { name: "Transactions" }));
  expect(
    screen.getByRole("link", { name: "payout-id" }).getAttribute("href"),
  ).toBe("/custom/record/payout-id/transaction");

  for (const useRelation of [
    subjectsToExecutionsApi.find,
    executionsToCrmModuleTasksToStagesApi.find,
    executionsToBillingModuleTransactionsApi.find,
  ]) {
    expect(useRelation).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          filters: {
            and: [{ column: "executionId", method: "eq", value: execution.id }],
          },
        }),
      }),
    );
  }
});

it("reads participation from a Subject by that subject ID", () => {
  jest.mocked(subjectsToExecutionsApi.find).mockReturnValue({
    status: "success",
    data: [
      { id: "participant", executionId: execution.id, variant: "executor" },
    ],
  } as ReturnType<typeof subjectsToExecutionsApi.find>);

  render(
    <SubjectExecutions
      subjectId="employee"
      language="ru"
      executionHref={(id) => `/custom/record/${id}/execution`}
    />,
  );

  expect(subjectsToExecutionsApi.find).toHaveBeenCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({
        filters: {
          and: [{ column: "subjectId", method: "eq", value: "employee" }],
        },
      }),
    }),
  );
  expect(screen.getByText("executor")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: execution.id }).getAttribute("href"),
  ).toBe(`/custom/record/${execution.id}/execution`);
});

it("avoids reading an execution or its relationships for a malformed ID", () => {
  render(
    <Execution
      language="ru"
      variant="admin-v2-records"
      isServer={false}
      executionId="invalid"
    />,
  );

  expect(screen.getByText("Execution not found.")).toBeTruthy();
  expect(api.find).not.toHaveBeenCalled();
  expect(subjectsToExecutionsApi.find).not.toHaveBeenCalled();
  expect(executionsToCrmModuleTasksToStagesApi.find).not.toHaveBeenCalled();
  expect(executionsToBillingModuleTransactionsApi.find).not.toHaveBeenCalled();
  expect(screen.queryByRole("region", { name: "Relations" })).toBeNull();
});

it("hides cached admin records when a refresh is denied", () => {
  jest.mocked(api.find).mockReturnValue({
    status: "error",
    data: [execution],
  } as ReturnType<typeof api.find>);

  render(
    <Execution language="ru" variant="admin-v2-records" isServer={false} />,
  );

  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.queryByRole("link", { name: execution.id })).toBeNull();
});

it("opens a bookmarked execution over its list and closes to the supplied list URL", async () => {
  const user = userEvent.setup();
  jest
    .mocked(api.find)
    .mockReturnValue({ status: "success", data: [execution] } as ReturnType<
      typeof api.find
    >);
  render(
    <Execution
      language="ru"
      variant="admin-v2-records"
      isServer={false}
      executionId={execution.id}
      executionListHref="/custom/executions"
    />,
  );
  const dialog = screen.getByRole("dialog");
  expect(
    within(dialog).getByLabelText("Decision Input", { exact: true }),
  ).toBeTruthy();
  expect(within(dialog).getByLabelText("Result")).toBeTruthy();
  expect(screen.getAllByRole("article", { hidden: true })).toHaveLength(1);
  await user.keyboard("{Escape}");
  expect(mockReplace).toHaveBeenCalledWith("/custom/executions", {
    scroll: false,
  });
});

it("validates the edited decision input and sends only the edited field when saving", async () => {
  const user = userEvent.setup();
  jest
    .mocked(api.find)
    .mockReturnValue({ status: "success", data: [execution] } as ReturnType<
      typeof api.find
    >);
  render(
    <Execution
      language="ru"
      variant="admin-v2-records"
      isServer={false}
      executionId={execution.id}
    />,
  );
  const field = screen.getByLabelText("Decision input");
  fireEvent.change(field, { target: { value: "{" } });
  await user.click(screen.getByRole("button", { name: "Save Changes" }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Enter valid JSON",
  );
  expect(mockUpdate).not.toHaveBeenCalled();
  const decisionInput = [{ role: "user", content: "Updated note" }];
  fireEvent.change(field, { target: { value: JSON.stringify(decisionInput) } });
  await user.click(screen.getByRole("button", { name: "Save Changes" }));
  expect(mockUpdate).toHaveBeenCalledWith({
    id: execution.id,
    data: { decisionInput },
  });
});
