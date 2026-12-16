import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { Component as Subject } from "../../../../../index";
import type { IProviderConnectProps } from "./interface";
function Component(props: IProviderConnectProps) {
  return (
    <Subject {...props} variant="me-authentication-provider-connect-default" />
  );
}
const meta = {
  id: "modules-rbac-models-subject-singlepage-authentication-provider-connect-default",
  title:
    "Modules/RBAC/Subject/Singlepage/authentication/provider-connect/default",
  component: Component,
  args: { provider: "oauth_google" },
  argTypes: {
    provider: {
      control: "select",
      options: [
        "email_and_password",
        "oauth_google",
        "telegram",
        "ethereum_virtual_machine",
      ],
    },
  },
} satisfies Meta<typeof Component>;
export default meta;
export const Google: StoryObj<typeof meta> = {};
export const Telegram: StoryObj<typeof meta> = {
  args: { provider: "telegram" },
};
export const Wallet: StoryObj<typeof meta> = {
  args: { provider: "ethereum_virtual_machine" },
};

export const Email: StoryObj<typeof meta> = {
  args: { provider: "email_and_password", account: "alex@gmail.com" },
};

export const SessionExpired: StoryObj<typeof meta> = {
  args: {
    provider: "email_and_password",
    account: "alex@gmail.com",
    access: "sign-in-required",
  },
};

export const ExistingAccountConflict: StoryObj<typeof meta> = {
  args: { access: "conflict" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: "Продолжить через Google" }),
    );
    await userEvent.click(
      canvas.getByRole("button", { name: "Подтвердить подключение" }),
    );
    await expect(
      canvas.getByRole("link", { name: "Восстановить доступ" }),
    ).toBeVisible();
  },
};

export const GoogleEmailVerification: StoryObj<typeof meta> = {
  args: { account: "alex@example.com", verifyGoogleEmail: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: "Продолжить через Google" }),
    );
    await userEvent.click(
      canvas.getByRole("button", { name: "Подтвердить подключение" }),
    );
    await expect(canvas.getByLabelText("Код подтверждения")).toBeVisible();
  },
};
