import { Component as Subject } from "../../../../../../index";

import type { Meta, StoryObj } from "@storybook/react";
import { AccountProvider } from "../../../../account/Account";
import { studioAccount } from "../../../../account/fixture";

function Component() {
  return (
    <Subject variant="me-authentication-email-and-password-authentication-form-card" />
  );
}

const meta = {
  id: "modules-rbac-models-subject-singlepage-me-authentication-email-and-password-authentication-form-card",
  title:
    "Modules/RBAC/Subject/Singlepage/authentication/email-and-password/authentication-form/card",
  component: Component,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <AccountProvider account={studioAccount}>
        <Story />
      </AccountProvider>
    ),
  ],
} satisfies Meta<typeof Component>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
