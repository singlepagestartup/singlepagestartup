import type { Meta, StoryObj } from "@storybook/react";
import { Component as Subject } from "../../../../../index";
import type { ISelectMethodCardProps } from "./interface";
function Component(props: ISelectMethodCardProps) {
  return <Subject {...props} variant="me-authentication-select-method-card" />;
}
const meta = {
  id: "modules-rbac-models-subject-singlepage-me-authentication-select-method-card",
  title: "Modules/RBAC/Subject/Singlepage/Authentication/Sign-in Methods/Card",
  component: Component,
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
