/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { Component } from "./ClientAction";

const mockAssociation = [
  { id: "provider-only", variant: "provider-connection" },
];

jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: ({ variant, children }: any) =>
    variant === "authentication-me-default" ? (
      children({ data: { id: "subject" } })
    ) : (
      <button>Account menu</button>
    ),
}));
jest.mock(
  "@sps/rbac/relations/subjects-to-identities/frontend/component",
  () => ({
    Component: ({ apiProps, children }: any) => {
      const inbound = apiProps.params.filters.and.some(
        ({
          column,
          method,
          value,
        }: {
          column: string;
          method: string;
          value: string[];
        }) =>
          column === "variant" &&
          method === "notInArray" &&
          value.includes("provider-connection") &&
          value.includes("provider-connection-history"),
      );
      return children({ data: inbound ? [] : mockAssociation });
    },
  }),
);
jest.mock("@sps/shared-ui-shadcn", () => ({
  Button: ({ children }: any) => <>{children}</>,
}));

it("offers login for a Subject whose only association is an outbound provider connection", () => {
  render(
    <Component
      isServer={false}
      language="en"
      variant="me-authentication-default"
    />,
  );
  expect(screen.getByRole("link", { name: "Login" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Account menu" })).toBeNull();
});
