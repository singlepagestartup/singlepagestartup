import { profileNavigation } from "../../../../host/page/singlepage/framework/profile";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Model } from "../..";
import type { IComponentProps } from "./interface";
const meta = {
  id: "modules-rbac-models-widget-singlepage-subject-me-profile-navigation",
  title: "Modules/RBAC/Widget/Singlepage/Subject/Me/Profile/Navigation",
  component: Model,
  parameters: { layout: "fullscreen" },
  args: {
    id: "current-user-menu",
    ...profileNavigation("/rbac/subjects/settings", "en"),
    variant: "subject-me-profile-navigation",
    language: "en",
    activePath: "/rbac/subjects/settings",
  },
} satisfies Meta<
  IComponentProps & { variant: "subject-me-profile-navigation" }
>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
