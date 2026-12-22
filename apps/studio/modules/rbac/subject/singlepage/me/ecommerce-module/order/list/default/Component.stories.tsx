import { Component as Subject } from "../../../../../..";
import type { Meta, StoryObj } from "@storybook/react";
import { AccountProvider } from "../../../../account/Account";
import { studioAccount } from "../../../../account/fixture";
import type { IRepeatState } from "./interface";
function Component({
  empty = false,
  repeatState = "idle",
  repeatOutcome = "success",
}: {
  empty?: boolean;
  repeatState?: IRepeatState;
  repeatOutcome?: "success" | "error";
} = {}) {
  return (
    <AccountProvider account={studioAccount}>
      <Subject
        variant="me-ecommerce-module-order-list"
        empty={empty}
        repeatState={repeatState}
        repeatOutcome={repeatOutcome}
      />
    </AccountProvider>
  );
}
const meta = {
  id: "modules-rbac-models-subject-singlepage-me-ecommerce-module-order-list",
  title: "Modules/RBAC/Subject/Singlepage/me/ecommerce/order/list/default",
  component: Component,
  parameters: { layout: "fullscreen" },
  args: { empty: false },
} satisfies Meta<typeof Component>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
export const Empty: StoryObj<typeof meta> = { args: { empty: true } };
export const RepeatConfirmation: StoryObj<typeof meta> = {
  args: { repeatState: "confirmation" },
};
export const Repeating: StoryObj<typeof meta> = {
  args: { repeatState: "pending" },
};
export const RepeatSuccess: StoryObj<typeof meta> = {
  args: { repeatState: "success" },
};
export const RepeatError: StoryObj<typeof meta> = {
  args: { repeatState: "error", repeatOutcome: "error" },
};
