/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { SubjectProviderKey } from "./SubjectProviderKey";

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    useSubjectProviderConnection: jest.fn(),
    connectAdminProvider: jest.fn(),
    rotateStoreProvider: jest.fn(),
    rotateAdminProvider: jest.fn(),
    revokeAdminProvider: jest.fn(),
  },
}));
const read = jest.mocked(api.useSubjectProviderConnection);
const change = jest.mocked(api.connectAdminProvider);
const rotate = jest.mocked(api.rotateAdminProvider);
const revoke = jest.mocked(api.revokeAdminProvider);
const actorId = "00000000-0000-4000-8000-000000000001";
const subjectId = "00000000-0000-4000-8000-000000000002";
const second = "00000000-0000-4000-8000-000000000003";
const connection = {
  id: "00000000-0000-4000-8000-000000000004",
  version: "00000000-0000-4000-8000-000000000005",
  label: "Studio",
  externalAccount: "Billing team",
  subjectId,
  provider: "openai",
  active: true,
  maskedKey: "ab••••••••12",
  models: [],
};
const refetch = jest.fn();
function show(connections: unknown[], error?: { status: number }) {
  read.mockReturnValue({
    data: { connections },
    error,
    refetch,
  } as unknown as ReturnType<typeof read>);
}
function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
beforeEach(() => {
  jest.clearAllMocks();
  change.mockResolvedValue({ id: connection.id });
  rotate.mockResolvedValue({ id: connection.id });
  revoke.mockResolvedValue({ id: connection.id });
});
it("accepts independent manual entries for two subjects, including the same key", async () => {
  show([]);
  for (const target of [subjectId, second]) {
    const { unmount } = render(
      <SubjectProviderKey actorId={actorId} subjectId={target} language="en" />,
    );
    expect(screen.getByText("No API key set.")).toBeVisible();
    expect(screen.getByLabelText("New API key")).toHaveAttribute(
      "type",
      "password",
    );
    fill("New API key", "sample-credential");
    fill("Connection name", "Studio");
    fill("Provider account name or ID", "Billing team");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Key saved.")).toBeVisible();
    expect(change).toHaveBeenLastCalledWith({
      id: actorId,
      agentSubjectId: target,
      data: {
        provider: "openai",
        secret: "sample-credential",
        label: "Studio",
        externalAccount: "Billing team",
      },
    });
    expect(screen.getByLabelText("New API key")).toHaveValue("");
    unmount();
  }
});
it("rotates the loaded version, preserves its model rates and confirms revocation", async () => {
  show([connection]);
  render(
    <SubjectProviderKey
      actorId={actorId}
      subjectId={subjectId}
      language="ru"
    />,
  );
  expect(screen.queryByLabelText("Новый API-ключ")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Заменить" }));
  expect(screen.getByLabelText("Новый API-ключ")).toHaveValue("");
  fill("Новый API-ключ", "another-sample");
  fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
  expect(await screen.findByText("Ключ сохранён.")).toBeVisible();
  expect(rotate).toHaveBeenLastCalledWith({
    id: actorId,
    agentSubjectId: subjectId,
    connectionId: connection.id,
    data: {
      provider: "openai",
      label: connection.label,
      externalAccount: connection.externalAccount,
      expectedVersion: connection.version,
      secret: "another-sample",
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "Отозвать ключ" }));
  expect(revoke).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Подтвердить отзыв" }));
  expect(await screen.findByText("Ключ отозван.")).toBeVisible();
  expect(revoke).toHaveBeenLastCalledWith({
    id: actorId,
    agentSubjectId: subjectId,
    connectionId: connection.id,
    expectedVersion: connection.version,
  });
});
it("lets a store owner edit the name and account with a new key without changing the model rates", async () => {
  const storeId = "00000000-0000-4000-8000-000000000006";
  show([connection]);
  render(
    <SubjectProviderKey
      actorId={actorId}
      subjectId={subjectId}
      storeId={storeId}
      language="ru"
      inDialog
    />,
  );
  expect(screen.queryByText("Модели и тарифы")).toBeNull();
  expect(screen.getByText("Текущий ключ")).toBeVisible();
  expect(screen.getByText(connection.maskedKey)).toBeVisible();
  expect(screen.getByText("Название подключения")).toBeVisible();
  expect(screen.getByText("Аккаунт у провайдера")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Сохранить" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Заменить" }));
  fill("Название подключения", "Студия");
  fill("Название или ID аккаунта у провайдера", "Новый аккаунт");
  fill("Новый API-ключ", "replacement-secret");
  fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
  expect(await screen.findByText("Ключ сохранён.")).toBeVisible();
  expect(api.rotateStoreProvider).toHaveBeenCalledWith({
    id: actorId,
    storeId,
    agentSubjectId: subjectId,
    connectionId: connection.id,
    data: {
      provider: "openai",
      label: "Студия",
      externalAccount: "Новый аккаунт",
      expectedVersion: connection.version,
      secret: "replacement-secret",
    },
  });
});

