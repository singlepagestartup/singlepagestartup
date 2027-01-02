import { Component as Subject } from "../../../../../..";
import type { Meta, StoryObj } from "@storybook/react";
import { AccountProvider } from "../../../../account/Account";
import { studioAccount } from "../../../../account/fixture";
function Component({ empty = false }: { empty?: boolean } = {}) {
  return (
    <AccountProvider account={studioAccount}>
      <Subject variant="me-ecommerce-module-order-list" empty={empty} />
    </AccountProvider>
  );
}
const meta = {
  id: "modules-rbac-models-subject-singlepage-me-ecommerce-module-order-list",
  title: "Modules/RBAC/Subject/Singlepage/Me/Ecommerce/Order/List/Default",
  component: Component,
  parameters: { layout: "fullscreen" },
  args: { empty: false },
} satisfies Meta<typeof Component>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
export const Empty: StoryObj<typeof meta> = { args: { empty: true } };
