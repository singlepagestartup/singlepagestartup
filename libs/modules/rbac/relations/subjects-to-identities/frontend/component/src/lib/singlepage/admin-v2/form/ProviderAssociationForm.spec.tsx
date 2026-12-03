/** @jest-environment jsdom */

import { act, fireEvent, render, screen } from "@testing-library/react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { ProviderAssociationForm } from "./ProviderAssociationForm";
import type { IProviderAssociation } from "./interface";

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: { changeProviderConnection: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock("@sps/shared-ui-shadcn", () => {
  const { adminV2ShadcnMocks } = jest.requireActual(
    "@sps/shared-frontend-components/singlepage/admin-v2/test-utils/shadcn-mocks",
  );
  return {
    ...adminV2ShadcnMocks,
    Label: ({ children }: { children: React.ReactNode }) => (
      <label>{children}</label>
    ),
  };
});

const provider: IProviderAssociation = {
  actorSubjectId: "00000000-0000-4000-8000-000000000001",
  storeId: "00000000-0000-4000-8000-000000000002",
  connection: {
    id: "00000000-0000-4000-8000-000000000003",
    identityId: "00000000-0000-4000-8000-000000000004",
    subjectId: "00000000-0000-4000-8000-000000000005",
    version: "00000000-0000-4000-8000-000000000006",
    label: "Provider account",
    externalAccount: "private account",
    provider: "openai",
    active: true,
  },
};

const terms = {
  maxInputTokens: 1024,
  maxOutputTokens: 128,
  maxCostUsd: "0.5",
  inputUsdPerMillion: "2",
  outputUsdPerMillion: "4",
  settlementCurrency: "usd",
  workMultiplier: "1",
  version: "v1",
};

beforeEach(() => jest.clearAllMocks());

it("sends a replacement provider key directly to the owning command and clears the input", async () => {
  render(
    <ProviderAssociationForm
      id={provider.connection.id}
      language="en"
      provider={provider}
    />,
  );
  const input = screen.getByLabelText("New provider key") as HTMLInputElement;
  expect(input.type).toBe("password");
  expect(input.value).toBe("");
  expect(screen.queryByText(provider.connection.externalAccount)).toBeNull();

  fireEvent.change(input, { target: { value: "temporary-test-key" } });
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Rotate key" })),
  );

  expect(subjectApi.changeProviderConnection).toHaveBeenCalledWith({
    id: provider.actorSubjectId,
    storeId: provider.storeId,
    data: {
      operation: "rotate",
      storeId: provider.storeId,
      connectionId: provider.connection.id,
      expectedVersion: provider.connection.version,
      secret: "temporary-test-key",
    },
  });
  expect(input.value).toBe("");
});

it("uses the current assignment ID and existing rate terms when saving its cap", async () => {
  const assignment = {
    id: "00000000-0000-4000-8000-000000000007",
    subjectId: null,
    identityId: provider.connection.identityId,
    executorId: provider.connection.subjectId,
    storeId: provider.storeId,
    capability: "text",
    model: "openai/test-model",
    terms,
  };
  render(
    <ProviderAssociationForm
      id={assignment.id}
      language="en"
      provider={{ ...provider, assignment }}
    />,
  );
  fireEvent.change(screen.getByLabelText("Maximum cost in USD"), {
    target: { value: "0.25" },
  });
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Save changes" })),
  );

  expect(subjectApi.changeProviderConnection).toHaveBeenCalledWith({
    id: provider.actorSubjectId,
    storeId: provider.storeId,
    data: {
      operation: "assign-default",
      storeId: provider.storeId,
      connectionId: provider.connection.id,
      expectedAssignment: {
        id: assignment.id,
        identityId: assignment.identityId,
      },
      capability: assignment.capability,
      model: assignment.model,
      terms: { ...terms, maxCostUsd: "0.25" },
    },
  });
});
