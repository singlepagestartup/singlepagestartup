import { Component as Subject } from "../../../../..";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import type { IIdentityCreateProps } from "./interface";
import { AccountProvider } from "../../../account/Account";
import { studioAccount } from "../../../account/fixture";
function Component(props: Pick<IIdentityCreateProps, "access">) {
  return (
    <AccountProvider account={{ ...studioAccount, email: "alex@gmail.com" }}>
      <Subject
        {...props}
        variant="me-identity-create-email-and-password"
        onComplete={() => {}}
      />
    </AccountProvider>
  );
}
const meta = {
  id: "modules-rbac-models-subject-singlepage-me-identity-create-email-and-password",
  title:
    "Modules/RBAC/Subject/Singlepage/me/identity/create/email-and-password",
  component: Component,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Component>;
export default meta;
export const Default: StoryObj<typeof meta> = {};

async function requestCode(canvas: ReturnType<typeof within>) {
  await userEvent.click(
    canvas.getByRole("button", { name: "Добавить пароль" }),
  );
  await userEvent.click(canvas.getByRole("button", { name: "Отправить код" }));
}

export const VerificationCode: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    await requestCode(within(canvasElement));
  },
};

export const PasswordAdded: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await requestCode(canvas);
    await userEvent.click(canvas.getByLabelText("Код подтверждения"));
    await userEvent.paste("123456");
    await userEvent.type(
      canvas.getByLabelText("Новый пароль"),
      "example-password",
    );
    await userEvent.type(
      canvas.getByLabelText("Повторите пароль"),
      "example-password",
    );
    const panel = within(
      canvas.getByRole("region", { name: "Добавить пароль" }),
    );
    await userEvent.click(
      panel.getByRole("button", { name: "Добавить пароль" }),
    );
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Пароль добавлен.",
    );
  },
};

export const SignInRequired: StoryObj<typeof meta> = {
  args: { access: "sign-in-required" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: "Добавить пароль" }),
    );
    await expect(
      canvas.getByRole("link", { name: "Войти через Google" }),
    ).toBeVisible();
  },
};
