/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { UseFormReturn } from "react-hook-form";
import { Component as Identity } from "@sps/rbac/models/identity/frontend/component";
import type { IModel } from "./interface";

const mockClientFindById = jest.fn();
const mockServerFindById = jest.fn();
const mockProvider = jest.fn(({ children }: PropsWithChildren) => children);

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@sps/rbac/models/identity/sdk/client", () => ({
  Provider: (props: PropsWithChildren) => mockProvider(props),
  api: { findById: (...args: unknown[]) => mockClientFindById(...args) },
}));
jest.mock("@sps/rbac/models/identity/sdk/server", () => ({
  api: { findById: (...args: unknown[]) => mockServerFindById(...args) },
}));
jest.mock("@sps/ui-adapter", () => ({
  ErrorBoundary: ({ children }: PropsWithChildren) => children,
  FormField: ({ label, type }: { label: string; type: string }) => (
    <input aria-label={label} type={type} readOnly />
  ),
}));

const identity = {
  id: "identity-1",
  email: "ready@example.com",
} as IModel;

beforeEach(() => jest.clearAllMocks());

it("renders the client form field to HTML from ready data", () => {
  const form = { setValue: jest.fn() };
  const markup = renderToStaticMarkup(
    <Identity
      variant="form-field-default"
      language="en"
      isServer={false}
      dataSource="props"
      data={identity}
      form={form as unknown as UseFormReturn}
      field="email"
      type="text"
    />,
  );

  expect(markup).toContain('aria-label="Email"');
  expect(mockProvider).not.toHaveBeenCalled();
  expect(mockClientFindById).not.toHaveBeenCalled();
  expect(mockServerFindById).not.toHaveBeenCalled();
});

it.each(["props", "api"] as const)(
  "fills the identity form from %s data",
  (dataSource) => {
    const form = { setValue: jest.fn() };
    mockClientFindById.mockReturnValue({
      data: { ...identity, email: "loaded@example.com" },
      isLoading: false,
    });

    render(
      <Identity
        variant="form-field-default"
        language="en"
        isServer={false}
        dataSource={dataSource}
        data={identity}
        form={form as unknown as UseFormReturn}
        field="email"
        type="text"
        fill
      />,
    );

    expect(screen.getByRole("textbox", { name: "Email" })).toBeTruthy();
    if (dataSource === "props") {
      expect(mockClientFindById).not.toHaveBeenCalled();
      expect(mockProvider).not.toHaveBeenCalled();
      expect(form.setValue).toHaveBeenCalledWith("email", "ready@example.com");
    } else {
      expect(mockClientFindById).toHaveBeenCalledTimes(1);
      expect(mockClientFindById).toHaveBeenCalledWith({ id: identity.id });
      expect(mockProvider).toHaveBeenCalledTimes(1);
      expect(form.setValue).toHaveBeenCalledWith("email", "loaded@example.com");
    }
    expect(mockServerFindById).not.toHaveBeenCalled();
  },
);