it("keeps a short key fully masked and preserves OpenRouter rates on a store key change", async () => {
  const storeId = "00000000-0000-4000-8000-000000000006";
  show([
    {
      ...connection,
      provider: "openrouter",
      maskedKey: undefined,
      models: [{ capability: "text", model: "test/small" }],
    },
  ]);
  render(
    <SubjectProviderKey
      actorId={actorId}
      subjectId={subjectId}
      storeId={storeId}
      language="en"
      inDialog
    />,
  );
  expect(screen.getByText("••••••••")).toBeVisible();
  expect(screen.queryByText("Models and rates")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Replace" }));
  fill("New API key", "replacement-secret");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Key saved.")).toBeVisible();
  expect(api.rotateStoreProvider).toHaveBeenCalledWith(
    expect.objectContaining({
      data: {
        expectedVersion: connection.version,
        provider: "openrouter",
        label: connection.label,
        externalAccount: connection.externalAccount,
        secret: "replacement-secret",
      },
    }),
  );
});

it("clears the typed key and account on a provider change and discards the form on a version change", () => {
  show([connection]);
  const view = (
    <SubjectProviderKey
      actorId={actorId}
      subjectId={subjectId}
      storeId="store"
      language="en"
    />
  );
  const { rerender } = render(view);
  fireEvent.click(screen.getByRole("button", { name: "Replace" }));
  fill("New API key", "temporary-test-key");
  fill("Provider", "openrouter");
  expect(screen.getByLabelText("New API key")).toHaveValue("");
  expect(screen.getByLabelText("Provider account name or ID")).toHaveValue("");
  expect(screen.getByLabelText("Model ID")).toHaveValue("");
  show([{ ...connection, version: "new-version", label: "Team B" }]);
  rerender(
    <SubjectProviderKey
      actorId={actorId}
      subjectId={subjectId}
      storeId="store"
      language="en"
    />,
  );
  expect(screen.queryByLabelText("New API key")).toBeNull();
  expect(screen.getByText("Team B")).toBeVisible();
  expect(api.rotateStoreProvider).not.toHaveBeenCalled();
});

it("requires a model and agreed rates for OpenRouter", async () => {
  show([]);
  render(
    <SubjectProviderKey
      actorId={actorId}
      subjectId={subjectId}
      language="en"
    />,
  );
  fill("Provider", "openrouter");
  fill("Model ID", "test/small");
  fill("Maximum input tokens", "1000");
  fill("Maximum output tokens", "250");
  fill("Maximum cost per call (USD)", "1");
  fill("Input USD per million tokens", "2");
  fill("Output USD per million tokens", "3");
  fill("Rate version", "v1");
  fill("New API key", "sample-credential");
  fill("Connection name", "Studio");
  fill("Provider account name or ID", "Billing team");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(change.mock.lastCall?.[0].data).toMatchObject({
      provider: "openrouter",
      models: [
        {
          capability: "text",
          model: "test/small",
          terms: {
            settlementCurrency: "usd",
            workMultiplier: "1",
            maxInputTokens: 1000,
            version: "v1",
            inputUsdPerMillion: "2",
          },
        },
      ],
    }),
  );
});
it("clears the entry on conflict and hides cached connection details on denied reads", async () => {
  show([connection]);
  const { rerender } = render(
    <SubjectProviderKey
      actorId={actorId}
      subjectId={subjectId}
      language="en"
    />,
  );
  rotate.mockRejectedValueOnce({ status: 409 });
  fireEvent.click(screen.getByRole("button", { name: "Replace" }));
  fill("New API key", "replacement-secret");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The connection has changed.",
  );
  expect(refetch).toHaveBeenCalled();
  expect(screen.queryByLabelText("New API key")).toBeNull();
  show([connection], { status: 403 });
  rerender(
    <SubjectProviderKey
      actorId={actorId}
      subjectId={subjectId}
      language="en"
    />,
  );
  expect(screen.getByRole("alert")).toHaveTextContent("permission");
  expect(screen.queryByText(/Billing team/)).toBeNull();
  expect(screen.queryByLabelText("New API key")).toBeNull();
});
