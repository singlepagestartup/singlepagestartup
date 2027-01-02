import type { Meta, StoryObj } from "@storybook/react";
import { Component as Subject } from "../../../../../index";
import type { ISelectMethodProps } from "./interface";
function Component(props: ISelectMethodProps) {
  return (
    <Subject
      {...props}
      key={props.initialMethod}
      variant="me-authentication-select-method-default"
    />
  );
}
const meta = {
  id: "modules-rbac-models-subject-singlepage-me-authentication-select-method-default",
  title:
    "Modules/RBAC/Subject/Singlepage/Authentication/Sign-in Methods/Default",
  component: Component,
  args: { initialMethod: "email-and-password" },
  argTypes: {
    initialMethod: {
      control: "select",
      options: ["email-and-password", "ethereum-virtual-machine", "oauth"],
    },
  },
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Component>;
export default meta;
export const Default: StoryObj<typeof meta> = {};

export const ExistingPasswordAccount: StoryObj<typeof meta> = {
  args: { recovery: { method: "password", email: "alex@example.com" } },
};
export const ExistingGoogleAccount: StoryObj<typeof meta> = {
  args: { recovery: { method: "google", email: "alex@gmail.com" } },
};
