import { Component as Subject } from "../../../..";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within, userEvent } from "storybook/test";
import { AccountProvider } from "../../account/Account";
import { aiChatAccount } from "../../account/fixture";
import { ProfilesProvider } from "../../../../../../social/profile/singlepage/scope/ai-chat/project/Profiles";
import { aiChatWorkspaceFixture } from "../../../../../../social/profile/singlepage/scope/ai-chat/project/fixtures";
import { ProjectProvider } from "../../../../../../social/profile/singlepage/scope/ai-chat/project/Profile";
import { defaultSettingsIdentities } from "../../../../../shared";
import { useState } from "react";
import type { IIdentityChangeProps } from "./interface";
function Component({ mode }: Pick<IIdentityChangeProps, "mode">) {
  const [identity, setIdentity] = useState(defaultSettingsIdentities[0]);
  return (
    <AccountProvider account={aiChatAccount}>
      <ProfilesProvider {...aiChatWorkspaceFixture()}>
        <ProjectProvider profileId="pottery">
          <Subject
            variant="me-identity-change-email"
            identity={identity}
            mode={mode}
            onUpdate={setIdentity}
          />
        </ProjectProvider>
      </ProfilesProvider>
    </AccountProvider>
  );
}
const meta = {
  id: "modules-rbac-models-subject-singlepage-me-identity-change-email",
  title: "Modules/RBAC/Subject/Singlepage/me/identity/change-email",
  component: Component,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Component>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
export const Expanded: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole("button", { name: "Изменить почту" }),
    );
  },
};
export const VerificationCode: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: "Изменить почту" }),
    );
    await userEvent.click(
      canvas.getByRole("button", { name: "Отправить код" }),
    );
  },
};
export const NewEmail: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: "Изменить почту" }),
    );
    await userEvent.click(
      canvas.getByRole("button", { name: "Отправить код" }),
    );
    await userEvent.type(canvas.getByLabelText("Код подтверждения"), "123456");
    await userEvent.click(
      canvas.getByRole("button", { name: "Подтвердить код" }),
    );
  },
};
export const NewEmailVerification: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: "Изменить почту" }),
    );
    await userEvent.click(
      canvas.getByRole("button", { name: "Отправить код" }),
    );
    await userEvent.type(canvas.getByLabelText("Код подтверждения"), "123456");
    await userEvent.click(
      canvas.getByRole("button", { name: "Подтвердить код" }),
    );
    await userEvent.type(
      canvas.getByLabelText("Новая почта"),
      "new@example.com",
    );
    await userEvent.click(
      canvas.getByRole("button", { name: "Подтвердить новую почту" }),
    );
  },
};

export const CurrentEmailVerified: StoryObj<typeof meta> = {
  args: { mode: "verify" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: "Подтвердить текущую почту" }),
    );
    await userEvent.click(
      canvas.getByRole("button", { name: "Отправить код" }),
    );
    await userEvent.type(canvas.getByLabelText("Код подтверждения"), "123456");
    await userEvent.click(
      canvas.getByRole("button", { name: "Подтвердить адрес" }),
    );
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Адрес sarah@sps.dev подтверждён.",
    );
  },
};
