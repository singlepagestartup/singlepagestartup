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
        variant="me-identity-delete"
        identity={identity}
        onDelete={() => {}}
      />
    </AccountProvider>
  );
}
const meta = {
  id: "modules-rbac-models-subject-singlepage-me-identity-delete",
  title: "Modules/RBAC/Subject/Singlepage/me/identity/delete",
  component: Component,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Component>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
