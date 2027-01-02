import { accountNavigation } from "../../../../../host/page/singlepage/framework/navigation";
import { Component as Subject } from "../../../index";
import { AccountProvider } from "./Account";
import type { ISubjectAccountProps } from "./interface";
import { studioAccount } from "./fixture";
import type { Meta, StoryObj } from "@storybook/react";
function Component({
  isAdmin,
  ...props
}: ISubjectAccountProps & { isAdmin: boolean }) {
  return (
    <AccountProvider account={{ ...studioAccount, isAdmin }}>
      <Subject
        {...props}
        {...accountNavigation(props.language ?? "ru")}
        variant="me-account"
      />
    </AccountProvider>
  );
}
const meta = {
  id: "modules-rbac-models-subject-singlepage-me-account",
  title: "Modules/RBAC/Subject/Singlepage/Me/Account",
  component: Component,
  parameters: { layout: "centered" },
  args: { signedIn: true, isAdmin: true },
  argTypes: {
    signedIn: { control: "boolean" },
  },
} satisfies Meta<typeof Component>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
export const SignedOut: StoryObj<typeof meta> = { args: { signedIn: false } };

export const Member: StoryObj<typeof meta> = {
  args: { isAdmin: false },
};
