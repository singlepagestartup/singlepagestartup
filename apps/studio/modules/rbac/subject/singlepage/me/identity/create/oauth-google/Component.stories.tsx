import { Component as Subject } from "../../../../..";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import type { IIdentityCreateProps } from "./interface";
import { defaultSettingsIdentities } from "../../../../../../shared";
import { AccountProvider } from "../../../account/Account";
import { aiChatAccount } from "../../../account/fixture";
import { ProfilesProvider } from "../../../../../../../social/profile/singlepage/scope/ai-chat/project/Profiles";
import { aiChatWorkspaceFixture } from "../../../../../../../social/profile/singlepage/scope/ai-chat/project/fixtures";
import { ProjectProvider } from "../../../../../../../social/profile/singlepage/scope/ai-chat/project/Profile";
function Component(
  props: Pick<
    IIdentityCreateProps,
    "access" | "passwordIdentityToVerify" | "verifyGoogleEmail"
  >,
) {
  return (
    <AccountProvider account={aiChatAccount}>
      <ProfilesProvider {...aiChatWorkspaceFixture()}>
        <ProjectProvider profileId="pottery">
          <Subject
            {...props}
            variant="me-identity-create-oauth-google"
            onComplete={() => {}}
          />
        </ProjectProvider>
      </ProfilesProvider>
    </AccountProvider>
  );
}
const meta = {
  id: "modules-rbac-models-subject-singlepage-me-identity-create-oauth-google",
  title: "Modules/RBAC/Subject/Singlepage/me/identity/create/oauth-google",
  component: Component,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Component>;
export default meta;
export const Default: StoryObj<typeof meta> = {};

const passwordIdentity = {
  ...defaultSettingsIdentities[0],
  email: "alex@example.com",
};

export const VerifyCurrentEmail: StoryObj<typeof meta> = {
  args: { passwordIdentityToVerify: passwordIdentity },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Google" }));
    await userEvent.click(
      canvas.getByRole("button", { name: "Подтвердить текущую почту" }),
    );
    await userEvent.click(
      canvas.getByRole("button", { name: "Отправить код" }),
    );
  },
};

export const GoogleConnected: StoryObj<typeof meta> = {
  args: { passwordIdentityToVerify: passwordIdentity },
  play: async (context) => {
    await VerifyCurrentEmail.play?.(context);
    const canvas = within(context.canvasElement);
    await userEvent.type(canvas.getByLabelText("Код подтверждения"), "123456");
    await userEvent.click(
      canvas.getByRole("button", { name: "Подтвердить адрес" }),
    );
    await userEvent.click(
      canvas.getByRole("button", { name: "Продолжить через Google" }),
    );
    await userEvent.click(
      canvas.getByRole("button", { name: "Подтвердить подключение" }),
    );
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Google подключён к вашему аккаунту.",
    );
  },
};

export const ExistingPasswordAccount: StoryObj<typeof meta> = {
  args: { access: "conflict" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Google" }));
    await userEvent.click(
      canvas.getByRole("button", { name: "Продолжить через Google" }),
    );
    await userEvent.click(
      canvas.getByRole("button", { name: "Подтвердить подключение" }),
    );
    await expect(
      canvas.getByRole("link", { name: "Войти с паролем" }),
    ).toBeVisible();
  },
};
