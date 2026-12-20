/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react";
import type { IModel } from "@sps/rbac/models/identity/sdk/model";
import { Component } from "./Component";

function identity(provider: IModel["provider"]): IModel {
  return { id: "identity-1", email: "person@example.com", provider } as IModel;
}

it.each([
  ["en", "email_and_password", "Email and password"],
  ["ru", "email_and_password", "Почта и пароль"],
  ["en", "oauth_google", "Google"],
  ["en", "ethereum_virtual_machine", "EVM"],
] as const)(
  "renders the saved %s sign-in method and the caller's controls",
  (language, provider, label) => {
    render(
      <Component
        language={language}
        isServer={false}
        variant="settings-item-default"
        dataSource="props"
        data={identity(provider)}
        actions={<button>Manage method</button>}
      />,
    );
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByText("person@example.com")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Manage method" })).toBeTruthy();
  },
);
