/** @jest-environment jsdom */

import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";
import { Component } from "./ClientComponent";

const mockCreate = jest.fn();

jest.mock("@sps/rbac/relations/subjects-to-identities/sdk/client", () => ({
  api: {
    update: () => ({ status: "idle" }),
    create: () => ({ status: "idle", mutate: mockCreate }),
  },
}));
jest.mock(
  "@sps/rbac/models/subject/frontend/component/admin-v2-select-input",
  () => ({
    Component: ({ form }: { form: UseFormReturn }) => (
      <input aria-label="Subject" {...form.register("subjectId")} />
    ),
  }),
);
jest.mock(
  "@sps/rbac/models/identity/frontend/component/admin-v2-select-input",
  () => ({
    Component: ({ form }: { form: UseFormReturn }) => (
      <input aria-label="Identity" {...form.register("identityId")} />
    ),
  }),
);
jest.mock(
  "@sps/shared-frontend-components/singlepage/admin-v2/form/Component",
  () => ({
    Component: ({
      children,
      form,
      onSubmit,
    }: {
      children: ReactNode;
      form: UseFormReturn;
      onSubmit: () => void;
    }) => (
      <form onSubmit={form.handleSubmit(onSubmit)}>
        {children}
        <button type="submit">Create</button>
      </form>
    ),
  }),
);
jest.mock("@sps/ui-adapter", () => ({ FormField: () => null }));
jest.mock("@sps/shared-ui-shadcn", () => ({
  Input: (props: ComponentProps<"input">) => <input {...props} />,
}));

beforeEach(() => jest.clearAllMocks());

it.each([
  ["subjectId", "Subject ID", "identityId", "Identity"],
  ["identityId", "Identity ID", "subjectId", "Subject"],
] as const)(
  "locks the scoped %s and submits it with the chosen endpoint",
  async (field, label, otherField, otherLabel) => {
    const id = "00000000-0000-4000-8000-000000000448";
    const otherId = "00000000-0000-4000-8000-000000000449";
    render(
      <Component
        language="en"
        isServer={false}
        variant="admin-v2-form"
        {...{ [field]: id }}
      />,
    );

    const scopedInput = screen.getByLabelText(label) as HTMLInputElement;
    expect(scopedInput.value).toBe(id);
    expect(scopedInput.readOnly).toBe(true);
    expect(scopedInput.disabled).toBe(false);

    fireEvent.change(screen.getByLabelText(otherLabel), {
      target: { value: otherId },
    });
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Create" })),
    );

    expect(mockCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ [field]: id, [otherField]: otherId }),
    });
  },
);
