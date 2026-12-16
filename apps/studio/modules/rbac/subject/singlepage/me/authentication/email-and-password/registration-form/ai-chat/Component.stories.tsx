import { Component as Subject } from "../../../../../../index";
import type { Meta, StoryObj } from "@storybook/react";
import { userEvent, within } from "storybook/test";
import type { IComponentProps } from "./interface";
import { variant } from "./interface";

function Component(props: IComponentProps) {
  return <Subject {...props} variant={variant} />;
}

const meta = {
  id: "modules-rbac-models-subject-singlepage-me-authentication-email-and-password-registration-form-ai-chat",
  title:
    "Modules/RBAC/Subject/Singlepage/authentication/email-and-password/registration-form/ai-chat",
  component: Component,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const SendingCode: Story = {
  args: { preview: { responseTimeMs: 5000 } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(
      canvas.getByRole("textbox", { name: "Электронная почта" }),
      "you@example.com",
    );
    await userEvent.keyboard("{Enter}");
  },
};

export const CodeSent: Story = {
  args: { preview: { state: "code" } },
};
export const DeliveryFailed: Story = {
  args: { preview: { state: "delivery-error" } },
};
export const RateLimited: Story = {
  args: { preview: { state: "rate-limited" } },
};
export const ExpiredCode: Story = {
  args: { preview: { state: "expired" } },
};
export const InvalidCode: Story = {
  args: { preview: { state: "invalid-code" } },
};
export const Complete: Story = {
  args: { preview: { state: "complete" } },
};
