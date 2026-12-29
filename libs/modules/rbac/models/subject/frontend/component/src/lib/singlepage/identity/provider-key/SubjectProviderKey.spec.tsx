/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { SubjectProviderKey } from "./SubjectProviderKey";

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    useSubjectProviderConnection: jest.fn(),
    connectAdminProvider: jest.fn(),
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
    fireEvent.click(screen.getByRole("button", { name: "Save key" }));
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
  expect(screen.getByLabelText("Новый API-ключ")).toHaveValue("");
  fill("Новый API-ключ", "another-sample");
  fireEvent.click(screen.getByRole("button", { name: "Заменить ключ" }));
  expect(await screen.findByText("Ключ сохранён.")).toBeVisible();
  expect(rotate).toHaveBeenLastCalledWith({
    id: actorId,
    agentSubjectId: subjectId,
    connectionId: connection.id,
    data: { expectedVersion: connection.version, secret: "another-sample" },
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
  fireEvent.click(screen.getByRole("button", { name: "Save key" }));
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
  fill("New API key", "replacement-secret");
  fireEvent.click(screen.getByRole("button", { name: "Replace key" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The connection has changed.",
  );
  expect(refetch).toHaveBeenCalled();
  expect(screen.getByLabelText("New API key")).toHaveValue("");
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
