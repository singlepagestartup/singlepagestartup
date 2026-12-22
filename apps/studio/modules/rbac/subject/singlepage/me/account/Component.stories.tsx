import { Component as Subject } from "../../../index";
import { AccountProvider } from "./Account";
import type { ISubjectAccountProps } from "./interface";
import { studioAccount } from "./fixture";
import type { Meta, StoryObj } from "@storybook/react";
function Component(props: ISubjectAccountProps) {
  return (
    <AccountProvider account={studioAccount}>
      <Subject {...props} variant="me-account" />
    </AccountProvider>
  );
}
const meta = {
  id: "modules-rbac-models-subject-singlepage-me-account",
  title: "Modules/RBAC/Subject/Singlepage/me/account",
  component: Component,
  parameters: { layout: "centered" },
  args: { signedIn: true },
  argTypes: {
    signedIn: { control: "boolean" },
  },
} satisfies Meta<typeof Component>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
export const SignedOut: StoryObj<typeof meta> = { args: { signedIn: false } };

export const BeforeFirstArticle: StoryObj<typeof meta> = {
  args: { authorPublished: false },
};
