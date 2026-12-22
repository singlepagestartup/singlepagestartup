import { Component as Subject } from "../../../..";
import type { Meta, StoryObj } from "@storybook/react";
import { AccountProvider } from "../../account/Account";
import { studioAccount } from "../../account/fixture";
import { defaultSettingsIdentities } from "../../../../../shared";
import { useState } from "react";
function Component() {
  const [identity, setIdentity] = useState(defaultSettingsIdentities[0]);
  return (
    <AccountProvider account={studioAccount}>
      <Subject
        variant="me-identity-change-password"
        identity={identity}
        onUpdate={setIdentity}
      />
    </AccountProvider>
  );
}
const meta = {
  id: "modules-rbac-models-subject-singlepage-me-identity-change-password",
  title: "Modules/RBAC/Subject/Singlepage/me/identity/change-password",
  component: Component,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Component>;
export default meta;
export const Default: StoryObj<typeof meta> = {};

export const Expanded: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    canvasElement
      .querySelector<HTMLButtonElement>("button[aria-expanded]")
      ?.click();
  },
};
