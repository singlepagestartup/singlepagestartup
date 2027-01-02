/** @jest-environment jsdom */
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { Component } from "./ClientComponent";
import type { IComponentPropsExtended } from "./interface";

const mockLogout = jest.fn();
const mockNavigate = jest.fn();
jest.mock("next/navigation", () => ({
  usePathname: () => "/ru/rbac/subjects/settings",
  useRouter: () => ({ push: mockNavigate }),
}));
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    authenticationLogout: () => ({ mutate: mockLogout, isPending: false }),
  },
}));
jest.mock("@sps/social/models/profile/frontend/component", () => ({
  ProfileSettingsPanel: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
}));
jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: ({ children, variant, data }: any) =>
    variant === "authentication-me-default" ? (
      children({ authenticated: true, data: { id: "self" } })
    ) : (
      <p data-testid={variant}>{data.id}</p>
    ),
}));

it("keeps authenticated sections, page links and localized sign out in account settings", () => {
  render(
    <Component
      isServer={false}
      language="ru"
      variant="subject-me-profile-settings"
      data={{ id: "settings" } as IComponentPropsExtended["data"]}
    />,
  );
  const heading = screen.getByRole("heading", {
    level: 1,
    name: "Настройки аккаунта",
  });
  const signOut = screen.getByRole("button", { name: "Выйти" });
  expect(signOut.closest("header")).toBe(heading.closest("header"));
  const nav = within(screen.getByRole("navigation", { name: "Настройки" }));
  expect(
    screen.getByTestId("me-social-module-profile-list-settings").textContent,
  ).toBe("self");
  expect(nav.getByRole("link", { name: "Чаты" }).getAttribute("href")).toBe(
    "/ru/social/chats",
  );
  expect(
    nav.getByRole("link", { name: "Счета и обмен" }).getAttribute("href"),
  ).toBe("/ru/rbac/subjects/billing-module/wallets");
  expect(
    nav.getByRole("link", { name: "Мои публикации" }).getAttribute("href"),
  ).toBe("/ru/rbac/subjects/publications");
  fireEvent.click(nav.getByRole("button", { name: "Способы входа" }));
  expect(screen.getByTestId("me-identity-list-settings").textContent).toBe(
    "self",
  );
  fireEvent.click(signOut);
  expect(mockLogout).toHaveBeenCalledWith({
    redirectTo: "/ru/rbac/subject/authentication/email-and-password",
  });
});
