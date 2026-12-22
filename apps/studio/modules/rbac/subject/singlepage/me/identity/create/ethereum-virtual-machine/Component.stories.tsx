import { Component as Subject } from "../../../../..";
import type { Meta, StoryObj } from "@storybook/react";
import { AccountProvider } from "../../../account/Account";
import { studioAccount } from "../../../account/fixture";
function Component() {
  return (
    <AccountProvider account={studioAccount}>
      <Subject
        variant="me-identity-create-ethereum-virtual-machine"
        onComplete={() => {}}
      />
    </AccountProvider>
  );
}
const meta = {
  id: "modules-rbac-models-subject-singlepage-me-identity-create-ethereum-virtual-machine",
  title:
    "Modules/RBAC/Subject/Singlepage/me/identity/create/ethereum-virtual-machine",
  component: Component,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Component>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
