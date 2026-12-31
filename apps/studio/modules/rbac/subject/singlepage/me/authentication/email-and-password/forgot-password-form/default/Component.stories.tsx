import { Component as Subject } from "../../../../../..";
import type { Meta, StoryObj } from "@storybook/react";

import { defaultSubjectForgotPasswordFormDefaultProps } from "./Component";

function Component(
  props: Extract<
    React.ComponentProps<typeof Subject>,
    {
      variant: "me-authentication-email-and-password-forgot-password-form-default";
    }
  >,
) {
  return (
    <Subject
      {...props}
      variant="me-authentication-email-and-password-forgot-password-form-default"
    />
  );
}

const meta = {
  id: "modules-rbac-models-subject-singlepage-authentication-email-and-password-forgot-password-form-default",
  title:
    "Modules/RBAC/Subject/Singlepage/Authentication/Email and Password/Forgot Password Form/Default",
  component: Component,
  args: defaultSubjectForgotPasswordFormDefaultProps,
} satisfies Meta<typeof Component>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Sent: Story = {
  args: {
    sent: true,
  },
  name: "sent",
};
